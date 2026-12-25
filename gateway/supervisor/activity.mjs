// Activité des modules, lue dans le journal d'accès de Caddy : par minute en mémoire
// pour la dernière heure, par heure dans une base SQLite pour un an.
import { DatabaseSync } from 'node:sqlite'
import { docker, frames, labelled } from './docker.mjs'

const MINUTES = 60
const DAYS = 366
const db = new DatabaseSync(`${process.env.DATA_DIR ?? '/data'}/activity.db`)
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS hours (
    module TEXT, hour INTEGER, requests INTEGER, errors INTEGER, duration REAL,
    PRIMARY KEY (module, hour)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value REAL);
`)
const save = db.prepare(`
  INSERT INTO hours VALUES (?, ?, ?, ?, ?) ON CONFLICT (module, hour) DO UPDATE SET
    requests = requests + excluded.requests, errors = errors + excluded.errors, duration = duration + excluded.duration`)
const mark = db.prepare(`INSERT INTO meta VALUES ('seen', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`)
const read = db.prepare('SELECT hour, requests, errors, duration FROM hours WHERE module = ? AND hour >= ? ORDER BY hour')

const live = new Map() // module -> Map(minute -> { requests, errors, duration })
const last = new Map()
const pending = new Map() // « module heure » -> total pas encore écrit
let seen = db.prepare(`SELECT value FROM meta WHERE key = 'seen'`).get()?.value ?? 0
const alreadySaved = seen // au démarrage, on relit une heure de journal : ne pas la recompter

const add = (map, key, entry) => {
  const total = map.get(key) ?? { requests: 0, errors: 0, duration: 0 }
  total.requests++
  total.errors += entry.status >= 500
  total.duration += entry.duration * 1000
  map.set(key, total)
}

function record(line) {
  let entry
  try {
    entry = JSON.parse(line.slice(line.indexOf('{')))
  } catch {
    return
  }
  // Pour un module externe, ni ses images, styles et scripts.
  if (['script', 'style', 'image', 'font', 'manifest'].includes(entry.dest)) return
  // Ni les contrôles d'état du hub, ni les préchargements de liens.
  if (!entry.module || entry.prefetch || entry.request?.uri?.includes('/atrium-status')) return

  const minute = Math.floor(entry.ts / 60)
  if (!live.has(entry.module)) live.set(entry.module, new Map())
  const minutes = live.get(entry.module)
  add(minutes, minute, entry)
  for (const key of minutes.keys()) if (key < minute - MINUTES) minutes.delete(key)
  last.set(entry.module, Math.max(last.get(entry.module) ?? 0, entry.ts * 1000))
  if (entry.ts > alreadySaved) {
    add(pending, `${entry.module} ${Math.floor(entry.ts / 3600)}`, entry)
    seen = Math.max(seen, entry.ts)
  }
}

export function flush() {
  if (!pending.size) return
  db.exec('BEGIN')
  for (const [key, t] of pending) {
    const [module, hour] = key.split(' ')
    save.run(module, Number(hour), t.requests, t.errors, t.duration)
  }
  mark.run(seen)
  db.exec(`DELETE FROM hours WHERE hour < ${Math.floor(Date.now() / 3600e3) - DAYS * 24}`)
  db.exec('COMMIT')
  pending.clear()
}

export function summary(id) {
  const now = Math.floor(Date.now() / 60000)
  const minutes = live.get(id)
  const buckets = Array.from({ length: MINUTES }, (_, i) => minutes?.get(now - MINUTES + 1 + i))
  const sum = (key) => buckets.reduce((total, b) => total + (b?.[key] ?? 0), 0)
  const requests = sum('requests')
  return {
    perMinute: buckets.map((b) => b?.requests ?? 0),
    requests,
    errors: sum('errors'),
    average: requests ? Math.round(sum('duration') / requests) : null,
    last: last.get(id) ?? null,
  }
}
export const summaries = () => Object.fromEntries([...live.keys()].map((id) => [id, summary(id)]))

// Total par heure, en heures depuis 1970 : le navigateur regroupe selon son fuseau.
export function history(id, days) {
  flush()
  return read.all(id, Math.floor(Date.now() / 3600e3) - Math.min(DAYS, days) * 24)
}

export async function follow(since = Math.floor(Date.now() / 1000) - MINUTES * 60) {
  let until = since
  try {
    const [caddy] = await labelled('atrium.gateway')
    const res = await docker('GET', `/containers/${caddy.Id}/logs?stdout=1&stderr=1&follow=1&since=${since}`, { stream: true })
    const state = { buffer: Buffer.alloc(0) }
    let rest = ''
    for await (const chunk of res) {
      for (const text of frames(state, chunk)) {
        const lines = (rest + text).split('\n')
        rest = lines.pop()
        lines.forEach(record)
      }
      until = Math.floor(Date.now() / 1000) + 1
    }
  } catch (error) {
    console.error('Journal de Caddy :', error.message)
  }
  setTimeout(follow, 2000, until)
}
