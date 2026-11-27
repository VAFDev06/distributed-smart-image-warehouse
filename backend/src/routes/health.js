import { query } from '../db/index.js';
import { getQueueMetrics } from '../queue/rabbitmq.js';
import { minioClient } from '../storage/minio.js';
import { config } from '../config.js';

export async function checkAllServicesHealth() {
    const checks = {
        database: { status: 'healthy' },
        queue: { status: 'healthy', messageCount: 0, consumerCount: 0 },
        storage: { status: 'healthy' },
        embedding: { status: 'healthy', clip_loaded: false },
    };

    try {
        await query('SELECT 1');
    } catch (err) {
        checks.database = { status: 'degraded', error: err.message };
    }

    try {
        const qMetrics = await getQueueMetrics();
        checks.queue = {
            status: qMetrics.error ? 'degraded' : 'healthy',
            messageCount: qMetrics.messageCount || 0,
            consumerCount: qMetrics.consumerCount || 0,
        };
    } catch (err) {
        checks.queue = { status: 'degraded', messageCount: 0, consumerCount: 0, error: err.message };
    }

    try {
        const exists = await minioClient.bucketExists(config.minio.bucketImages);
        checks.storage = { status: exists ? 'healthy' : 'degraded', bucket: config.minio.bucketImages };
    } catch (err) {
        checks.storage = { status: 'degraded', error: err.message };
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(`${config.clipServiceUrl}/healthz`, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (res.ok) {
            const data = await res.json();
            checks.embedding = { status: 'healthy', clip_loaded: Boolean(data.clip_loaded) };
        } else {
            checks.embedding = { status: 'degraded', clip_loaded: false };
        }
    } catch {
        checks.embedding = { status: 'fallback', clip_loaded: false };
    }

    return checks;
}

export async function healthHandler(req, res) {
    let dbStatus = 'healthy';
    try {
        await query('SELECT 1');
    } catch {
        dbStatus = 'degraded';
    }

    const qMetrics = await getQueueMetrics();

    res.json({
        status: dbStatus === 'healthy' ? 'healthy' : 'degraded',
        service: 'smart-image-warehouse-api',
        uptime: Math.round(process.uptime()),
        database: dbStatus,
        queue: {
            messageCount: qMetrics.messageCount || 0,
            consumerCount: qMetrics.consumerCount || 0,
        },
        timestamp: new Date().toISOString(),
    });
}

export async function metricsHandler(req, res) {
    try {
        const statsRes = await query(`
            SELECT ai_code, COUNT(*)::INT AS total_images
            FROM images
            GROUP BY ai_code
        `);
        const workersRes = await query(`
            SELECT ai_code, status FROM workers WHERE ai_code <> 'upload'
        `);
        const qMetrics = await getQueueMetrics();

        // Emit both new platform metrics and backward-compatible metric names for existing Prometheus/Grafana dashboards
        let output = '';
        output += '# HELP siw_images_total Total images stored in Smart Image Warehouse by engine code\n';
        output += '# TYPE siw_images_total gauge\n';
        for (const r of statsRes.rows) {
            output += `siw_images_total{ai_code="${r.ai_code}"} ${r.total_images}\n`;
        }

        output += '\n# HELP bt03_images_total Backward-compatible image count by AI code\n';
        output += '# TYPE bt03_images_total gauge\n';
        for (const r of statsRes.rows) {
            output += `bt03_images_total{ai_code="${r.ai_code}"} ${r.total_images}\n`;
        }

        output += '\n# HELP bt03_worker_online Worker online status (1=online/busy, 0=offline)\n';
        output += '# TYPE bt03_worker_online gauge\n';
        for (const w of workersRes.rows) {
            const val = w.status === 'ONLINE' || w.status === 'BUSY' ? 1 : 0;
            output += `bt03_worker_online{ai_code="${w.ai_code}"} ${val}\n`;
        }

        output += '\n# HELP siw_queue_messages Pending tasks in RabbitMQ generation queue\n';
        output += '# TYPE siw_queue_messages gauge\n';
        output += `siw_queue_messages ${qMetrics.messageCount || 0}\n`;
        output += `bt03_queue_messages ${qMetrics.messageCount || 0}\n`;

        output += '\n# HELP siw_queue_consumers Active worker consumers connected to RabbitMQ\n';
        output += '# TYPE siw_queue_consumers gauge\n';
        output += `siw_queue_consumers ${qMetrics.consumerCount || 0}\n`;
        output += `bt03_queue_consumers ${qMetrics.consumerCount || 0}\n`;

        res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
        res.send(output);
    } catch {
        res.status(500).setHeader('Content-Type', 'text/plain').send('# Error collecting metrics\n');
    }
}
