import test from 'node:test';
import assert from 'node:assert/strict';

process.env.INTERNAL_API_TOKEN = 'test-internal-secret-token';
process.env.NODE_ENV = 'test';

const { createApp } = await import('../backend/src/server.js');
const { pool } = await import('../backend/src/db/index.js');

let server;
let baseUrl;

test.before(async () => {
    const app = createApp();
    await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await pool.end().catch(() => {});
});

test('GET / returns Smart Image Warehouse API info with security headers', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('x-powered-by'), null);

    const data = await res.json();
    assert.equal(data.name, 'Smart Image Warehouse API');
    assert.equal(data.status, 'running');
    assert.equal(/bt-?03/i.test(JSON.stringify(data)), false);
});

test('GET /v1/auth/me returns null user when unauthenticated', async () => {
    const res = await fetch(`${baseUrl}/v1/auth/me`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.user, null);
});

test('Protected library and admin endpoints enforce authentication (401)', async () => {
    const libRes = await fetch(`${baseUrl}/v1/library/images`);
    assert.equal(libRes.status, 401);

    const adminRes = await fetch(`${baseUrl}/v1/admin/overview`);
    assert.equal(adminRes.status, 401);

    const logsRes = await fetch(`${baseUrl}/v1/admin/logs`);
    assert.equal(logsRes.status, 401);
});

test('Internal worker endpoints reject missing or invalid bearer tokens (401)', async () => {
    const resNoToken = await fetch(`${baseUrl}/internal/v1/workers/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_code: '1.1' }),
    });
    assert.equal(resNoToken.status, 401);

    const resWrongToken = await fetch(`${baseUrl}/internal/v1/workers/heartbeat`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer wrong-token',
        },
        body: JSON.stringify({ ai_code: '1.1' }),
    });
    assert.equal(resWrongToken.status, 401);
});

test('Invalid UUID parameters return clean 400 errors instead of 500', async () => {
    const imgRes = await fetch(`${baseUrl}/v1/images/not-a-valid-uuid`);
    assert.equal(imgRes.status, 400);

    const taskRes = await fetch(`${baseUrl}/v1/tasks/invalid-task-id`);
    assert.equal(taskRes.status, 400);

    const sseRes = await fetch(`${baseUrl}/v1/tasks/invalid-task-id/events`);
    assert.equal(sseRes.status, 400);
});

test('POST /v1/generate validates prompt length and seed bounds', async () => {
    const emptyRes = await fetch(`${baseUrl}/v1/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'a' }),
    });
    assert.equal(emptyRes.status, 400);

    const badSeedRes = await fetch(`${baseUrl}/v1/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'cute panda', seed: -99 }),
    });
    assert.equal(badSeedRes.status, 400);
});

test('GET /unknown-route returns clean JSON 404', async () => {
    const res = await fetch(`${baseUrl}/v1/does-not-exist`);
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.ok(data.error);
});

test('GET /metrics routes to Prometheus text handler rather than /healthz JSON handler', async () => {
    const res = await fetch(`${baseUrl}/metrics`);
    const contentType = res.headers.get('content-type') || '';
    // Whether DB is connected (200 text/plain) or unavailable (500 text/plain), it must NOT return /healthz JSON
    assert.match(contentType, /text\/plain/i);
});
