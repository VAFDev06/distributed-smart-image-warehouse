import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations() {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    console.log('[DB] Applying base schema.sql...');
    await pool.query(schemaSql);

    const migrationsDir = path.join(__dirname, 'migrations');
    if (fs.existsSync(migrationsDir)) {
        const files = fs
            .readdirSync(migrationsDir)
            .filter((f) => f.endsWith('.sql') && !f.endsWith('.rollback.sql'))
            .sort();

        for (const file of files) {
            const check = await pool.query(
                'SELECT version FROM schema_migrations WHERE version = $1',
                [file]
            );
            if (check.rows.length > 0) continue;

            const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
            console.log(`[DB] Applying migration: ${file}...`);
            await pool.query(sql);
            await pool.query(
                'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING',
                [file]
            );
            console.log(`[DB] Migration applied: ${file}`);
        }
    }

    console.log('[DB] Database schema & migrations up to date.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    runMigrations()
        .then(() => {
            console.log('[DB] Migration runner completed.');
            process.exit(0);
        })
        .catch((err) => {
            console.error('[DB] Migration failed:', err);
            process.exit(1);
        });
}
