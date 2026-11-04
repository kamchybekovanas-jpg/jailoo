// Versioned SQL migrations (replaces node-pg-migrate; see README "Deviations").
// Each file in /migrations runs once, in name order, inside its own transaction,
// guarded by an advisory lock so two deploys can never migrate concurrently.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../migrations');

export async function migrate(pool, { log = console.log, dir = MIGRATIONS_DIR } = {}) {
  const conn = await pool.connect();
  try {
    await conn.query('SELECT pg_advisory_lock(727274)');
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Set((await conn.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    const applied = [];
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await readFile(path.join(dir, file), 'utf8');
      log(`migrate: applying ${file}`);
      await conn.simpleQuery('BEGIN');
      try {
        await conn.simpleQuery(sql);
        await conn.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await conn.simpleQuery('COMMIT');
      } catch (err) {
        await conn.simpleQuery('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
      applied.push(file);
    }
    await conn.query('SELECT pg_advisory_unlock(727274)');
    pool.release(conn);
    return applied;
  } catch (err) {
    pool.release(conn, true);
    throw err;
  }
}
