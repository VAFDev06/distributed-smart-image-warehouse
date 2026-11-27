import { query } from '../db/index.js';
import { config } from '../config.js';
import { getTextEmbedding } from './embeddingClient.js';
import { sendNtfyLog } from './ntfyService.js';
import { emitTaskEvent } from './taskService.js';
import { classifySubject } from './promptEnricher.js';

const SORT_MAP = {
    newest: 'i.created_at DESC, i.id DESC',
    oldest: 'i.created_at ASC, i.id ASC',
    fastest: 'COALESCE(i.gen_ms, 999999) ASC, i.created_at DESC',
    name: 'i.subject ASC, i.created_at DESC',
};

const ENGINE_LABELS = {
    '1.1': 'Studio Engine A1',
    '1.2': 'Studio Engine A2',
    '3.1': 'Studio Engine B1',
    '3.2': 'Studio Engine B2',
    upload: 'User Upload',
};

export function getPublicEngineLabel(aiCode) {
    return ENGINE_LABELS[aiCode] || `Studio Engine ${aiCode}`;
}

export async function getImagesPage(pageOrOptions = 1, legacyPageSize = 50) {
    let opts;
    if (typeof pageOrOptions === 'object' && pageOrOptions !== null) {
        opts = pageOrOptions;
    } else {
        opts = { page: pageOrOptions, pageSize: legacyPageSize };
    }

    const p = Math.max(1, parseInt(opts.page || '1', 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(opts.pageSize || '50', 10) || 50));
    const offset = (p - 1) * limit;
    const sortSql = SORT_MAP[opts.sort] || SORT_MAP.newest;

    const conditions = ['(i.is_public = TRUE OR ($1::uuid IS NOT NULL AND i.owner_id = $1::uuid))'];
    const params = [opts.userId || null];
    let idx = 2;

    if (opts.category && opts.category !== 'all') {
        conditions.push(`COALESCE(i.category, 'general') = $${idx++}`);
        params.push(String(opts.category).toLowerCase().trim());
    }

    if (opts.ext && ['jpg', 'png', 'webp'].includes(String(opts.ext).toLowerCase())) {
        conditions.push(`LOWER(i.ext) = $${idx++}`);
        params.push(String(opts.ext).toLowerCase());
    }

    if (opts.ai_code) {
        conditions.push(`i.ai_code = $${idx++}`);
        params.push(String(opts.ai_code).trim());
    }

    if (opts.q && String(opts.q).trim()) {
        conditions.push(`(i.subject ILIKE $${idx} OR i.name_en ILIKE $${idx})`);
        params.push(`%${String(opts.q).trim()}%`);
        idx++;
    }

    const whereClause = conditions.join(' AND ');

    const countRes = await query(`SELECT COUNT(*)::INT AS total FROM images i WHERE ${whereClause}`, params);
    const total = countRes.rows[0]?.total || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    const sql = `
        SELECT
            i.id, i.subject, i.name_en, i.ai_code, i.model_id, i.ext,
            i.minio_key, i.thumb_key, i.width, i.height, i.prompt,
            i.category, i.description, i.file_size_bytes, i.is_public, i.owner_id,
            i.seed, i.gen_ms, i.source, i.task_id, i.created_at,
            CASE WHEN usi.image_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_saved
        FROM images i
        LEFT JOIN user_saved_images usi
            ON usi.image_id = i.id AND usi.user_id = $1::uuid
        WHERE ${whereClause}
        ORDER BY ${sortSql}
        LIMIT $${idx} OFFSET $${idx + 1}
    `;
    const rowsRes = await query(sql, [...params, limit, offset]);
    const items = rowsRes.rows.map((img) => formatImageItem(img));

    return {
        page: p,
        page_size: limit,
        total,
        total_pages: totalPages,
        has_next: p < totalPages,
        has_prev: p > 1,
        items,
    };
}

export async function getImageById(id, userId = null) {
    const sql = `
        SELECT
            i.*,
            CASE WHEN usi.image_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_saved
        FROM images i
        LEFT JOIN user_saved_images usi
            ON usi.image_id = i.id AND usi.user_id = $2::uuid
        WHERE i.id = $1
          AND (i.is_public = TRUE OR ($2::uuid IS NOT NULL AND i.owner_id = $2::uuid))
        LIMIT 1
    `;
    const res = await query(sql, [id, userId]);
    if (res.rows.length === 0) return null;

    const row = res.rows[0];
    const formatted = formatImageItem(row, true);

    // Fetch semantically similar public assets via pgvector
    try {
        const similar = await getSimilarImages(id, 8, userId);
        formatted.related_images = similar;
    } catch {
        formatted.related_images = [];
    }

    return formatted;
}

export async function getSimilarImages(imageId, limit = 8, userId = null) {
    const capped = Math.max(1, Math.min(24, parseInt(limit, 10) || 8));
    const sql = `
        SELECT
            i.id, i.subject, i.name_en, i.ai_code, i.model_id, i.ext,
            i.minio_key, i.thumb_key, i.width, i.height, i.category,
            i.gen_ms, i.source, i.created_at,
            (1 - (i.embedding <=> target.embedding)) AS clip_score,
            CASE WHEN usi.image_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_saved
        FROM images i
        CROSS JOIN (SELECT embedding FROM images WHERE id = $1 AND embedding IS NOT NULL) AS target
        LEFT JOIN user_saved_images usi
            ON usi.image_id = i.id AND usi.user_id = $3::uuid
        WHERE i.id <> $1
          AND i.embedding IS NOT NULL
          AND (i.is_public = TRUE OR ($3::uuid IS NOT NULL AND i.owner_id = $3::uuid))
        ORDER BY i.embedding <=> target.embedding ASC
        LIMIT $2
    `;
    const res = await query(sql, [imageId, capped, userId]);
    return res.rows.map((row) => {
        const item = formatImageItem(row);
        item.clip_score = parseFloat((row.clip_score || 0).toFixed(3));
        return item;
    });
}

export async function getCategories() {
    const res = await query(`
        SELECT
            COALESCE(NULLIF(category, ''), 'general') AS category,
            COUNT(*)::INT AS count
        FROM images
        WHERE is_public = TRUE
        GROUP BY COALESCE(NULLIF(category, ''), 'general')
        ORDER BY count DESC, category ASC
    `);
    return res.rows;
}

/**
 * Public-safe aggregate stats.
 * Never exposes internal server hostnames, VM names, student/member names, or VRAM/memory internals.
 */
export async function getStats() {
    const statsSql = `
        SELECT
            ai_code, model_id, worker_status,
            total_images, avg_gen_ms, last_image_at
        FROM v_stats
        WHERE ai_code <> 'upload'
        ORDER BY ai_code ASC
    `;
    const res = await query(statsSql);

    const totalCountRes = await query('SELECT COUNT(*)::INT AS total FROM images WHERE is_public = TRUE');
    const totalImages = totalCountRes.rows[0]?.total || 0;

    const avgRes = await query('SELECT COALESCE(AVG(gen_ms), 0)::INT AS avg_ms FROM images WHERE gen_ms > 0');
    const avgGenMs = avgRes.rows[0]?.avg_ms || 0;

    const sanitizedWorkers = res.rows.map((w) => ({
        ai_code: w.ai_code,
        engine_name: getPublicEngineLabel(w.ai_code),
        model_id: w.model_id,
        worker_status: w.worker_status,
        total_images: w.total_images,
        avg_gen_ms: w.avg_gen_ms,
        last_image_at: w.last_image_at,
    }));

    const onlineWorkers = sanitizedWorkers.filter(
        (w) => w.worker_status === 'ONLINE' || w.worker_status === 'BUSY'
    ).length;

    return {
        total_images: totalImages,
        online_workers: onlineWorkers,
        total_workers: sanitizedWorkers.length,
        avg_gen_ms: avgGenMs,
        workers: sanitizedWorkers,
        timestamp: new Date().toISOString(),
    };
}

/**
 * Detailed infrastructure worker telemetry (Admin API only).
 */
export async function getAdminWorkerTelemetry() {
    const res = await query(`
        SELECT
            ai_code, member_id, member_name, vm, model_id,
            worker_status, last_heartbeat, vram_free_mb, mem_mb,
            total_images, avg_gen_ms, last_image_at
        FROM v_stats
        ORDER BY ai_code ASC
    `);
    return res.rows;
}

export async function saveImage({
    subject,
    ai_code,
    model_id,
    ext,
    object_key,
    thumb_key,
    width = 256,
    height = 256,
    prompt,
    style,
    category = null,
    description = null,
    seed,
    gen_ms,
    file_size_bytes = 0,
    source = 'background',
    owner_id = null,
    is_public = true,
    task_id = null,
}) {
    const cleanSubject = (subject || 'untitled').toLowerCase().trim();
    const name_en = `${cleanSubject} ${ai_code}.${ext}`;
    const resolvedCategory = category || classifySubject(cleanSubject);

    const embedding = await getTextEmbedding(`${cleanSubject}, ${style || config.style}`);
    const vectorStr = `[${embedding.join(',')}]`;

    const sql = `
        INSERT INTO images (
            subject, name_en, ai_code, model_id, ext,
            minio_key, thumb_key, width, height, prompt, style,
            category, description, seed, gen_ms, file_size_bytes,
            source, owner_id, is_public, task_id, embedding
        ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10, $11,
            $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21::vector
        )
        ON CONFLICT (subject, ai_code) DO UPDATE SET
            minio_key = EXCLUDED.minio_key,
            thumb_key = EXCLUDED.thumb_key,
            gen_ms = EXCLUDED.gen_ms,
            category = COALESCE(EXCLUDED.category, images.category),
            task_id = COALESCE(EXCLUDED.task_id, images.task_id),
            created_at = NOW()
        RETURNING *
    `;

    const res = await query(sql, [
        cleanSubject,
        name_en,
        ai_code,
        model_id || 'SD 1.5',
        ext,
        object_key,
        thumb_key,
        width,
        height,
        prompt || '',
        style || config.style,
        resolvedCategory,
        description || `AI-generated ${cleanSubject} visual asset`,
        seed || Math.floor(Math.random() * 1000000),
        gen_ms || 0,
        file_size_bytes || 0,
        source,
        owner_id,
        is_public,
        task_id,
        vectorStr,
    ]);

    const saved = res.rows[0];

    await query(
        `
        UPDATE workers
        SET images_total = (SELECT COUNT(*)::INT FROM images WHERE ai_code = $1),
            updated_at = NOW()
        WHERE ai_code = $1
        `,
        [ai_code]
    ).catch(() => {});

    const formatted = formatImageItem(saved, true);

    sendNtfyLog('image_created', {
        name: name_en,
        ai_code,
        gen_ms,
        task_id,
    });

    if (task_id) {
        emitTaskEvent(task_id, 'image_completed', {
            task_id,
            image: formatted,
            message: `${getPublicEngineLabel(ai_code)} finished rendering "${cleanSubject}"`,
        });
    }

    return formatted;
}

export function formatImageItem(img, full = false) {
    const base = config.minio.publicBaseUrl;
    const bucketImg = config.minio.bucketImages;
    const bucketThumb = config.minio.bucketThumbs;

    const item = {
        id: img.id,
        subject: img.subject,
        name_en: img.name_en,
        ai_code: img.ai_code,
        engine_name: getPublicEngineLabel(img.ai_code),
        model_id: img.model_id,
        ext: img.ext,
        category: img.category || classifySubject(img.subject),
        url: `${base}/${bucketImg}/${String(img.minio_key || '').replace(/^images\//, '')}`,
        thumb_url: `${base}/${bucketThumb}/${String(img.thumb_key || '').replace(/^thumbs\//, '')}`,
        width: img.width,
        height: img.height,
        gen_ms: img.gen_ms,
        source: img.source,
        is_public: img.is_public !== undefined ? img.is_public : true,
        is_saved: Boolean(img.is_saved),
        created_at: img.created_at,
    };

    if (full) {
        item.prompt = img.prompt;
        item.style = img.style;
        item.description = img.description || `AI-generated ${img.subject} asset`;
        item.seed = img.seed;
        item.task_id = img.task_id;
        item.file_size_bytes = img.file_size_bytes || 0;
        item.owner_id = img.owner_id || null;
    }

    return item;
}
