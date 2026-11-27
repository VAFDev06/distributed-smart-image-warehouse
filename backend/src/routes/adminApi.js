import express from 'express';
import { query } from '../db/index.js';
import { requireAdmin } from '../middleware/auth.js';
import { checkAllServicesHealth } from './health.js';
import { getAdminWorkerTelemetry } from '../services/imageService.js';
import { listTasks } from '../services/taskService.js';
import { getRecentLogs } from '../utils/logger.js';
import { parsePagination } from '../utils/validation.js';

export const adminApiRouter = express.Router();

adminApiRouter.use(requireAdmin);

adminApiRouter.get('/overview', async (req, res, next) => {
    try {
        const [services, workers, imgStats, taskStats, userStats] = await Promise.all([
            checkAllServicesHealth(),
            getAdminWorkerTelemetry(),
            query(`
                SELECT
                    COUNT(*)::INT AS total_images,
                    COUNT(*) FILTER (WHERE is_public = TRUE)::INT AS public_images,
                    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours')::INT AS last_24h_images,
                    COALESCE(SUM(file_size_bytes), 0)::BIGINT AS tracked_bytes,
                    COALESCE(AVG(gen_ms) FILTER (WHERE gen_ms > 0), 0)::INT AS avg_gen_ms
                FROM images
            `),
            query(`
                SELECT
                    COUNT(*)::INT AS total_tasks,
                    COUNT(*) FILTER (WHERE status IN ('QUEUED', 'PROCESSING'))::INT AS active_tasks,
                    COUNT(*) FILTER (WHERE status = 'COMPLETED')::INT AS completed_tasks,
                    COUNT(*) FILTER (WHERE status = 'FAILED')::INT AS failed_tasks
                FROM tasks
            `),
            query(`
                SELECT
                    COUNT(*)::INT AS total_users,
                    COUNT(*) FILTER (WHERE role = 'admin')::INT AS admin_users
                FROM users
            `),
        ]);

        const onlineWorkers = workers.filter(
            (w) => w.ai_code !== 'upload' && (w.worker_status === 'ONLINE' || w.worker_status === 'BUSY')
        ).length;

        res.json({
            uptime_seconds: Math.round(process.uptime()),
            node_env: process.env.NODE_ENV || 'development',
            services,
            summary: {
                ...imgStats.rows[0],
                ...taskStats.rows[0],
                ...userStats.rows[0],
                online_workers: onlineWorkers,
                total_workers: workers.filter((w) => w.ai_code !== 'upload').length,
            },
            workers,
            timestamp: new Date().toISOString(),
        });
    } catch (err) {
        next(err);
    }
});

adminApiRouter.get('/workers', async (req, res, next) => {
    try {
        const workers = await getAdminWorkerTelemetry();
        res.json({ workers });
    } catch (err) {
        next(err);
    }
});

adminApiRouter.get('/tasks', async (req, res, next) => {
    try {
        const { page, pageSize } = parsePagination(req.query, 25, 100);
        const data = await listTasks({
            status: req.query.status || 'all',
            kind: req.query.kind || 'all',
            page,
            pageSize,
        });
        res.json(data);
    } catch (err) {
        next(err);
    }
});

adminApiRouter.get('/logs', (req, res) => {
    const limit = parseInt(req.query.limit || '100', 10) || 100;
    const level = req.query.level || 'all';
    const logs = getRecentLogs({ limit, level });
    res.json({ logs, total: logs.length });
});
