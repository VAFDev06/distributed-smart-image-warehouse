import express from 'express';
import {
    registerUser,
    loginUser,
    logoutSession,
    updateUserProfile,
    changeUserPassword,
    listUserSessions,
    revokeUserSession,
    revokeOtherUserSessions,
} from '../services/authService.js';
import {
    requireAuth,
    setSessionCookie,
    clearSessionCookie,
} from '../middleware/auth.js';
import { createRateLimiter, getClientIp } from '../middleware/security.js';
import { config } from '../config.js';
import { isValidUuid } from '../utils/validation.js';

export const authApiRouter = express.Router();

const authRateLimiter = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMaxAuth,
    keyPrefix: 'auth',
});

authApiRouter.post('/register', authRateLimiter, async (req, res, next) => {
    try {
        const { email, password, display_name } = req.body || {};
        const { user, session } = await registerUser(
            { email, password, displayName: display_name },
            { userAgent: req.headers['user-agent'], ipAddress: getClientIp(req) }
        );
        setSessionCookie(res, session.rawToken, session.expiresAt);
        res.status(201).json({ user });
    } catch (err) {
        next(err);
    }
});

authApiRouter.post('/login', authRateLimiter, async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const { user, session } = await loginUser(
            { email, password },
            { userAgent: req.headers['user-agent'], ipAddress: getClientIp(req) }
        );
        setSessionCookie(res, session.rawToken, session.expiresAt);
        res.json({ user });
    } catch (err) {
        next(err);
    }
});

authApiRouter.post('/logout', async (req, res, next) => {
    try {
        if (req.sessionId) {
            await logoutSession(req.sessionId);
        }
        clearSessionCookie(res);
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
});

authApiRouter.get('/me', (req, res) => {
    if (!req.user) {
        return res.json({ user: null });
    }
    return res.json({ user: req.user });
});

authApiRouter.patch('/profile', requireAuth, async (req, res, next) => {
    try {
        const user = await updateUserProfile(req.user.id, req.body || {});
        res.json({ user });
    } catch (err) {
        next(err);
    }
});

authApiRouter.post('/change-password', requireAuth, authRateLimiter, async (req, res, next) => {
    try {
        const { current_password, new_password } = req.body || {};
        await changeUserPassword(req.user.id, current_password, new_password, req.sessionId);
        res.json({ success: true, message: 'Password updated and other sessions revoked.' });
    } catch (err) {
        next(err);
    }
});

authApiRouter.get('/sessions', requireAuth, async (req, res, next) => {
    try {
        const sessions = await listUserSessions(req.user.id, req.sessionId);
        res.json({ sessions });
    } catch (err) {
        next(err);
    }
});

authApiRouter.post('/sessions/revoke-others', requireAuth, async (req, res, next) => {
    try {
        const revoked = await revokeOtherUserSessions(req.user.id, req.sessionId);
        res.json({ success: true, revoked_count: revoked });
    } catch (err) {
        next(err);
    }
});

authApiRouter.delete('/sessions/:id', requireAuth, async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid session identifier.' });
        }
        const ok = await revokeUserSession(req.user.id, req.params.id);
        if (!ok) return res.status(404).json({ error: 'Session not found.' });
        if (req.params.id === req.sessionId) {
            clearSessionCookie(res);
        }
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
});
