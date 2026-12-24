import { readFile } from 'node:fs/promises'
import { CONTRACT } from '@atrium-lab/contract/version'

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

async function load() {
  // Lu à chaque fois : ajouter un module ne demande ni build ni redémarrage.
  const list = MODULES_FILE ? JSON.parse(await readFile(MODULES_FILE, 'utf8')) : []
  return Promise.all(
    list.map(async ({ id, label, beta = false }) => ({ id, label, beta, ...(await getState(id)) })),
  )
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
