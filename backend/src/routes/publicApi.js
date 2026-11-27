import express from 'express';
import {
    getImagesPage,
    getImageById,
    getSimilarImages,
    getCategories,
    getStats,
} from '../services/imageService.js';
import { searchImages } from '../services/searchService.js';
import {
    createSearchTask,
    getTaskStatus,
    listTasks,
    retryTask,
    registerSseClient,
} from '../services/taskService.js';
import { createRateLimiter, getClientIp } from '../middleware/security.js';
import { config } from '../config.js';
import { isValidUuid, parsePagination, sanitizePromptInput } from '../utils/validation.js';

export const publicApiRouter = express.Router();

const generateRateLimiter = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMaxGenerate,
    keyPrefix: 'generate',
});

/**
 * GET /v1/images?page=1&page_size=50&category=&sort=newest&ext=&q=
 * Preserves 50 newest public images per page by default.
 */
publicApiRouter.get('/images', async (req, res, next) => {
    try {
        const { page, pageSize } = parsePagination(req.query, 50, 100);
        const data = await getImagesPage({
            page,
            pageSize,
            category: req.query.category,
            sort: req.query.sort,
            ext: req.query.ext,
            ai_code: req.query.ai_code,
            q: req.query.q,
            userId: req.user?.id || null,
        });
        res.json(data);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/categories
 * Live category breakdown for discovery filters.
 */
publicApiRouter.get('/categories', async (req, res, next) => {
    try {
        const categories = await getCategories();
        res.json({ categories });
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/images/:id
 * Full image details plus semantically related assets.
 */
publicApiRouter.get('/images/:id', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid image identifier.' });
        }
        const image = await getImageById(req.params.id, req.user?.id || null);
        if (!image) return res.status(404).json({ error: 'Image not found.' });
        res.json(image);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/images/:id/similar
 * Visually & semantically similar images via pgvector CLIP embeddings.
 */
publicApiRouter.get('/images/:id/similar', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid image identifier.' });
        }
        const limit = Math.max(1, Math.min(24, parseInt(req.query.limit || '12', 10) || 12));
        const items = await getSimilarImages(req.params.id, limit, req.user?.id || null);
        res.json({ items, total: items.length });
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/search?q=...&page=1&page_size=50
 * Hybrid semantic search (pg_trgm + CLIP pgvector) with automatic fallback generation.
 */
publicApiRouter.get('/search', async (req, res, next) => {
    try {
        const q = req.query.q || '';
        const { page, pageSize } = parsePagination(req.query, 50, 100);
        const clientIp = getClientIp(req);

        const result = await searchImages(q, page, pageSize, clientIp, req.user?.id || null);
        res.json(result);
    } catch (err) {
        next(err);
    }
});

/**
 * POST /v1/generate
 * Explicit AI Studio image generation submission.
 */
publicApiRouter.post('/generate', generateRateLimiter, async (req, res, next) => {
    try {
        const prompt = sanitizePromptInput(req.body?.prompt || req.body?.subject || '', 200);
        if (prompt.length < 2) {
            return res.status(400).json({ error: 'Please enter a descriptive prompt (at least 2 characters).' });
        }

        const variations = Math.max(1, Math.min(4, parseInt(req.body?.variations || '4', 10) || 4));
        const negativePrompt = sanitizePromptInput(req.body?.negative_prompt || '', 300);
        const seed =
            req.body?.seed !== undefined && req.body?.seed !== null && req.body?.seed !== ''
                ? parseInt(req.body.seed, 10)
                : null;

        if (seed !== null && (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)) {
            return res.status(400).json({ error: 'Seed must be a positive integer between 0 and 2,147,483,647.' });
        }

        const task = await createSearchTask(prompt, getClientIp(req), {
            userId: req.user?.id || null,
            kind: 'studio',
            variations,
            negativePrompt,
            seed,
        });

        res.status(202).json({
            task_id: task.taskId,
            status: task.status,
            kind: task.kind,
            category: task.category,
            variations: task.variations,
            queue_published: task.queue_published,
            created_at: task.created_at,
            message: 'Generation request queued. Listen to real-time updates via SSE.',
        });
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/tasks
 * List recent generation tasks (Activity / Generation History).
 */
publicApiRouter.get('/tasks', async (req, res, next) => {
    try {
        const { page, pageSize } = parsePagination(req.query, 20, 50);
        const mine = req.query.mine === 'true' && req.user ? req.user.id : null;
        const data = await listTasks({
            status: req.query.status || 'all',
            kind: req.query.kind || 'all',
            userId: mine,
            page,
            pageSize,
        });
        res.json(data);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/tasks/:id
 * Check task status and associated worker jobs & outputs.
 */
publicApiRouter.get('/tasks/:id', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid task identifier.' });
        }
        const status = await getTaskStatus(req.params.id);
        if (!status) return res.status(404).json({ error: 'Task not found.' });
        res.json(status);
    } catch (err) {
        next(err);
    }
});

/**
 * POST /v1/tasks/:id/retry
 * Retry a failed or completed generation task.
 */
publicApiRouter.post('/tasks/:id/retry', generateRateLimiter, async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid task identifier.' });
        }
        const task = await retryTask(req.params.id, req.user?.id || null, getClientIp(req));
        res.status(202).json({
            task_id: task.taskId,
            status: task.status,
            variations: task.variations,
            message: 'Retry task queued successfully.',
        });
    } catch (err) {
        next(err);
    }
});

/**
 * GET /v1/tasks/:id/events
 * Real-time Server-Sent Events (SSE) progress stream.
 */
publicApiRouter.get('/tasks/:id/events', async (req, res) => {
    const taskId = req.params.id;
    if (!isValidUuid(taskId)) {
        return res.status(400).json({ error: 'Invalid task identifier.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(
        `event: connected\ndata: ${JSON.stringify({ taskId, message: 'Connected to real-time generation stream' })}\n\n`
    );

    registerSseClient(taskId, res);

    const keepAlive = setInterval(() => {
        try {
            res.write(': keepalive\n\n');
        } catch {
            clearInterval(keepAlive);
        }
    }, 15000);

    req.on('close', () => {
        clearInterval(keepAlive);
    });
});

/**
 * GET /v1/stats
 * Public-safe warehouse overview & sanitized engine stats.
 */
publicApiRouter.get('/stats', async (req, res, next) => {
    try {
        const stats = await getStats();
        res.json(stats);
    } catch (err) {
        next(err);
    }
});
