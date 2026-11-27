// Standalone Worker Simulator for Smart Image Warehouse local development
import amqp from 'amqplib';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://warehouse_user:change_me@localhost:5672/warehouse';
const TOKEN = process.env.INTERNAL_TOKEN || process.env.INTERNAL_API_TOKEN || '';

const WORKERS = [
  { ai_code: '1.1', member_id: 1, member_name: 'Worker Cluster A', vm: 'local-sim', model_id: 'SD 1.5 + LCM-LoRA + Claymation LoRA', ext: 'jpg' },
  { ai_code: '1.2', member_id: 1, member_name: 'Worker Cluster A', vm: 'local-sim', model_id: 'SD-Turbo (Fast Stylized)', ext: 'png' },
  { ai_code: '3.1', member_id: 3, member_name: 'Worker Cluster B', vm: 'local-sim', model_id: 'SD 1.5 Toon + LCM + Claymation LoRA', ext: 'jpg' },
  { ai_code: '3.2', member_id: 3, member_name: 'Worker Cluster B', vm: 'local-sim', model_id: 'SDXS-512 (1-step Fast)', ext: 'png' },
];

function generateSampleSvg(subject, colorHex) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <rect width="256" height="256" fill="#f8fafc"/>
    <circle cx="128" cy="120" r="60" fill="${colorHex}"/>
    <rect y="226" width="256" height="30" fill="#e2e8f0"/>
    <text x="128" y="246" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#334155" text-anchor="middle">
      ${subject.toUpperCase()}
    </text>
  </svg>`;
}

async function sendHeartbeats() {
  for (const w of WORKERS) {
    try {
      await fetch(`${BACKEND_URL}/internal/v1/workers/heartbeat`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...w,
          status: 'ONLINE',
          mem_mb: 512,
          vram_free_mb: 0,
          version: 'v2.0-sim',
        }),
      });
    } catch {
      // Backend unreachable
    }
  }
}

async function startSimulator() {
  console.log('[Simulator] Starting simulated AI workers for Smart Image Warehouse...');
  await sendHeartbeats();
  setInterval(sendHeartbeats, 15000);

  let conn;
  try {
    conn = await amqp.connect(RABBITMQ_URL);
  } catch (err) {
    console.error('[Simulator] Cannot connect to RabbitMQ:', err.message);
    return;
  }

  const ch = await conn.createChannel();
  await ch.assertQueue('gen.tasks', { durable: true, maxPriority: 10 });
  ch.prefetch(1);
  console.log('[Simulator] 4 simulated AI workers listening on gen.tasks...');

  ch.consume('gen.tasks', async (msg) => {
    if (!msg) return;
    const start = Date.now();
    try {
      const data = JSON.parse(msg.content.toString());
      const jobId = data.job_id;
      const subject = data.subject || 'studio asset';
      const worker = WORKERS[Math.floor(Math.random() * WORKERS.length)];

      await fetch(`${BACKEND_URL}/internal/v1/jobs/${jobId}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_code: worker.ai_code }),
      });

      const urlRes = await fetch(`${BACKEND_URL}/internal/v1/jobs/${jobId}/upload-url`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ext: worker.ext }),
      });
      const urls = await urlRes.json();

      const colors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#d97706'];
      const svg = generateSampleSvg(subject, colors[Math.floor(Math.random() * colors.length)]);

      await fetch(urls.upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/svg+xml' }, body: svg }).catch(() => {});
      await fetch(urls.thumb_upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/svg+xml' }, body: svg }).catch(() => {});

      await new Promise((r) => setTimeout(r, 1200));
      const genMs = Date.now() - start;

      await fetch(`${BACKEND_URL}/internal/v1/jobs/${jobId}/complete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ai_code: worker.ai_code,
          model_id: worker.model_id,
          seed: Math.floor(Math.random() * 1000000),
          gen_ms: genMs,
          width: 256,
          height: 256,
          ext: worker.ext,
          object_key: urls.object_key,
          thumb_key: urls.thumb_key,
        }),
      });

      console.log(`[Simulator] Engine ${worker.ai_code} completed job ${jobId} in ${genMs}ms`);
      ch.ack(msg);
    } catch (err) {
      console.error('[Simulator] Job error:', err.message);
      ch.nack(msg, false, false);
    }
  });
}

startSimulator();
