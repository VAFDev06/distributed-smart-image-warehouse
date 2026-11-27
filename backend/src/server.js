import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { publicApiRouter } from './routes/publicApi.js';
import { authApiRouter } from './routes/authApi.js';
import { libraryApiRouter } from './routes/libraryApi.js';
import { adminApiRouter } from './routes/adminApi.js';
import { internalApiRouter } from './routes/internalApi.js';
import { healthHandler, metricsHandler } from './routes/health.js';
import { initRabbitMQ } from './queue/rabbitmq.js';
import { initMinIO } from './storage/minio.js';
import { runMigrations } from './db/migrate.js';
import { ensureBootstrapAdmin } from './services/authService.js';
import { startWorkerWatchdog } from './services/workerService.js';
import { attachUser } from './middleware/auth.js';
import { securityHeaders, createRateLimiter, errorHandler, getClientIp } from './middleware/security.js';
import { logEvent } from './utils/logger.js';

export function createApp() {
    const app = express();
    app.set('trust proxy', 1);

    // Security headers
    app.use(securityHeaders);

    // CORS configuration
    app.use(
        cors({
            origin: config.corsOrigins === '*' ? true : config.corsOrigins,
            credentials: true,
        })
    );

    // Body parsers
    app.use(express.json({ limit: '2mb' }));
    app.use(express.urlencoded({ extended: true, limit: '2mb' }));

    // Structured JSON request logger (feeds Loki / Alloy & Admin logs)
    app.use((req, res, next) => {
        const start = Date.now();
        res.on('finish', () => {
            if (!req.path.startsWith('/healthz') && !req.path.startsWith('/metrics')) {
                logEvent(res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info', 'http', `${req.method} ${req.originalUrl}`, {
                    method: req.method,
                    path: req.originalUrl,
                    status: res.statusCode,
                    duration_ms: Date.now() - start,
                    ip: getClientIp(req),
                });
            }
        });
        next();
    });

    // Health & Prometheus metrics (fixed: separated handlers so /metrics returns Prometheus text)
    app.get('/healthz', healthHandler);
    app.get('/metrics', metricsHandler);

    // Attach optional authenticated user context for all public/app routes
    app.use(attachUser);

    // Rate limit public API routes
    const publicLimiter = createRateLimiter({
        windowMs: config.rateLimitWindowMs,
        max: config.rateLimitMaxPublic,
        keyPrefix: 'public',
    });

    // Mount Public, Auth, Library, and Admin APIs under both /v1 and /api/v1
    for (const prefix of ['/v1', '/api/v1']) {
        app.use(`${prefix}/auth`, authApiRouter);
        app.use(`${prefix}/library`, publicLimiter, libraryApiRouter);
        app.use(`${prefix}/admin`, publicLimiter, adminApiRouter);
        app.use(prefix, publicLimiter, publicApiRouter);
    }

    // Internal worker & planner API mounts (blocked at Nginx public gateway)
    app.use('/internal/v1', internalApiRouter);
    app.use('/api/internal/v1', internalApiRouter);

    // Root API info
    app.get('/', (req, res) => {
        res.json({
            name: 'Smart Image Warehouse API',
            version: '2.0.0',
            status: 'running',
            endpoints: [
                '/v1/images',
                '/v1/categories',
                '/v1/search',
                '/v1/generate',
                '/v1/tasks',
                '/v1/stats',
                '/v1/auth',
                '/v1/library',
                '/v1/admin',
                '/healthz',
                '/metrics',
            ],
        });
    });

    // 404 fallback
    app.use((req, res) => {
        res.status(404).json({ error: 'Endpoint not found.' });
    });

    // Centralized error handler
    app.use(errorHandler);

    return app;
}

export async function startServer() {
    logEvent('info', 'backend', 'Starting Smart Image Warehouse API server', {
        env: config.env,
        port: config.port,
    });

    try {
        await runMigrations();
        await ensureBootstrapAdmin();
    } catch (err) {
        logEvent('warn', 'db', 'Initial migration or bootstrap skipped (database may still be starting)', {
            error: err.message,
        });
    }

    initRabbitMQ().catch((err) => logEvent('warn', 'rabbitmq', 'Initial connect failed', { error: err.message }));
    initMinIO().catch((err) => logEvent('warn', 'minio', 'Initial connect failed', { error: err.message }));

    startWorkerWatchdog();

    const app = createApp();
    return app.listen(config.port, '0.0.0.0', () => {
        logEvent('info', 'backend', `Smart Image Warehouse API listening on port ${config.port}`);
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    startServer().catch((err) => {
        console.error('Fatal server startup error:', err);
        process.exit(1);
    });
}
