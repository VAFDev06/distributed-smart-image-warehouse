import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, hashSessionToken } from '../backend/src/services/authService.js';
import { parseCookies } from '../backend/src/middleware/auth.js';
import { createRateLimiter, securityHeaders } from '../backend/src/middleware/security.js';
import { logEvent, getRecentLogs } from '../backend/src/utils/logger.js';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
    const hash = hashPassword('MySecurePass99!');
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(verifyPassword('MySecurePass99!', hash), true);
    assert.equal(verifyPassword('WrongPass99!', hash), false);
    assert.equal(verifyPassword('', hash), false);
});

test('hashSessionToken produces deterministic SHA-256 hex digest', () => {
    const a = hashSessionToken('sample-token-abc');
    const b = hashSessionToken('sample-token-abc');
    assert.equal(a, b);
    assert.equal(a.length, 64);
});

test('parseCookies parses standard HTTP Cookie headers', () => {
    const parsed = parseCookies('siw_session=abc123; theme=dark; encoded=hello%20world');
    assert.equal(parsed.siw_session, 'abc123');
    assert.equal(parsed.theme, 'dark');
    assert.equal(parsed.encoded, 'hello world');
});

test('createRateLimiter enforces max requests and emits rate-limit headers', () => {
    const limiter = createRateLimiter({ windowMs: 10000, max: 2, keyPrefix: 'unit' });
    const makeRes = () => {
        const headers = {};
        let statusCode = 200;
        let body = null;
        return {
            headers,
            get statusCode() {
                return statusCode;
            },
            get body() {
                return body;
            },
            setHeader: (k, v) => {
                headers[k] = v;
            },
            status: (code) => {
                statusCode = code;
                return {
                    json: (b) => {
                        body = b;
                    },
                };
            },
        };
    };

    const req = { headers: {}, socket: { remoteAddress: '10.0.0.42' } };
    let nextCalls = 0;

    limiter(req, makeRes(), () => nextCalls++);
    limiter(req, makeRes(), () => nextCalls++);
    const blockedRes = makeRes();
    limiter(req, blockedRes, () => nextCalls++);

    assert.equal(nextCalls, 2);
    assert.equal(blockedRes.statusCode, 429);
    assert.ok(blockedRes.headers['Retry-After']);
});

test('securityHeaders sets defensive headers and strips X-Powered-By', () => {
    const headers = {};
    let removed = null;
    const res = {
        removeHeader: (h) => {
            removed = h;
        },
        setHeader: (k, v) => {
            headers[k] = v;
        },
    };
    let nextCalled = false;
    securityHeaders({ headers: {}, secure: false }, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(removed, 'X-Powered-By');
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
    assert.equal(headers['X-Frame-Options'], 'DENY');
});

test('logEvent redacts sensitive keys before storing in operational ring buffer', () => {
    const entry = logEvent('info', 'test', 'auth attempt', {
        password: 'super-secret-password',
        token: 'abc-token',
        safeField: 'visible',
    });
    assert.equal(entry.password, '[REDACTED]');
    assert.equal(entry.token, '[REDACTED]');
    assert.equal(entry.safeField, 'visible');

    const recent = getRecentLogs({ limit: 5 });
    assert.ok(recent.some((e) => e.id === entry.id));
});
