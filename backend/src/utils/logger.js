const MAX_BUFFER = 300;
const logBuffer = [];

const SENSITIVE_KEYS = new Set([
    'password',
    'password_hash',
    'token',
    'token_hash',
    'authorization',
    'cookie',
    'secret',
    'secretKey',
    'internalToken',
]);

function sanitizeMeta(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 3) return obj;
    if (Array.isArray(obj)) return obj.slice(0, 20).map((item) => sanitizeMeta(item, depth + 1));
    const clean = {};
    for (const [key, val] of Object.entries(obj)) {
        if (SENSITIVE_KEYS.has(key.toLowerCase()) || key.toLowerCase().includes('secret') || key.toLowerCase().includes('password')) {
            clean[key] = '[REDACTED]';
        } else if (val && typeof val === 'object') {
            clean[key] = sanitizeMeta(val, depth + 1);
        } else {
            clean[key] = val;
        }
    }
    return clean;
}

export function logEvent(level, moduleName, message, meta = {}) {
    const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ts: new Date().toISOString(),
        level: level || 'info',
        module: moduleName || 'backend',
        message,
        ...sanitizeMeta(meta),
    };

    logBuffer.push(entry);
    if (logBuffer.length > MAX_BUFFER) {
        logBuffer.shift();
    }

    const line = JSON.stringify(entry);
    if (level === 'error') {
        console.error(line);
    } else if (level === 'warn') {
        console.warn(line);
    } else {
        console.log(line);
    }

    return entry;
}

export function getRecentLogs({ limit = 100, level = null } = {}) {
    const capped = Math.max(1, Math.min(MAX_BUFFER, parseInt(limit, 10) || 100));
    const filtered = level && level !== 'all'
        ? logBuffer.filter((e) => e.level === level)
        : logBuffer;
    return filtered.slice(-capped).reverse();
}
