-- Rollback for Migration 001: Smart Image Warehouse v2
-- WARNING: Dropping users/collections/sessions removes user accounts and library bookmarks.
-- Existing generated images, tasks, jobs, and workers rows are preserved.

DROP TABLE IF EXISTS user_saved_images;
DROP TABLE IF EXISTS collections;
DROP TABLE IF EXISTS sessions;

ALTER TABLE images DROP COLUMN IF EXISTS is_public;
ALTER TABLE images DROP COLUMN IF EXISTS owner_id;
ALTER TABLE images DROP COLUMN IF EXISTS file_size_bytes;
ALTER TABLE images DROP COLUMN IF EXISTS description;
ALTER TABLE images DROP COLUMN IF EXISTS category;

ALTER TABLE tasks DROP COLUMN IF EXISTS retry_of_task_id;
ALTER TABLE tasks DROP COLUMN IF EXISTS variations;
ALTER TABLE tasks DROP COLUMN IF EXISTS user_id;

DROP TABLE IF EXISTS users;
DELETE FROM workers WHERE ai_code = 'upload';
DELETE FROM schema_migrations WHERE version = '001_smart_warehouse_v2.sql';
