// Erreurs JavaScript des navigateurs, regroupées : une ligne par erreur différente.
import { DatabaseSync } from 'node:sqlite'

const DAYS = 30
const GROUPS = 50 // par module, les plus récentes
const db = new DatabaseSync(`${process.env.DATA_DIR ?? '/data'}/errors.db`)
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS errors (
    module TEXT, key TEXT, message TEXT, stack TEXT, digest TEXT, page TEXT, build TEXT,
    fatal INTEGER, count INTEGER, first INTEGER, last INTEGER,
    PRIMARY KEY (module, key)
  );
`)
const save = db.prepare(`
  INSERT INTO errors VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (module, key) DO UPDATE SET
    count = count + excluded.count, last = excluded.last, page = excluded.page, build = excluded.build, stack = excluded.stack`)
const old = db.prepare('DELETE FROM errors WHERE last < ?')
const extra = db.prepare(`DELETE FROM errors WHERE module = ?1 AND key NOT IN
  (SELECT key FROM errors WHERE module = ?1 ORDER BY last DESC LIMIT ${GROUPS})`)
const list = db.prepare(`SELECT key, message, stack, digest, page, build, fatal, count, first, last
  FROM errors WHERE module = ? AND last >= ? ORDER BY last DESC`)
const totals = db.prepare(`SELECT module, COUNT(*) AS groups, SUM(count) AS count, MAX(last) AS last
  FROM errors WHERE last >= ? GROUP BY module`)
const clear = db.prepare('DELETE FROM errors WHERE module = ?')
const limit = () => Date.now() - DAYS * 86400e3

export function saveErrors(errors) {
  const now = Date.now()
  for (const e of errors) {
    // Même message au même endroit du code : même erreur.
    const key = [e.fatal ? 1 : 0, e.message, e.digest || e.stack.split('\n')[0]].join('|')
    save.run(e.module, key, e.message, e.stack, e.digest, e.page, e.build, e.fatal ? 1 : 0, e.count, now, now)
  }
  old.run(limit())
  for (const module of new Set(errors.map((e) => e.module))) extra.run(module)
  return { ok: true }
}
export const listErrors = (module) => list.all(module, limit())
export const summarizeErrors = () => Object.fromEntries(totals.all(limit()).map(({ module, ...total }) => [module, total]))
export function clearErrors(module) {
  clear.run(module)
  return { ok: true }
}
