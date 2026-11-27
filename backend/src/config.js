import dotenv from 'dotenv';
dotenv.config();

const parseOrigins = (raw) => {
    if (!raw || raw.trim() === '*') return '*';
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
};

export const config = {
    env: process.env.NODE_ENV || 'development',
    isDev: (process.env.NODE_ENV || 'development') === 'development',
    isProd: process.env.NODE_ENV === 'production',
    port: parseInt(process.env.PORT || '3000', 10),
    internalPort: parseInt(process.env.INTERNAL_PORT || '3001', 10),
    internalToken: process.env.INTERNAL_API_TOKEN || '',

    // CORS & Security
    corsOrigins: parseOrigins(process.env.CORS_ORIGINS || '*'),
    sessionCookieName: process.env.SESSION_COOKIE_NAME || 'siw_session',
    sessionTtlDays: parseInt(process.env.SESSION_TTL_DAYS || '14', 10),
    cookieSecure: process.env.COOKIE_SECURE === 'true',

    // Optional Admin Bootstrap (only created if both env vars are provided)
    adminBootstrapEmail: process.env.ADMIN_EMAIL || '',
    adminBootstrapPassword: process.env.ADMIN_PASSWORD || '',
    adminBootstrapName: process.env.ADMIN_DISPLAY_NAME || 'Platform Administrator',

    // Upload limits
    maxUploadBytes: parseInt(process.env.MAX_UPLOAD_BYTES || String(5 * 1024 * 1024), 10),

    // Rate limiting
    rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    rateLimitMaxPublic: parseInt(process.env.RATE_LIMIT_MAX_PUBLIC || '180', 10),
    rateLimitMaxAuth: parseInt(process.env.RATE_LIMIT_MAX_AUTH || '25', 10),
    rateLimitMaxGenerate: parseInt(process.env.RATE_LIMIT_MAX_GENERATE || '20', 10),

    // Database
    databaseUrl: process.env.DATABASE_URL || 'postgresql://warehouse_user:change_me@localhost:5432/image_warehouse',

    // RabbitMQ
    rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://warehouse_user:change_me@localhost:5672/warehouse',
    queueTasks: process.env.RABBITMQ_QUEUE_TASKS || 'gen.tasks',
    queueDead: process.env.RABBITMQ_QUEUE_DEAD || 'gen.dead',

    // MinIO / S3
    minio: {
        endPoint: process.env.MINIO_ENDPOINT || 'localhost',
        port: parseInt(process.env.MINIO_PORT || '9000', 10),
        useSSL: process.env.MINIO_USE_SSL === 'true',
        accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
        secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
        bucketImages: process.env.MINIO_BUCKET_IMAGES || 'images',
        bucketThumbs: process.env.MINIO_BUCKET_THUMBS || 'thumbs',
        publicBaseUrl: process.env.MINIO_PUBLIC_URL || '/media',
    },

    // CLIP Embedding service
    clipServiceUrl: process.env.CLIP_SERVICE_URL || 'http://localhost:8001',
    clipSimilarityThreshold: parseFloat(process.env.CLIP_THRESHOLD || '0.27'),

    // Ntfy Notifications (optional)
    ntfyUrl: process.env.NTFY_URL || '',
    ntfyTopicLog: process.env.NTFY_TOPIC_LOG || 'warehouse-log',
    ntfyTopicAlert: process.env.NTFY_TOPIC_ALERT || 'warehouse-alert',

    // Default generation style & negative prompt
    style:
        process.env.STYLE ||
        'cute claymation style, sculpted from plasticine clay, single centered object, clean plain light grey studio background, studio lighting, smooth clay texture, detailed miniature model',
    negativePrompt:
        process.env.NEGATIVE_PROMPT ||
        'human, person, man, woman, child, boy, girl, character, doll, humanoid, mannequin, playing, holding, carrying, using, clothes, shirt, pants, shorts, shoes, hands, fingers, arms, legs, limbs, face, body, photorealistic, realistic photo, text, watermark, signature, logo, blurry, ugly, deformed, distorted, low quality, bad anatomy, extra limbs',
};
