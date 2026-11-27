import EventEmitter from 'events';
import crypto from 'crypto';
import { query } from '../db/index.js';
import { publishTask } from '../queue/rabbitmq.js';
import { sendNtfyLog } from './ntfyService.js';
import { enrichPrompt } from './promptEnricher.js';
import { formatImageItem } from './imageService.js';
import { sanitizePromptInput } from '../utils/validation.js';

const taskEmitter = new EventEmitter();
taskEmitter.setMaxListeners(200);

// Connected SSE response streams: taskId -> Set(res)
const sseClients = new Map();

export function registerSseClient(taskId, res) {
    if (!sseClients.has(taskId)) {
        sseClients.set(taskId, new Set());
    }
    sseClients.get(taskId).add(res);

    res.on('close', () => {
        const set = sseClients.get(taskId);
        if (set) {
            set.delete(res);
            if (set.size === 0) sseClients.delete(taskId);
        }
    });
}

export function emitTaskEvent(taskId, eventType, data) {
    const clients = sseClients.get(taskId);
    const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;

    if (clients && clients.size > 0) {
        clients.forEach((client) => {
            try {
                client.write(payload);
            } catch {
                // Ignore broken pipe
            }
        });
    }

    taskEmitter.emit(taskId, { eventType, data });
}

/**
 * Create a high-priority generation task (search fallback or explicit AI Studio prompt).
 * Deduplicates active search tasks for identical normalized queries.
 */
export async function createSearchTask(queryRaw, ip = '127.0.0.1', options = {}) {
    const cleanRaw = sanitizePromptInput(queryRaw, 200);
    const queryNorm = cleanRaw.toLowerCase();
    const kind = options.kind || 'search';
    const userId = options.userId || null;
    const variations = Math.max(1, Math.min(4, parseInt(options.variations || '4', 10) || 4));
    const extraNegative = sanitizePromptInput(options.negativePrompt || '', 300);
    const customSeed = options.seed !== undefined && options.seed !== null && options.seed !== ''
        ? parseInt(options.seed, 10)
        : null;
    const retryOfTaskId = options.retryOfTaskId || null;

    if (!queryNorm) {
        const err = new Error('Prompt cannot be empty.');
        err.statusCode = 400;
        throw err;
    }

    const ipHash = crypto.createHash('sha256').update(ip || '127.0.0.1').digest('hex').substring(0, 16);

    // Deduplicate concurrent identical search requests (do not deduplicate explicit studio retries)
    if (kind === 'search' && !retryOfTaskId) {
        const activeTaskRes = await query(
            `
            SELECT id, status, created_at FROM tasks
            WHERE query_norm = $1 AND status IN ('QUEUED', 'PROCESSING')
            ORDER BY created_at DESC LIMIT 1
            `,
            [queryNorm]
        );

        if (activeTaskRes.rows.length > 0) {
            return {
                taskId: activeTaskRes.rows[0].id,
                status: activeTaskRes.rows[0].status,
                reused: true,
                variations,
            };
        }
    }

    const taskInsertRes = await query(
        `
        INSERT INTO tasks (query_raw, query_norm, kind, status, ip_hash, user_id, variations, retry_of_task_id)
        VALUES ($1, $2, $3, 'QUEUED', $4, $5, $6, $7)
        RETURNING id, created_at
        `,
        [cleanRaw, queryNorm, kind, ipHash, userId, variations, retryOfTaskId]
    );

    const taskId = taskInsertRes.rows[0].id;
    const { prompt, negativePrompt, category } = enrichPrompt(queryNorm, extraNegative);

    const jobIds = [];
    let publishedCount = 0;

    for (let i = 0; i < variations; i++) {
        const jobRes = await query(
            `
            INSERT INTO jobs (task_id, subject, prompt, negative_prompt, priority, status)
            VALUES ($1, $2, $3, $4, 9, 'QUEUED')
            RETURNING id
            `,
            [taskId, queryNorm, prompt, negativePrompt]
        );

        const jobId = jobRes.rows[0].id;
        jobIds.push(jobId);

        const jobSeed = Number.isInteger(customSeed) && customSeed >= 0 ? customSeed + i : undefined;

        const sent = await publishTask({
            schema_version: 1,
            job_id: jobId,
            task_id: taskId,
            subject: queryNorm,
            prompt,
            negative_prompt: negativePrompt,
            priority: 9,
            size: 256,
            seed: jobSeed,
            attempt: 1,
        });

        if (sent) publishedCount += 1;
    }

    sendNtfyLog('generation_task_created', {
        taskId,
        query: queryNorm,
        kind,
        category,
        variations,
        published: publishedCount,
    });

    return {
        taskId,
        status: 'QUEUED',
        reused: false,
        kind,
        category,
        variations,
        jobIds,
        queue_published: publishedCount > 0,
        created_at: taskInsertRes.rows[0].created_at,
    };
}

export async function getTaskStatus(taskId) {
    const taskRes = await query(
        `
        SELECT id, query_raw, query_norm, kind, status, user_id, variations, retry_of_task_id,
               created_at, finished_at, error_message
        FROM tasks WHERE id = $1
        `,
        [taskId]
    );

    if (taskRes.rows.length === 0) return null;
    const task = taskRes.rows[0];

    const jobsRes = await query(
        `
        SELECT id, subject, priority, ai_code, status, attempts, image_id, error, queued_at, started_at, finished_at
        FROM jobs WHERE task_id = $1
        ORDER BY queued_at ASC
        `,
        [taskId]
    );

    const imagesRes = await query(
        `
        SELECT id, subject, name_en, ai_code, model_id, ext, minio_key, thumb_key,
               width, height, category, gen_ms, source, created_at
        FROM images WHERE task_id = $1
        ORDER BY created_at DESC
        `,
        [taskId]
    );

    return {
        task,
        jobs: jobsRes.rows,
        images: imagesRes.rows.map((img) => ({
            ...img,
            ...formatImageItem(img),
        })),
    };
}

export async function listTasks({ status = 'all', kind = 'all', userId = null, page = 1, pageSize = 20 } = {}) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(pageSize, 10) || 20));
    const offset = (p - 1) * limit;

    const conditions = [];
    const params = [];
    let idx = 1;

    if (status && status !== 'all') {
        conditions.push(`t.status = $${idx++}`);
        params.push(String(status).toUpperCase());
    }

    if (kind && kind !== 'all') {
        conditions.push(`t.kind = $${idx++}`);
        params.push(String(kind).toLowerCase());
    }

    if (userId) {
        conditions.push(`t.user_id = $${idx++}`);
        params.push(userId);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await query(`SELECT COUNT(*)::INT AS total FROM tasks t ${where}`, params);
    const total = countRes.rows[0]?.total || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    const rowsRes = await query(
        `
        SELECT
            t.id, t.query_raw, t.query_norm, t.kind, t.status, t.variations,
            t.retry_of_task_id, t.error_message, t.created_at, t.finished_at,
            COUNT(j.id)::INT AS jobs_total,
            COUNT(j.id) FILTER (WHERE j.status = 'COMPLETED')::INT AS jobs_completed,
            COUNT(j.id) FILTER (WHERE j.status = 'FAILED')::INT AS jobs_failed,
            COUNT(j.id) FILTER (WHERE j.status IN ('QUEUED', 'PROCESSING'))::INT AS jobs_active
        FROM tasks t
        LEFT JOIN jobs j ON j.task_id = t.id
        ${where}
        GROUP BY t.id
        ORDER BY t.created_at DESC
        LIMIT $${idx} OFFSET $${idx + 1}
        `,
        [...params, limit, offset]
    );

    const taskIds = rowsRes.rows.map((r) => r.id);
    const imagesByTask = new Map();

    if (taskIds.length > 0) {
        const imgsRes = await query(
            `
            SELECT id, task_id, subject, name_en, ai_code, model_id, ext,
                   minio_key, thumb_key, width, height, category, gen_ms, source, created_at
            FROM images
            WHERE task_id = ANY($1::uuid[])
            ORDER BY created_at DESC
            `,
            [taskIds]
        );
        for (const row of imgsRes.rows) {
            if (!imagesByTask.has(row.task_id)) imagesByTask.set(row.task_id, []);
            imagesByTask.get(row.task_id).push(formatImageItem(row));
        }
    }

    return {
        page: p,
        page_size: limit,
        total,
        total_pages: totalPages,
        items: rowsRes.rows.map((r) => ({
            ...r,
            images: imagesByTask.get(r.id) || [],
        })),
    };
}

export async function retryTask(taskId, userId = null, ip = '127.0.0.1') {
    const existing = await query('SELECT id, query_raw, kind, status, variations FROM tasks WHERE id = $1', [taskId]);
    if (existing.rows.length === 0) {
        const err = new Error('Task not found.');
        err.statusCode = 404;
        throw err;
    }

    const oldTask = existing.rows[0];
    if (oldTask.status === 'QUEUED' || oldTask.status === 'PROCESSING') {
        const err = new Error('Task is still active and cannot be retried yet.');
        err.statusCode = 409;
        throw err;
    }

    return createSearchTask(oldTask.query_raw, ip, {
        userId,
        kind: oldTask.kind || 'studio',
        variations: oldTask.variations || 4,
        retryOfTaskId: oldTask.id,
    });
}
