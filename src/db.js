'use strict';
// PostgreSQL (Supabase) connection pool. Save as src/db.js.
// Every query uses placeholders, so user input is never pasted into SQL.
// Code keeps writing "?" placeholders; they are converted to $1, $2, ... here.
require('dotenv').config();
const { Pool, types } = require('pg');

types.setTypeParser(20, v => parseInt(v, 10));     // bigint (COUNT, version) -> JS number
types.setTypeParser(1700, v => parseFloat(v));     // numeric (SUM) -> JS number

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy it from Supabase -> Connect -> Transaction pooler.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'off' ? false : { rejectUnauthorized: false },   // set DB_SSL=off for a local Postgres
  max: Number(process.env.DB_POOL_MAX) || 3,       // keep small: each serverless instance has its own pool
  idleTimeoutMillis: 10000,
});
pool.on('error', e => console.error('Database pool error: ' + e.message));

const toPg = sql => { let i = 0; return sql.replace(/\?/g, () => '$' + (++i)); };

/** SELECT -> array of rows */
async function query(sql, params = []) { return (await pool.query(toPg(sql), params)).rows; }
/** INSERT/UPDATE/DELETE -> { affectedRows, insertId }  (add "RETURNING id" to an INSERT to get insertId) */
async function run(sql, params = []) {
  const r = await pool.query(toPg(sql), params);
  return { affectedRows: r.rowCount, insertId: r.rows && r.rows[0] ? r.rows[0].id : undefined };
}
/** Run several statements atomically. fn receives { query, run } bound to one connection. */
async function tx(fn) {
  const c = await pool.connect();
  const t = {
    query: async (sql, params = []) => (await c.query(toPg(sql), params)).rows,
    run: async (sql, params = []) => { const r = await c.query(toPg(sql), params); return { affectedRows: r.rowCount, insertId: r.rows && r.rows[0] ? r.rows[0].id : undefined }; },
  };
  try { await c.query('BEGIN'); const out = await fn(t); await c.query('COMMIT'); return out; }
  catch (e) { await c.query('ROLLBACK').catch(() => { }); throw e; }
  finally { c.release(); }
}
module.exports = { pool, query, run, tx };
