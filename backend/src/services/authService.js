import crypto from 'crypto';
import { query } from '../db/index.js';
import { config } from '../config.js';
import { isValidEmail, validatePassword } from '../utils/validation.js';
import { logEvent } from '../utils/logger.js';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
    return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
    if (!password || !storedHash || typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const [, salt, hashHex] = parts;
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
}

export function hashSessionToken(rawToken) {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function formatPublicUser(row) {
    if (!row) return null;
    return {
        id: row.id,
        email: row.email,
        display_name: row.display_name,
        role: row.role,
        theme: row.theme || 'system',
        created_at: row.created_at,
    };
}

export async function createSession(userId, { userAgent = '', ipAddress = '' } = {}) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);

    const res = await query(
        `
        INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, expires_at
        `,
        [userId, tokenHash, (userAgent || '').slice(0, 300), (ipAddress || '').slice(0, 64), expiresAt]
    );

    return {
        sessionId: res.rows[0].id,
        rawToken,
        expiresAt: res.rows[0].expires_at,
    };
}

export async function resolveSession(rawToken) {
    if (!rawToken) return null;
    const tokenHash = hashSessionToken(rawToken);

    const res = await query(
        `
        SELECT
            s.id AS session_id,
            s.expires_at,
            s.last_active_at,
            u.id, u.email, u.display_name, u.role, u.theme, u.created_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > NOW()
        LIMIT 1
        `,
        [tokenHash]
    );

    if (res.rows.length === 0) return null;
    const row = res.rows[0];

    // Touch last_active_at at most once every 5 minutes
    const lastActive = new Date(row.last_active_at).getTime();
    if (Date.now() - lastActive > 5 * 60 * 1000) {
        query('UPDATE sessions SET last_active_at = NOW() WHERE id = $1', [row.session_id]).catch(() => {});
    }

    return {
        sessionId: row.session_id,
        user: formatPublicUser(row),
    };
}

export async function registerUser({ email, password, displayName }, meta = {}) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (displayName || '').trim().slice(0, 100);

    if (!isValidEmail(cleanEmail)) {
        const err = new Error('Please enter a valid email address.');
        err.statusCode = 400;
        throw err;
    }

    const pwdError = validatePassword(password);
    if (pwdError) {
        const err = new Error(pwdError);
        err.statusCode = 400;
        throw err;
    }

    if (cleanName.length < 2) {
        const err = new Error('Display name must be at least 2 characters.');
        err.statusCode = 400;
        throw err;
    }

    const existing = await query('SELECT id FROM users WHERE LOWER(email) = $1', [cleanEmail]);
    if (existing.rows.length > 0) {
        const err = new Error('An account with this email address already exists.');
        err.statusCode = 409;
        throw err;
    }

    const passwordHash = hashPassword(password);
    const inserted = await query(
        `
        INSERT INTO users (email, display_name, password_hash, role)
        VALUES ($1, $2, $3, 'user')
        RETURNING id, email, display_name, role, theme, created_at
        `,
        [cleanEmail, cleanName, passwordHash]
    );

    const user = formatPublicUser(inserted.rows[0]);
    const session = await createSession(user.id, meta);

    logEvent('info', 'auth', 'User registered', { user_id: user.id });

    return { user, session };
}

export async function loginUser({ email, password }, meta = {}) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
        const err = new Error('Email and password are required.');
        err.statusCode = 400;
        throw err;
    }

    const res = await query(
        'SELECT id, email, display_name, password_hash, role, theme, created_at FROM users WHERE LOWER(email) = $1 LIMIT 1',
        [cleanEmail]
    );

    const row = res.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
        const err = new Error('Invalid email or password.');
        err.statusCode = 401;
        throw err;
    }

    const user = formatPublicUser(row);
    const session = await createSession(user.id, meta);

    logEvent('info', 'auth', 'User signed in', { user_id: user.id, role: user.role });

    return { user, session };
}

export async function logoutSession(sessionId) {
    if (!sessionId) return;
    await query('DELETE FROM sessions WHERE id = $1', [sessionId]);
}

export async function updateUserProfile(userId, { display_name, theme }) {
    const updates = [];
    const params = [];
    let idx = 1;

    if (display_name !== undefined) {
        const cleanName = String(display_name).trim().slice(0, 100);
        if (cleanName.length < 2) {
            const err = new Error('Display name must be at least 2 characters.');
            err.statusCode = 400;
            throw err;
        }
        updates.push(`display_name = $${idx++}`);
        params.push(cleanName);
    }

    if (theme !== undefined) {
        if (!['light', 'dark', 'system'].includes(theme)) {
            const err = new Error('Theme must be light, dark, or system.');
            err.statusCode = 400;
            throw err;
        }
        updates.push(`theme = $${idx++}`);
        params.push(theme);
    }

    if (updates.length === 0) {
        const cur = await query(
            'SELECT id, email, display_name, role, theme, created_at FROM users WHERE id = $1',
            [userId]
        );
        return formatPublicUser(cur.rows[0]);
    }

    updates.push('updated_at = NOW()');
    params.push(userId);

    const res = await query(
        `UPDATE users SET ${updates.join(', ')} WHERE id = $${idx} RETURNING id, email, display_name, role, theme, created_at`,
        params
    );

    return formatPublicUser(res.rows[0]);
}

export async function changeUserPassword(userId, currentPassword, newPassword, currentSessionId) {
    const res = await query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    if (res.rows.length === 0) {
        const err = new Error('Account not found.');
        err.statusCode = 404;
        throw err;
    }

    if (!verifyPassword(currentPassword, res.rows[0].password_hash)) {
        const err = new Error('Current password is incorrect.');
        err.statusCode = 400;
        throw err;
    }

    const pwdError = validatePassword(newPassword);
    if (pwdError) {
        const err = new Error(pwdError);
        err.statusCode = 400;
        throw err;
    }

    const newHash = hashPassword(newPassword);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, userId]);

    // Revoke all other sessions on password change
    if (currentSessionId) {
        await query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [userId, currentSessionId]);
    }

    logEvent('info', 'auth', 'Password updated', { user_id: userId });
}

export async function listUserSessions(userId, currentSessionId) {
    const res = await query(
        `
        SELECT id, user_agent, ip_address, created_at, last_active_at, expires_at
        FROM sessions
        WHERE user_id = $1 AND expires_at > NOW()
        ORDER BY last_active_at DESC
        `,
        [userId]
    );
    return res.rows.map((s) => ({
        ...s,
        is_current: s.id === currentSessionId,
    }));
}

export async function revokeUserSession(userId, targetSessionId) {
    const res = await query(
        'DELETE FROM sessions WHERE id = $1 AND user_id = $2 RETURNING id',
        [targetSessionId, userId]
    );
    return res.rowCount > 0;
}

export async function revokeOtherUserSessions(userId, currentSessionId) {
    const res = await query(
        'DELETE FROM sessions WHERE user_id = $1 AND id <> $2',
        [userId, currentSessionId]
    );
    return res.rowCount;
}

export async function ensureBootstrapAdmin() {
    const email = config.adminBootstrapEmail.trim().toLowerCase();
    const password = config.adminBootstrapPassword;
    if (!email || !password) return;

    try {
        const existing = await query('SELECT id, role FROM users WHERE LOWER(email) = $1', [email]);
        if (existing.rows.length > 0) {
            if (existing.rows[0].role !== 'admin') {
                await query("UPDATE users SET role = 'admin', updated_at = NOW() WHERE id = $1", [existing.rows[0].id]);
            }
            return;
        }
        const passwordHash = hashPassword(password);
        await query(
            `
            INSERT INTO users (email, display_name, password_hash, role)
            VALUES ($1, $2, $3, 'admin')
            ON CONFLICT (email) DO NOTHING
            `,
            [email, config.adminBootstrapName, passwordHash]
        );
        logEvent('info', 'auth', 'Bootstrap administrator account verified', { email });
    } catch (err) {
        logEvent('warn', 'auth', 'Admin bootstrap skipped', { error: err.message });
    }
}
