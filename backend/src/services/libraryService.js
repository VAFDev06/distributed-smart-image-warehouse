import { v4 as uuidv4 } from 'uuid';
import { query } from '../db/index.js';
import { config } from '../config.js';
import { uploadBuffer, minioClient } from '../storage/minio.js';
import { getTextEmbedding } from './embeddingClient.js';
import { formatImageItem } from './imageService.js';
import { classifySubject } from './promptEnricher.js';
import { detectImageTypeFromBuffer, sanitizePromptInput } from '../utils/validation.js';
import { logEvent } from '../utils/logger.js';

const LIBRARY_SORTS = {
    newest: 'added_at DESC',
    oldest: 'added_at ASC',
    name: 'subject ASC, added_at DESC',
};

export async function getUserLibrary(userId, { q = '', filter = 'all', collectionId = null, sort = 'newest', page = 1, pageSize = 30 } = {}) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(pageSize, 10) || 30));
    const offset = (p - 1) * limit;
    const orderBy = LIBRARY_SORTS[sort] || LIBRARY_SORTS.newest;

    const conditions = [];
    const params = [userId];
    let idx = 2;

    if (filter === 'uploads') {
        conditions.push(`entry.ownership = 'uploaded'`);
    } else if (filter === 'saved') {
        conditions.push(`entry.ownership = 'saved'`);
    } else if (filter === 'generated') {
        conditions.push(`entry.ownership = 'generated'`);
    }

    if (collectionId) {
        conditions.push(`entry.collection_id = $${idx++}::uuid`);
        params.push(collectionId);
    }

    if (q && q.trim()) {
        conditions.push(`(entry.subject ILIKE $${idx} OR entry.name_en ILIKE $${idx} OR COALESCE(entry.description, '') ILIKE $${idx})`);
        params.push(`%${q.trim()}%`);
        idx++;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const cte = `
        WITH entry AS (
            SELECT
                i.id, i.subject, i.name_en, i.ai_code, i.model_id, i.ext,
                i.minio_key, i.thumb_key, i.width, i.height, i.category,
                i.description, i.gen_ms, i.source, i.is_public, i.owner_id,
                i.file_size_bytes, i.created_at,
                usi.collection_id,
                COALESCE(usi.saved_at, i.created_at) AS added_at,
                CASE
                    WHEN i.owner_id = $1::uuid AND i.source = 'upload' THEN 'uploaded'
                    WHEN i.owner_id = $1::uuid THEN 'generated'
                    ELSE 'saved'
                END AS ownership,
                CASE WHEN usi.image_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_saved
            FROM images i
            LEFT JOIN user_saved_images usi
                ON usi.image_id = i.id AND usi.user_id = $1::uuid
            WHERE i.owner_id = $1::uuid OR usi.user_id = $1::uuid
        )
    `;

    const countRes = await query(`${cte} SELECT COUNT(*)::INT AS total FROM entry ${where}`, params);
    const total = countRes.rows[0]?.total || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    const rowsRes = await query(
        `${cte} SELECT * FROM entry ${where} ORDER BY ${orderBy} LIMIT $${idx} OFFSET $${idx + 1}`,
        [...params, limit, offset]
    );

    return {
        page: p,
        page_size: limit,
        total,
        total_pages: totalPages,
        items: rowsRes.rows.map((row) => ({
            ...formatImageItem(row, true),
            ownership: row.ownership,
            collection_id: row.collection_id || null,
            added_at: row.added_at,
        })),
    };
}

export async function saveImageToLibrary(userId, imageId, collectionId = null) {
    // Ensure target image exists and user is allowed to see it
    const imgRes = await query(
        'SELECT id FROM images WHERE id = $1 AND (is_public = TRUE OR owner_id = $2::uuid)',
        [imageId, userId]
    );
    if (imgRes.rows.length === 0) {
        const err = new Error('Image not found or inaccessible.');
        err.statusCode = 404;
        throw err;
    }

    if (collectionId) {
        const colRes = await query('SELECT id FROM collections WHERE id = $1 AND user_id = $2', [collectionId, userId]);
        if (colRes.rows.length === 0) {
            const err = new Error('Collection not found.');
            err.statusCode = 404;
            throw err;
        }
    }

    await query(
        `
        INSERT INTO user_saved_images (user_id, image_id, collection_id)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, image_id) DO UPDATE SET
            collection_id = COALESCE(EXCLUDED.collection_id, user_saved_images.collection_id),
            saved_at = NOW()
        `,
        [userId, imageId, collectionId]
    );

    return { saved: true, image_id: imageId, collection_id: collectionId };
}

export async function unsaveImageFromLibrary(userId, imageId) {
    await query('DELETE FROM user_saved_images WHERE user_id = $1 AND image_id = $2', [userId, imageId]);
    return { saved: false, image_id: imageId };
}

export async function uploadUserImage(userId, file, { subject, description = '', category = '', isPublic = false } = {}) {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        const err = new Error('Please choose an image file to upload.');
        err.statusCode = 400;
        throw err;
    }

    if (file.buffer.length > config.maxUploadBytes) {
        const err = new Error(`File exceeds maximum allowed size (${Math.round(config.maxUploadBytes / (1024 * 1024))} MB).`);
        err.statusCode = 413;
        throw err;
    }

    // Strict magic-byte verification (never trust extension/MIME alone)
    const detected = detectImageTypeFromBuffer(file.buffer);
    if (!detected) {
        const err = new Error('Unsupported or invalid image file. Only JPEG, PNG, and WebP images are allowed.');
        err.statusCode = 400;
        throw err;
    }

    const cleanSubject = sanitizePromptInput(subject || file.originalname?.replace(/\.[^.]+$/, '') || 'uploaded asset', 120).toLowerCase();
    if (!cleanSubject) {
        const err = new Error('Asset title / subject is required.');
        err.statusCode = 400;
        throw err;
    }

    const cleanDesc = sanitizePromptInput(description, 500);
    const resolvedCategory = sanitizePromptInput(category, 50).toLowerCase() || classifySubject(cleanSubject);

    const fileId = uuidv4();
    const objectKey = `${fileId}.${detected.ext}`;
    const uniqueSubjectKey = `${cleanSubject} [${fileId.slice(0, 6)}]`;
    const nameEn = `${cleanSubject}.${detected.ext}`;

    // Ensure 'upload' worker exists for FK integrity
    await query(
        `
        INSERT INTO workers (ai_code, member_id, member_name, vm, model_id, status, last_heartbeat)
        VALUES ('upload', 0, 'User Upload', 'storage', 'Direct Asset Upload', 'ONLINE', NOW())
        ON CONFLICT (ai_code) DO NOTHING
        `
    );

    await uploadBuffer(config.minio.bucketImages, objectKey, file.buffer, detected.mime);
    await uploadBuffer(config.minio.bucketThumbs, objectKey, file.buffer, detected.mime);

    const embedding = await getTextEmbedding(`${cleanSubject} ${cleanDesc}`.trim());
    const vectorStr = `[${embedding.join(',')}]`;

    const inserted = await query(
        `
        INSERT INTO images (
            subject, name_en, ai_code, model_id, ext,
            minio_key, thumb_key, width, height, prompt, style,
            category, description, file_size_bytes, source, owner_id, is_public, embedding
        ) VALUES (
            $1, $2, 'upload', 'Direct Upload', $3,
            $4, $4, 512, 512, $5, 'uploaded',
            $6, $7, $8, 'upload', $9, $10, $11::vector
        )
        RETURNING *
        `,
        [
            uniqueSubjectKey,
            nameEn,
            detected.ext,
            objectKey,
            cleanDesc || cleanSubject,
            resolvedCategory,
            cleanDesc || `Uploaded asset: ${cleanSubject}`,
            file.buffer.length,
            userId,
            Boolean(isPublic),
            vectorStr,
        ]
    );

    const saved = inserted.rows[0];

    await query(
        `INSERT INTO user_saved_images (user_id, image_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, saved.id]
    );

    logEvent('info', 'library', 'User uploaded image', {
        user_id: userId,
        image_id: saved.id,
        mime: detected.mime,
        bytes: file.buffer.length,
    });

    return formatImageItem({ ...saved, is_saved: true }, true);
}

export async function deleteUserLibraryItem(userId, imageId, isAdmin = false) {
    const imgRes = await query('SELECT id, owner_id, source, minio_key, thumb_key FROM images WHERE id = $1', [imageId]);
    if (imgRes.rows.length === 0) {
        const err = new Error('Asset not found.');
        err.statusCode = 404;
        throw err;
    }

    const img = imgRes.rows[0];
    // If the user owns an uploaded asset (or is admin), delete the asset record & object; otherwise remove bookmark
    if ((img.owner_id === userId && img.source === 'upload') || isAdmin) {
        await query('DELETE FROM images WHERE id = $1', [imageId]);
        const keyImg = String(img.minio_key || '').replace(/^images\//, '');
        const keyThumb = String(img.thumb_key || '').replace(/^thumbs\//, '');
        if (keyImg) minioClient.removeObject(config.minio.bucketImages, keyImg).catch(() => {});
        if (keyThumb) minioClient.removeObject(config.minio.bucketThumbs, keyThumb).catch(() => {});
        return { deleted: true, action: 'deleted_asset', image_id: imageId };
    }

    const unsaveRes = await query(
        'DELETE FROM user_saved_images WHERE user_id = $1 AND image_id = $2 RETURNING image_id',
        [userId, imageId]
    );
    if (unsaveRes.rowCount === 0) {
        const err = new Error('You do not have permission to delete this asset.');
        err.statusCode = 403;
        throw err;
    }
    return { deleted: true, action: 'removed_from_library', image_id: imageId };
}

export async function bulkDeleteLibraryItems(userId, imageIds = [], isAdmin = false) {
    const results = [];
    for (const id of imageIds.slice(0, 100)) {
        try {
            const res = await deleteUserLibraryItem(userId, id, isAdmin);
            results.push(res);
        } catch (err) {
            results.push({ deleted: false, image_id: id, error: err.message });
        }
    }
    return results;
}

export async function listCollections(userId) {
    const res = await query(
        `
        SELECT
            c.id, c.name, c.description, c.created_at, c.updated_at,
            COUNT(usi.image_id)::INT AS item_count
        FROM collections c
        LEFT JOIN user_saved_images usi ON usi.collection_id = c.id
        WHERE c.user_id = $1
        GROUP BY c.id
        ORDER BY c.created_at DESC
        `,
        [userId]
    );
    return res.rows;
}

export async function createCollection(userId, { name, description = '' }) {
    const cleanName = sanitizePromptInput(name, 80);
    if (cleanName.length < 2) {
        const err = new Error('Collection name must be at least 2 characters.');
        err.statusCode = 400;
        throw err;
    }

    try {
        const res = await query(
            `
            INSERT INTO collections (user_id, name, description)
            VALUES ($1, $2, $3)
            RETURNING id, name, description, created_at, updated_at
            `,
            [userId, cleanName, sanitizePromptInput(description, 240)]
        );
        return { ...res.rows[0], item_count: 0 };
    } catch (err) {
        if (err.code === '23505') {
            const dup = new Error('A collection with this name already exists.');
            dup.statusCode = 409;
            throw dup;
        }
        throw err;
    }
}

export async function deleteCollection(userId, collectionId) {
    const res = await query('DELETE FROM collections WHERE id = $1 AND user_id = $2 RETURNING id', [collectionId, userId]);
    if (res.rowCount === 0) {
        const err = new Error('Collection not found.');
        err.statusCode = 404;
        throw err;
    }
    return { deleted: true, id: collectionId };
}
