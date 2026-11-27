-- Smart Image Warehouse — Core PostgreSQL 16 + pgvector + pg_trgm Schema
-- Fully idempotent and backward-compatible with existing deployments.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 0. Migration tracking table
CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    applied_at TIMESTAMPTZ DEFAULT NOW()
);

-- 1. Table: users (Authentication & Authorization)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(100) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    theme VARCHAR(20) NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(LOWER(email));

-- 2. Table: sessions (Server-side session tokens for secure auth & revocation)
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    user_agent TEXT,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_active_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- 3. Table: workers (Distributed AI worker fleet)
CREATE TABLE IF NOT EXISTS workers (
    ai_code VARCHAR(20) PRIMARY KEY,
    member_id INT NOT NULL DEFAULT 1,
    member_name VARCHAR(100) NOT NULL DEFAULT 'Compute Node',
    vm VARCHAR(50) NOT NULL,
    model_id VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OFFLINE',
    last_heartbeat TIMESTAMPTZ,
    images_total INT DEFAULT 0,
    mem_mb INT DEFAULT 0,
    vram_free_mb INT DEFAULT 0,
    version VARCHAR(20) DEFAULT 'v2.0',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Default worker fleet entries (compatible with distributed AI workers)
INSERT INTO workers (ai_code, member_id, member_name, vm, model_id, status, last_heartbeat)
VALUES
    ('1.1', 1, 'Worker Cluster A', 'bt03-w1',   'SD 1.5 + LCM-LoRA + Claymation LoRA', 'OFFLINE', NOW()),
    ('1.2', 1, 'Worker Cluster A', 'bt03-w1',   'SD-Turbo (Fast Stylized)',            'OFFLINE', NOW()),
    ('3.1', 3, 'Worker Cluster B', 'bt03-data', 'SD 1.5 Toon + LCM + Claymation LoRA', 'OFFLINE', NOW()),
    ('3.2', 3, 'Worker Cluster B', 'bt03-data', 'SDXS-512 (1-step Fast)',              'OFFLINE', NOW())
ON CONFLICT (ai_code) DO NOTHING;

-- 4. Table: tasks (Search & AI Studio generation tasks)
CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    query_raw TEXT NOT NULL,
    query_norm VARCHAR(255) NOT NULL,
    kind VARCHAR(50) DEFAULT 'search',          -- 'search' | 'studio' | 'background' | 'reindex'
    status VARCHAR(20) NOT NULL DEFAULT 'QUEUED', -- 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'
    ip_hash VARCHAR(64),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    variations INT DEFAULT 4,
    retry_of_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_tasks_query_norm_active ON tasks(query_norm)
WHERE status IN ('QUEUED', 'PROCESSING');
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);

-- 5. Table: images (Centralized AI & uploaded image warehouse)
CREATE TABLE IF NOT EXISTS images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject VARCHAR(255) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    ai_code VARCHAR(20) NOT NULL REFERENCES workers(ai_code),
    model_id VARCHAR(100) NOT NULL,
    ext VARCHAR(10) NOT NULL,
    minio_key VARCHAR(255) NOT NULL,
    thumb_key VARCHAR(255) NOT NULL,
    width INT NOT NULL DEFAULT 256,
    height INT NOT NULL DEFAULT 256,
    prompt TEXT,
    style TEXT,
    category VARCHAR(60) DEFAULT 'general',
    description TEXT,
    seed BIGINT,
    gen_ms INT,
    file_size_bytes INT DEFAULT 0,
    source VARCHAR(20) DEFAULT 'background',    -- 'background' | 'search' | 'studio' | 'upload'
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    embedding vector(512),
    embedding_model VARCHAR(100) DEFAULT 'clip-vit-b-32',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_images_created_at_desc ON images(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_images_name_en_trgm ON images USING gin (name_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_images_subject_trgm ON images USING gin (subject gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_images_embedding ON images USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_images_category ON images(category);
CREATE INDEX IF NOT EXISTS idx_images_owner_id ON images(owner_id);
CREATE INDEX IF NOT EXISTS idx_images_public ON images(is_public) WHERE is_public = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_images_subject_ai ON images(subject, ai_code);

-- 6. Table: jobs (Granular worker jobs in RabbitMQ)
CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
    subject VARCHAR(255) NOT NULL,
    prompt TEXT NOT NULL,
    negative_prompt TEXT,
    priority INT DEFAULT 5,
    ai_code VARCHAR(20) REFERENCES workers(ai_code),
    status VARCHAR(20) NOT NULL DEFAULT 'QUEUED', -- 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'
    attempts INT DEFAULT 0,
    image_id UUID REFERENCES images(id) ON DELETE SET NULL,
    error TEXT,
    queued_at TIMESTAMPTZ DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_jobs_status_priority ON jobs(status, priority DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_task_id ON jobs(task_id);

-- 7. Table: collections (User personal library folders/collections)
CREATE TABLE IF NOT EXISTS collections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_collections_user_id ON collections(user_id);

-- 8. Table: user_saved_images (Saved/bookmarked images in a user's personal library)
CREATE TABLE IF NOT EXISTS user_saved_images (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    image_id UUID NOT NULL REFERENCES images(id) ON DELETE CASCADE,
    collection_id UUID REFERENCES collections(id) ON DELETE SET NULL,
    saved_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, image_id)
);

CREATE INDEX IF NOT EXISTS idx_user_saved_images_user ON user_saved_images(user_id, saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_saved_images_collection ON user_saved_images(collection_id);

-- 9. View: v_stats (Aggregated worker & warehouse statistics)
CREATE OR REPLACE VIEW v_stats AS
SELECT
    w.ai_code,
    w.member_id,
    w.member_name,
    w.vm,
    w.model_id,
    w.status AS worker_status,
    w.last_heartbeat,
    w.vram_free_mb,
    w.mem_mb,
    COUNT(i.id)::INT AS total_images,
    COALESCE(AVG(i.gen_ms), 0)::INT AS avg_gen_ms,
    MAX(i.created_at) AS last_image_at
FROM workers w
LEFT JOIN images i ON w.ai_code = i.ai_code
GROUP BY w.ai_code, w.member_id, w.member_name, w.vm, w.model_id, w.status, w.last_heartbeat, w.vram_free_mb, w.mem_mb
ORDER BY w.ai_code;
