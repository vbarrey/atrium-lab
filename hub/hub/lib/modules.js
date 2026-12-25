import { readFile } from 'node:fs/promises'
import http from 'node:http'
import { CONTRACT } from '@atrium-lab/contract/version'
import { supervisor } from './supervisor'

const { MODULES_FILE, GATEWAY_URL = 'http://localhost:8080' } = process.env
const FRESH = 3000 // en dessous, on réutilise la dernière réponse
const USABLE = 20000 // en dessous, une page l'utilise sans attendre l'actualisation

async function getState(id) {
  try {
    const res = await fetch(`${GATEWAY_URL}/${id}/atrium-status`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(process.env.NODE_ENV === 'development' ? 15000 : 1500),
    })
    if (!res.ok) return { state: 'down' }
    const { contract, build } = await res.json()
    return { state: contract === CONTRACT ? 'ok' : 'outdated', build }
  } catch {
    return { state: 'down' }
  }
}

// Un module externe ne connaît pas le contrat : on vérifie seulement qu'il
// répond, même par une redirection ou une page de connexion. node:http parce que
// fetch ne permet pas de choisir l'en-tête Host, qui désigne le sous-domaine.
function getExternalState({ id, access, publicPort, health = '/' }) {
  return new Promise((resolve) => {
    const url = new URL(access === 'strip' || (access === 'path' && health === '/') ? `/${id}${health}` : health, GATEWAY_URL)
    if (access === 'port') url.port = publicPort
    const headers = { 'x-atrium-probe': '1', host: access === 'subdomain' ? `${id}.${url.host}` : url.host }
    const req = http.get(url, { headers, timeout: 1500 }, (res) => {
      res.destroy()
      resolve({ state: [502, 503, 504].includes(res.statusCode) ? 'down' : 'ok' })
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve({ state: 'down' }))
  })
}

const STOPPED = ['exited', 'created', 'dead']

async function describe(entry) {
  const { id, label, beta = false, status } = entry
  const kind = entry.type === 'external' ? { external: entry.access, publicPort: entry.publicPort } : {}
  if (STOPPED.includes(status)) return { id, label, beta, ...kind, state: 'stopped' }
  return { id, label, beta, ...kind, ...(await (entry.type === 'external' ? getExternalState(entry) : getState(id))) }
}

// Avec Docker, la liste vient des conteneurs eux-mêmes : lancer un module suffit à
// le faire apparaître. Le fichier ne sert qu'aux modules externes, dont il donne
// l'adresse, et au développement sans Docker.
async function getRegistry() {
  const file = MODULES_FILE ? JSON.parse(await readFile(MODULES_FILE, 'utf8')) : []
  const found = await supervisor('/registry')
  if (!found) return file
  const external = file.filter((m) => m.type === 'external')
  return [
    ...found.filter((c) => !external.some((m) => m.id === c.id)),
    ...external.map((m) => ({ ...m, status: found.find((c) => c.id === m.id)?.status })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'fr'))
}

async function load() {
  return Promise.all((await getRegistry()).map(describe))
}

// Next compile les pages et les routes à part : sans globalThis, chacune aurait
// son propre cache et la page pourrait contredire /hub/status.
const cache = (globalThis.atriumModules ??= { last: null, pending: null })

export async function getModules({ wait = false } = {}) {
  const { last } = cache
  const age = last ? Date.now() - last.at : Infinity
  if (age < FRESH) return last.value
  cache.pending ??= load()
    .then((value) => (cache.last = { at: Date.now(), value }).value)
    .finally(() => (cache.pending = null))
  if (!wait && age < USABLE) {
    cache.pending.catch(() => {})
    return last.value
  }
  return cache.pending
}

// Après une action, la prochaine lecture doit refléter le nouvel état.
export function forgetModules() {
  cache.last = null
}
