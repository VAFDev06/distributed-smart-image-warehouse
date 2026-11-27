import { v4 as uuidv4 } from 'uuid';
import { query } from '../db/index.js';
import { getPresignedUploadUrl } from '../storage/minio.js';
import { config } from '../config.js';
import { saveImage, getPublicEngineLabel } from './imageService.js';
import { emitTaskEvent } from './taskService.js';
import { sendNtfyAlert } from './ntfyService.js';
import { logEvent } from '../utils/logger.js';

export async function handleHeartbeat({
    ai_code,
    member_id,
    member_name,
    vm,
    model_id,
    status,
    mem_mb,
    vram_free_mb,
    images_total,
    version,
}) {
    if (!ai_code) throw new Error('Missing ai_code in heartbeat');

    const sql = `
        INSERT INTO workers (
            ai_code, member_id, member_name, vm, model_id,
            status, last_heartbeat, mem_mb, vram_free_mb, images_total, version, updated_at
        ) VALUES (
            $1, $2, $3, $4, $5,
            $6, NOW(), $7, $8, $9, $10, NOW()
        )
        ON CONFLICT (ai_code) DO UPDATE SET
            status = EXCLUDED.status,
            last_heartbeat = NOW(),
            mem_mb = EXCLUDED.mem_mb,
            vram_free_mb = EXCLUDED.vram_free_mb,
            images_total = COALESCE(EXCLUDED.images_total, workers.images_total),
            version = EXCLUDED.version,
            updated_at = NOW()
        RETURNING *
    `;

    const res = await query(sql, [
        ai_code,
        member_id || 1,
        member_name || 'Compute Node',
        vm || 'worker-node',
        model_id || 'SD 1.5',
        status || 'ONLINE',
        mem_mb || 0,
        vram_free_mb || 0,
        images_total || 0,
        version || 'v2.0',
    ]);

    return res.rows[0];
}

export async function claimJob(jobId, aiCode) {
    const jobRes = await query(
        `
        UPDATE jobs
        SET status = 'PROCESSING', ai_code = $1, started_at = NOW(), attempts = attempts + 1
        WHERE id = $2 AND status IN ('QUEUED', 'PROCESSING')
        RETURNING *
        `,
        [aiCode, jobId]
    );

    if (jobRes.rows.length === 0) {
        throw new Error(`Job ${jobId} not found or not in QUEUED status`);
    }

    const job = jobRes.rows[0];

    if (job.task_id) {
        await query(`UPDATE tasks SET status = 'PROCESSING' WHERE id = $1`, [job.task_id]);

        const activeWorkersRes = await query(
            `SELECT DISTINCT ai_code FROM jobs WHERE task_id = $1 AND ai_code IS NOT NULL`,
            [job.task_id]
        );
        const activeList = activeWorkersRes.rows.map((r) => getPublicEngineLabel(r.ai_code)).join(', ');

        emitTaskEvent(job.task_id, 'job_started', {
            job_id: jobId,
            task_id: job.task_id,
            ai_code: aiCode,
            engine_name: getPublicEngineLabel(aiCode),
            message: `${activeList} rendering assets in parallel...`,
        });
    }

    await query(`UPDATE workers SET status = 'BUSY' WHERE ai_code = $1`, [aiCode]);

    return job;
}

export async function getUploadUrls(jobId, ext = 'jpg') {
    const fileId = uuidv4();
    const cleanExt = String(ext).toLowerCase().replace(/^\./, '');
    const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(cleanExt) ? (cleanExt === 'jpeg' ? 'jpg' : cleanExt) : 'jpg';
    const objectKey = `${fileId}.${safeExt}`;
    const thumbKey = `${fileId}.${safeExt}`;

    const uploadUrl = await getPresignedUploadUrl(config.minio.bucketImages, objectKey, 900);
    const thumbUploadUrl = await getPresignedUploadUrl(config.minio.bucketThumbs, thumbKey, 900);

    return {
        file_id: fileId,
        ext: safeExt,
        object_key: objectKey,
        thumb_key: thumbKey,
        upload_url: uploadUrl,
        thumb_upload_url: thumbUploadUrl,
    };
}

export async function completeJob(jobId, resultData) {
    const {
        ai_code,
        model_id,
        seed,
        gen_ms,
        width = 256,
        height = 256,
        ext = 'jpg',
        object_key,
        thumb_key,
    } = resultData;

    const jobRes = await query(`SELECT * FROM jobs WHERE id = $1`, [jobId]);
    if (jobRes.rows.length === 0) throw new Error(`Job ${jobId} not found`);
    const job = jobRes.rows[0];

    // Check task owner & kind if linked
    let ownerId = null;
    let source = job.priority >= 9 ? 'search' : 'background';
    if (job.task_id) {
        const tRes = await query('SELECT user_id, kind FROM tasks WHERE id = $1', [job.task_id]);
        if (tRes.rows[0]) {
            ownerId = tRes.rows[0].user_id || null;
            if (tRes.rows[0].kind === 'studio') source = 'studio';
        }
    }

    const savedImage = await saveImage({
        subject: job.subject,
        ai_code,
        model_id: model_id || 'SD 1.5',
        ext,
        object_key,
        thumb_key,
        width,
        height,
        prompt: job.prompt,
        seed,
        gen_ms,
        source,
        owner_id: ownerId,
        is_public: true,
        task_id: job.task_id,
    });

    await query(
        `
        UPDATE jobs
        SET status = 'COMPLETED', image_id = $1, finished_at = NOW()
        WHERE id = $2
        `,
        [savedImage.id, jobId]
    );

    if (job.task_id) {
        const remainingRes = await query(
            `
            SELECT COUNT(*)::INT AS count FROM jobs
            WHERE task_id = $1 AND status IN ('QUEUED', 'PROCESSING')
            `,
            [job.task_id]
        );
        const remainingCount = remainingRes.rows[0]?.count || 0;

        logEvent('info', 'worker', 'Job completed', {
            task_id: job.task_id,
            job_id: jobId,
            ai_code,
            remaining: remainingCount,
        });

        if (remainingCount === 0) {
            await query(
                `UPDATE tasks SET status = 'COMPLETED', finished_at = NOW() WHERE id = $1`,
                [job.task_id]
            );

            emitTaskEvent(job.task_id, 'task_completed', {
                task_id: job.task_id,
                image: savedImage,
                message: 'All generation jobs have finished.',
            });
        }
    }

    await query(`UPDATE workers SET status = 'ONLINE' WHERE ai_code = $1`, [ai_code]);

    return { success: true, image: savedImage };
}

export async function failJob(jobId, errorMsg) {
    const cleanErr = String(errorMsg || 'Generation failed').slice(0, 500);
    const jobRes = await query(
        `
        UPDATE jobs
        SET status = 'FAILED', error = $1, finished_at = NOW()
        WHERE id = $2
        RETURNING *
        `,
        [cleanErr, jobId]
    );

    if (jobRes.rows.length > 0) {
        const job = jobRes.rows[0];
        if (job.ai_code) {
            await query(`UPDATE workers SET status = 'ONLINE' WHERE ai_code = $1`, [job.ai_code]);
        }
        if (job.task_id) {
            const summaryRes = await query(
                `
                SELECT
                    COUNT(*) FILTER (WHERE status IN ('QUEUED', 'PROCESSING'))::INT AS remaining,
                    COUNT(*) FILTER (WHERE status = 'COMPLETED')::INT AS completed
                FROM jobs
                WHERE task_id = $1
                `,
                [job.task_id]
            );
            const { remaining = 0, completed = 0 } = summaryRes.rows[0] || {};

            if (remaining === 0) {
                const finalStatus = completed > 0 ? 'COMPLETED' : 'FAILED';
                await query(
                    `
                    UPDATE tasks
                    SET status = $2, error_message = CASE WHEN $2 = 'FAILED' THEN $3 ELSE error_message END, finished_at = NOW()
                    WHERE id = $1
                    `,
                    [job.task_id, finalStatus, cleanErr]
                );

                emitTaskEvent(job.task_id, finalStatus === 'FAILED' ? 'task_failed' : 'task_completed', {
                    task_id: job.task_id,
                    status: finalStatus,
                    error: finalStatus === 'FAILED' ? cleanErr : undefined,
                    message:
                        finalStatus === 'FAILED'
                            ? `Generation failed: ${cleanErr}`
                            : 'Generation task completed with partial results.',
                });
            } else {
                emitTaskEvent(job.task_id, 'job_failed', {
                    job_id: jobId,
                    error: cleanErr,
                    message: `One rendering job failed. Waiting for remaining engines...`,
                });
            }
        }
        sendNtfyAlert('high', `Job ${jobId} failed`, cleanErr);
    }
}

/**
 * Watchdog: marks workers offline if no heartbeat received for > 60 seconds.
 */
export function startWorkerWatchdog() {
    const timer = setInterval(async () => {
        try {
            const timeoutRes = await query(`
                UPDATE workers
                SET status = 'OFFLINE', updated_at = NOW()
                WHERE ai_code <> 'upload'
                  AND status IN ('ONLINE', 'BUSY')
                  AND last_heartbeat < NOW() - INTERVAL '60 seconds'
                RETURNING ai_code, vm
            `);

            for (const row of timeoutRes.rows) {
                logEvent('warn', 'watchdog', `Worker ${row.ai_code} timed out and marked OFFLINE`, {
                    ai_code: row.ai_code,
                    vm: row.vm,
                });
                sendNtfyAlert(
                    'warning',
                    `Worker ${row.ai_code} offline`,
                    `Worker ${row.ai_code} has not sent a heartbeat for over 60 seconds.`
                );
            }
        } catch {
            // DB might be reconnecting
        }
    }, 15000);

    if (timer.unref) timer.unref();
    return timer;
}
