import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL || '';

if (!connectionString) {
  console.warn('[db] DATABASE_URL is not set');
}

const globalForPool = globalThis;

// التحقق من شهادة القاعدة اختياري ومتحكم فيه من البيئة:
// DB_SSL_STRICT=1 بيشغّل التحقق الكامل، وDB_CA_CERT بيحدد شهادة CA خاصة لو المزود بيستخدمها.
// من غير أي متغير، السلوك زي ما هو دلوقتي بالظبط.
const strictSsl = process.env.DB_SSL_STRICT === '1';
const caCert = process.env.DB_CA_CERT ? process.env.DB_CA_CERT.replace(/\\n/g, '\n') : null;

export const pool =
  globalForPool.__manassaPool ||
  new Pool({
    connectionString,
    max: 5,
    ssl: /localhost|127\.0\.0\.1/.test(connectionString)
      ? undefined
      : strictSsl || caCert
        ? { rejectUnauthorized: true, ...(caCert ? { ca: caCert } : {}) }
        : { rejectUnauthorized: false },
  });

if (!globalForPool.__manassaPool) globalForPool.__manassaPool = pool;

export async function q(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows;
}

export async function one(text, params = []) {
  const rows = await q(text, params);
  return rows[0] || null;
}

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    client.release();
  }
}
