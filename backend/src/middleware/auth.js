import { config } from '../config.js';
import { resolveSession } from '../services/authService.js';

export function parseCookies(cookieHeader) {
    const out = {};
    if (!cookieHeader || typeof cookieHeader !== 'string') return out;
    for (const pair of cookieHeader.split(';')) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (key) {
            try {
                out[key] = decodeURIComponent(val);
            } catch {
                out[key] = val;
            }
        }
    }
    return out;
}

export function extractSessionToken(req) {
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    const cookies = parseCookies(req.headers['cookie']);
    return cookies[config.sessionCookieName] || null;
}

export function setSessionCookie(res, rawToken, expiresAt) {
    const parts = [
        `${config.sessionCookieName}=${encodeURIComponent(rawToken)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Expires=${new Date(expiresAt).toUTCString()}`,
    ];
    if (config.cookieSecure || config.isProd) {
        if (config.cookieSecure) parts.push('Secure');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
    res.setHeader(
        'Set-Cookie',
        `${config.sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
    );
}

export async function attachUser(req, res, next) {
    if (req.path.startsWith('/internal/') || req.path.startsWith('/api/internal/')) {
        req.user = null;
        req.sessionId = null;
        return next();
    }
    try {
        const token = extractSessionToken(req);
        if (!token) {
            req.user = null;
            req.sessionId = null;
            return next();
        }
        const resolved = await resolveSession(token);
        if (resolved) {
            req.user = resolved.user;
            req.sessionId = resolved.sessionId;
            req.sessionToken = token;
        } else {
            req.user = null;
            req.sessionId = null;
        }
    } catch {
        req.user = null;
        req.sessionId = null;
    }
    return next();
}

export function requireAuth(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    }
    return next();
}

export function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Administrator privileges are required to access this resource.' });
    }
    return next();
}
