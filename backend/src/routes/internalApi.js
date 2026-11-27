import crypto from 'crypto';
import express from 'express';
import {
    handleHeartbeat,
    claimJob,
    getUploadUrls,
    completeJob,
    failJob,
} from '../services/workerService.js';
import { publishTask } from '../queue/rabbitmq.js';
import { query } from '../db/index.js';
import { config } from '../config.js';
import { enrichPrompt } from '../services/promptEnricher.js';
import { sanitizePromptInput } from '../utils/validation.js';

export const internalApiRouter = express.Router();

function safeCompareToken(provided, expected) {
    if (!provided || !expected) return false;
    const a = Buffer.from(String(provided), 'utf8');
    const b = Buffer.from(String(expected), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

// Strict internal token authentication
internalApiRouter.use((req, res, next) => {
    if (!config.internalToken) {
        if (config.isDev) return next();
        return res.status(503).json({ error: 'Internal API token is not configured on server.' });
    }

    const authHeader = req.headers['authorization'];
    const token =
        typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
            ? authHeader.slice(7).trim()
            : req.headers['x-internal-token'];

    if (safeCompareToken(token, config.internalToken)) {
        return next();
    }

    return res.status(401).json({ error: 'Unauthorized: Invalid internal API token.' });
});

internalApiRouter.post('/workers/heartbeat', async (req, res) => {
    try {
        const worker = await handleHeartbeat(req.body || {});
        res.json({ success: true, worker });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

internalApiRouter.post('/jobs/:id/claim', async (req, res) => {
    try {
        const { ai_code } = req.body || {};
        if (!ai_code) return res.status(400).json({ error: 'Missing ai_code' });
        const job = await claimJob(req.params.id, ai_code);
        res.json({ success: true, job });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

internalApiRouter.post('/jobs/:id/upload-url', async (req, res) => {
    try {
        const ext = req.body?.ext || 'jpg';
        const urls = await getUploadUrls(req.params.id, ext);
        res.json(urls);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

internalApiRouter.post('/jobs/:id/complete', async (req, res) => {
    try {
        const result = await completeJob(req.params.id, req.body || {});
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

internalApiRouter.post('/jobs/:id/fail', async (req, res) => {
    try {
        await failJob(req.params.id, req.body?.error);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

internalApiRouter.post('/planner/enqueue', async (req, res) => {
    try {
        const subject = sanitizePromptInput(req.body?.subject || '', 150).toLowerCase();
        if (!subject) return res.status(400).json({ error: 'Missing subject' });

        const enriched = enrichPrompt(subject);
        const fullPrompt = req.body?.prompt || enriched.prompt;
        const negativePrompt = req.body?.negative_prompt || enriched.negativePrompt;

        const jobIds = [];
        for (let i = 0; i < 4; i++) {
            const jobRes = await query(
                `
                INSERT INTO jobs (subject, prompt, negative_prompt, priority, status)
                VALUES ($1, $2, $3, 1, 'QUEUED')
                RETURNING id
                `,
                [subject, fullPrompt, negativePrompt]
            );

            const jobId = jobRes.rows[0].id;
            jobIds.push(jobId);

            await publishTask({
                schema_version: 1,
                job_id: jobId,
                subject,
                prompt: fullPrompt,
                negative_prompt: negativePrompt,
                priority: 1,
                size: 256,
                attempt: 1,
            });
        }

        res.json({ success: true, count: jobIds.length, job_id: jobIds[0], job_ids: jobIds });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
