import { query } from '../db/index.js';
import { config } from '../config.js';
import { getTextEmbedding } from './embeddingClient.js';
import { createSearchTask } from './taskService.js';
import { formatImageItem } from './imageService.js';
import { sanitizePromptInput } from '../utils/validation.js';

export async function searchImages(rawQuery, page = 1, pageSize = 50, clientIp = '127.0.0.1', userId = null) {
    const queryNorm = sanitizePromptInput(rawQuery, 160).toLowerCase();
    const p = Math.max(1, parseInt(page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(pageSize, 10) || 50));

    if (!queryNorm) {
        return {
            items: [],
            total: 0,
            page: p,
            page_size: limit,
            total_pages: 1,
            has_task: false,
            level: 0,
            status: 'EMPTY',
            message: 'Please enter a search query.',
        };
    }

    // 1. Compute CLIP text embedding
    const queryEmbedding = await getTextEmbedding(queryNorm);
    const vectorStr = `[${queryEmbedding.join(',')}]`;

    // 2. Hybrid Search: PostgreSQL pg_trgm text matching + CLIP pgvector cosine similarity
    const searchSql = `
        SELECT
            i.id, i.subject, i.name_en, i.ai_code, i.model_id, i.ext,
            i.minio_key, i.thumb_key, i.width, i.height, i.prompt,
            i.category, i.description, i.seed, i.gen_ms, i.source,
            i.task_id, i.is_public, i.owner_id, i.created_at,
            (1 - (i.embedding <=> $1::vector)) AS clip_score,
            CASE
                WHEN i.name_en ILIKE $2 THEN 1.0
                WHEN i.subject ILIKE $2 THEN 0.9
                WHEN similarity(i.subject, $3) > 0.3 THEN similarity(i.subject, $3)
                ELSE 0.0
            END AS text_score,
            CASE WHEN usi.image_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_saved
        FROM images i
        LEFT JOIN user_saved_images usi
            ON usi.image_id = i.id AND usi.user_id = $4::uuid
        WHERE i.is_public = TRUE OR ($4::uuid IS NOT NULL AND i.owner_id = $4::uuid)
        ORDER BY
            (
                (CASE WHEN i.name_en ILIKE $2 OR i.subject ILIKE $2 THEN 0.5 ELSE 0.0 END) +
                (1 - (i.embedding <=> $1::vector)) * 0.5
            ) DESC,
            i.created_at DESC
        LIMIT 200
    `;

    const ilikePattern = `%${queryNorm}%`;
    const searchRes = await query(searchSql, [vectorStr, ilikePattern, queryNorm, userId]);
    const allMatches = searchRes.rows;

    const threshold = config.clipSimilarityThreshold; // default 0.27
    const strongMatches = [];
    const closestMatches = [];

    for (const row of allMatches) {
        const isExactOrHighCosine = row.text_score >= 0.5 || row.clip_score >= threshold;
        const formatted = formatImageItem(row);
        formatted.clip_score = parseFloat((row.clip_score || 0).toFixed(3));
        formatted.text_score = parseFloat((row.text_score || 0).toFixed(3));

        if (isExactOrHighCosine) {
            formatted.is_closest = false;
            strongMatches.push(formatted);
        } else {
            formatted.is_closest = true;
            closestMatches.push(formatted);
        }
    }

    const workersRes = await query(`
        SELECT COUNT(*)::INT AS count FROM workers
        WHERE ai_code <> 'upload'
          AND status IN ('ONLINE', 'BUSY')
          AND last_heartbeat > NOW() - INTERVAL '60 seconds'
    `);
    const activeWorkersCount = workersRes.rows[0]?.count || 0;

    // Tier 0: Exact or strong semantic match exists -> return immediately without generating
    if (strongMatches.length >= 1) {
        const total = strongMatches.length;
        const totalPages = Math.ceil(total / limit) || 1;
        const offset = (p - 1) * limit;
        const pageItems = strongMatches.slice(offset, offset + limit);

        return {
            level: 0,
            status: 'READY',
            query: queryNorm,
            page: p,
            page_size: limit,
            total,
            total_pages: totalPages,
            strong_count: total,
            similar_count: closestMatches.length,
            items: pageItems,
            has_task: false,
            message: `Found ${total} matching ${total === 1 ? 'asset' : 'assets'} in the warehouse.`,
        };
    }

    // Tier 1-3: No strong match yet -> automatically enqueue high-priority generation & show closest similar images meanwhile
    const taskInfo = await createSearchTask(queryNorm, clientIp, { userId, kind: 'search', variations: 4 });
    const mergedResults = [...strongMatches, ...closestMatches];
    const total = mergedResults.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const offset = (p - 1) * limit;
    const pageItems = mergedResults.slice(offset, offset + limit);

    let level = 1;
    let statusMessage = 'Generating new matching assets in real time...';

    if (activeWorkersCount === 0) {
        level = 3;
        statusMessage = 'Task queued — waiting for an available generation engine to start processing.';
    } else if (taskInfo.status === 'QUEUED') {
        level = 1;
        statusMessage = 'High-priority generation task queued. Showing semantically similar assets while rendering.';
    }

    return {
        level,
        status: 'GENERATING',
        task_id: taskInfo.taskId,
        reused: taskInfo.reused,
        active_workers: activeWorkersCount,
        query: queryNorm,
        page: p,
        page_size: limit,
        total,
        total_pages: totalPages,
        strong_count: 0,
        similar_count: total,
        items: pageItems,
        has_task: true,
        message: statusMessage,
    };
}
