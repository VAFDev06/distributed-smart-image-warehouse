// Pre-seed initial warehouse catalog for Smart Image Warehouse local development & demos
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../backend/src/db/index.js';
import { uploadBuffer, initMinIO } from '../backend/src/storage/minio.js';
import { getTextEmbedding } from '../backend/src/services/embeddingClient.js';
import { runMigrations } from '../backend/src/db/migrate.js';
import { classifySubject } from '../backend/src/services/promptEnricher.js';

const CATALOG_TOPICS = [
  'black dog', 'white cat', 'cute panda', 'brown bear', 'golden eagle',
  'blue dolphin', 'tiger', 'red fox', 'gray wolf', 'baby elephant',
  'green turtle', 'pink flamingo', 'owl', 'rabbit', 'lion', 'zebra',
  'giraffe', 'koala', 'kangaroo', 'shark', 'butterfly', 'penguin',
  'red rose', 'yellow sunflower', 'cactus', 'red mushroom', 'oak tree',
  'green bamboo', 'white lotus', 'tulip', 'maple leaf', 'cherry blossom',
  'red hat', 'wooden chair', 'golden key', 'vintage clock', 'retro camera',
  'blue umbrella', 'coffee cup', 'reading book', 'lamp', 'steel hammer',
  'blue bus', 'red bicycle', 'yellow airplane', 'white sailboat', 'green train',
  'orange motorcycle', 'helicopter', 'red sports car', 'submarine', 'scooter',
  'cheese pizza', 'fresh apple', 'sliced bread', 'chocolate donut', 'sushi roll',
  'strawberry cupcake', 'cheese burger', 'croissant', 'banana', 'ice cream',
  'planet saturn', 'space rocket', 'glowing comet', 'atom model', 'telescope',
  'crystal stone', 'volcano', 'bright galaxy', 'solar system', 'magnet',
  'ancient pyramid', 'sea lighthouse', 'stone castle', 'wooden windmill', 'golden pagoda',
  'classic guitar', 'wooden violin', 'grand piano', 'drum set', 'soccer ball', 'tennis racket',
];

const WORKERS = [
  { ai_code: '1.1', member_id: 1, member_name: 'Worker Cluster A', model_id: 'SD 1.5 + LCM-LoRA + Claymation LoRA', ext: 'jpg' },
  { ai_code: '1.2', member_id: 1, member_name: 'Worker Cluster A', model_id: 'SD-Turbo (Fast Stylized)', ext: 'png' },
  { ai_code: '3.1', member_id: 3, member_name: 'Worker Cluster B', model_id: 'SD 1.5 Toon + LCM + Claymation LoRA', ext: 'jpg' },
  { ai_code: '3.2', member_id: 3, member_name: 'Worker Cluster B', model_id: 'SDXS-512 (1-step Fast)', ext: 'png' },
];

function generatePlaceholderSvg(subject, colorHex, aiCode) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <radialGradient id="g_${aiCode.replace('.', '_')}" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.85"/>
        <stop offset="35%" stop-color="${colorHex}" stop-opacity="1"/>
        <stop offset="100%" stop-color="#18181b" stop-opacity="0.9"/>
      </radialGradient>
    </defs>
    <rect width="256" height="256" fill="#f8fafc"/>
    <ellipse cx="128" cy="184" rx="72" ry="16" fill="#cbd5e1" opacity="0.6"/>
    <circle cx="128" cy="120" r="60" fill="url(#g_${aiCode.replace('.', '_')})"/>
    <rect y="226" width="256" height="30" fill="#e2e8f0"/>
    <text x="128" y="246" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#334155" text-anchor="middle">
      ${subject.toUpperCase()}
    </text>
  </svg>`;
}

export async function seedImages() {
  console.log('[Seed] Initializing Smart Image Warehouse sample catalog...');
  await runMigrations();
  await initMinIO();

  const colors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#d97706', '#06b6d4', '#ec4899'];
  let count = 0;

  for (let i = 0; i < CATALOG_TOPICS.length; i++) {
    const subject = CATALOG_TOPICS[i];
    const worker = WORKERS[i % WORKERS.length];
    const color = colors[i % colors.length];
    const category = classifySubject(subject);

    const name_en = `${subject} ${worker.ai_code}.${worker.ext}`;
    const fileId = uuidv4();
    const minio_key = `${fileId}.${worker.ext}`;
    const thumb_key = `${fileId}.${worker.ext}`;

    const svgContent = generatePlaceholderSvg(subject, color, worker.ai_code);
    const buffer = Buffer.from(svgContent, 'utf-8');
    const contentType = 'image/svg+xml';

    try {
      await uploadBuffer('images', minio_key, buffer, contentType);
      await uploadBuffer('thumbs', thumb_key, buffer, contentType);
    } catch {
      // Allow DB seeding even when MinIO is offline
    }

    const embedding = await getTextEmbedding(`${subject}, cute claymation style, studio lighting`);
    const vectorStr = `[${embedding.join(',')}]`;
    const genMs = 1200 + Math.floor(Math.random() * 2500);
    const seedNum = Math.floor(Math.random() * 900000) + 100000;

    await pool.query(
      `
      INSERT INTO images (
        subject, name_en, ai_code, model_id, ext,
        minio_key, thumb_key, width, height, prompt, style,
        category, description, seed, gen_ms, source, is_public, embedding
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, 256, 256, $8, $9,
        $10, $11, $12, $13, 'background', TRUE, $14::vector
      )
      ON CONFLICT (subject, ai_code) DO NOTHING
      `,
      [
        subject,
        name_en,
        worker.ai_code,
        worker.model_id,
        worker.ext,
        minio_key,
        thumb_key,
        `${subject}, cute claymation style`,
        'cute claymation style',
        category,
        `Seeded ${subject} visual asset`,
        seedNum,
        genMs,
        vectorStr,
      ]
    );

    count++;
    if (count % 20 === 0) {
      console.log(`[Seed] Seeded ${count}/${CATALOG_TOPICS.length} assets...`);
    }
  }

  for (const w of WORKERS) {
    await pool.query(
      `
      UPDATE workers
      SET images_total = (SELECT COUNT(*)::INT FROM images WHERE ai_code = $1),
          status = 'ONLINE',
          last_heartbeat = NOW()
      WHERE ai_code = $1
      `,
      [w.ai_code]
    );
  }

  console.log(`[Seed] Completed seeding ${count} sample assets.`);
}

if (process.argv[1]?.endsWith('seed_images.js')) {
  seedImages()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}
