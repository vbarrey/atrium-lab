// Seul service à parler à Docker. Joignable par le hub uniquement, il ne connaît
// que les conteneurs étiquetés « atrium.module ». Il sait les décrire, les allumer,
// les éteindre, revenir à une de leurs versions, et brancher Caddy sur leur réseau.
import http from 'node:http'
import { flush, follow, history, summaries } from './activity.mjs'
import { docker, logs } from './docker.mjs'
import { clearErrors, listErrors, saveErrors, summarizeErrors } from './errors.mjs'
import { containers, describe, registry, switchVersion, syncNetworks } from './modules.mjs'

const ACTIONS = { start: 'start', stop: 'stop?t=10', restart: 'restart?t=10' }

async function read(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 65536) throw new Error('Requête trop longue')
  }
  return JSON.parse(text)
}

async function handle(req) {
  const { pathname, searchParams } = new URL(req.url, 'http://x')
  const [, root, id, action, value] = pathname.split('/')
  const get = req.method === 'GET'
  const post = req.method === 'POST'

  if (root === 'registry' && !id && get) return [200, await registry()]
  if (root === 'activity' && !id && get) return [200, summaries()]
  if (root === 'activity' && id && get) return [200, history(id, Number(searchParams.get('days')) || 1)]
  // Erreurs JavaScript reçues des navigateurs par le hub.
  if (root === 'errors' && !id && get) return [200, summarizeErrors()]
  if (root === 'errors' && !id && post) return [200, saveErrors(await read(req))]
  if (root === 'errors' && id && get) return [200, listErrors(id)]
  if (root === 'errors' && id && req.method === 'DELETE') return [200, clearErrors(id)]
  if (root !== 'modules') return [404, { error: 'inconnu' }]
  const known = await containers()
  if (!id && get) return [200, await Promise.all([...known].map(([name, c]) => describe(name, c)))]

  const container = known.get(id)
  if (!container) return [404, { error: 'module inconnu' }]
  if (action === 'logs' && get) return [200, { logs: await logs(container.Id) }]
  if (action === 'version' && post) {
    console.log(new Date().toISOString(), 'version', id, value)
    await switchVersion(id, value, searchParams.get('contract'))
    return [200, { ok: true }]
  }
  if (Object.hasOwn(ACTIONS, action ?? '') && post) {
    console.log(new Date().toISOString(), action, id)
    await docker('POST', `/containers/${container.Id}/${ACTIONS[action]}`)
    return [200, { ok: true }]
  }
  return [404, { error: 'action inconnue' }]
}

http
  .createServer(async (req, res) => {
    const [status, body] = await handle(req).catch((error) => {
      console.error(error)
      return [502, { error: error.message }]
    })
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  })
  .listen(4000, () => console.log('Superviseur prêt'))

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    flush()
    process.exit(0)
  })
}
setInterval(flush, 10000)
follow()
;(async function watch() {
  await syncNetworks().catch((error) => console.error('Réseaux :', error.message))
  setTimeout(watch, 1000)
})()
