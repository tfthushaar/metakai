/** Updating the app must never lose what is already on the phone, however old the version it comes from. */
import { MIGRATIONS } from '../migrations';

type Row = Record<string, unknown>;
type Col = { name: string; type: string; notnull: number; pk: number };

it.each(MIGRATIONS.slice(1).map((_, i) => i + 1))('keeps every record when updating from database version %i', async (from) => {
  const SQL = await require('../../../../public/sqljs/sql-wasm.js')();
  const db = new SQL.Database();
  const all = <T = Row>(q: string): T[] => {
    const st = db.prepare(q);
    const out: T[] = [];
    while (st.step()) out.push(st.getAsObject());
    st.free();
    return out;
  };

  MIGRATIONS.slice(0, from).forEach((m) => db.exec(m));
  const tables = all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((t) => t.name);
  for (const t of tables) {
    const cols = all<Col>(`PRAGMA table_info(${t})`).filter((c) => c.name !== 'deleted_at');
    const values = cols.map((c) => (/INT|REAL|NUM/i.test(c.type) ? 1 : `${t}-${c.name}`));
    db.run(`INSERT INTO ${t} (${cols.map((c) => c.name).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, values);
  }
  const before = tables.map((t) => all(`SELECT * FROM ${t}`));
  expect(before.every((rows) => rows.length > 0)).toBe(true);

  MIGRATIONS.slice(from).forEach((m) => db.exec(m));
  tables.forEach((t, i) => expect(all(`SELECT * FROM ${t}`)).toEqual(before[i].map((row) => expect.objectContaining(row))));
});
