import { Pool } from './pg.js';
import { config } from '../../config.js';

let pool = null;

export function getPool() {
  if (!pool) pool = new Pool({ connectionString: config.databaseUrl, max: config.dbPoolMax, applicationName: 'jailoo' });
  return pool;
}

export function setPool(p) {
  pool = p;
}

/** Run a parameterised query and return rows. */
export async function q(text, params = []) {
  return (await getPool().query(text, params)).rows;
}

/** Run a query and return the first row or null. */
export async function q1(text, params = []) {
  return (await getPool().query(text, params)).rows[0] ?? null;
}

/** Run fn inside a transaction. fn receives { query(text, params) }. */
export function tx(fn) {
  return getPool().tx(fn);
}

export async function closeDb() {
  if (pool) await pool.end();
  pool = null;
}
