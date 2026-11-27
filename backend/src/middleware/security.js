import { config } from '../config.js';
import { logEvent } from '../utils/logger.js';

export function securityHeaders(req, res, next) {
    res.removeHeader('X-Powered-By');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
}

export function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
        return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || '127.0.0.1';
}

export function createRateLimiter({ windowMs = 60000, max = 120, keyPrefix = 'global' } = {}) {
    const buckets = new Map();

    // Periodic stale bucket cleanup (unref so it does not keep tests alive)
    const cleanup = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of buckets.entries()) {
            if (entry.resetAt <= now) buckets.delete(key);
        }
    }, Math.max(windowMs, 30000));
    if (cleanup.unref) cleanup.unref();

    return (req, res, next) => {
        const ip = getClientIp(req);
        const key = `${keyPrefix}:${ip}`;
        const now = Date.now();

        let entry = buckets.get(key);
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            buckets.set(key, entry);
        }

        entry.count += 1;

        res.setHeader('X-RateLimit-Limit', String(max));
        res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

        if (entry.count > max) {
            const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
            res.setHeader('Retry-After', String(retryAfter));
            return res.status(429).json({
                error: 'Too many requests. Please slow down and try again shortly.',
                retry_after_seconds: retryAfter,
            });
        }

        return next();
    };
}

export function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);

    if (err?.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
            error: `Uploaded file exceeds the maximum limit of ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB.`,
        });
    }

    const status = err?.statusCode || err?.status || 500;
    logEvent(status >= 500 ? 'error' : 'warn', 'http', err?.message || 'Unhandled request error', {
        method: req.method,
        path: req.originalUrl,
        status,
    });

    const payload = {
        error: status >= 500 && config.isProd ? 'Internal server error' : err?.message || 'Request failed',
    };

    return res.status(status).json(payload);
}
