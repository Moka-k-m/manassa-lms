import pg from 'pg';
import fs from 'node:fs';
const url = fs.readFileSync('/tmp/dburl','utf8').trim();
const c = new pg.Client({connectionString: url, ssl:{rejectUnauthorized:false}});
await c.connect();
const v = await c.query('select current_database() db, version() v');
console.log('CONNECTED', v.rows[0].db);
const t = await c.query("select table_name from information_schema.tables where table_schema='public' order by 1");
console.log('TABLES:', t.rows.map(r=>r.table_name).join(', '));
for (const r of t.rows.slice(0,20)) {
  try { const n = await c.query(`select count(*)::int c from "${r.table_name}"`); console.log('  ', r.table_name, n.rows[0].c); } catch(e){ console.log('  ', r.table_name, 'ERR'); }
}
await c.end();
