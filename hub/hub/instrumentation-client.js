import { routeChunks } from './lib/chunks'
import { listen } from './lib/report'

// Avant React, pour ne rater aucune erreur.
listen()
routeChunks()

// Développement uniquement : fait marcher `next dev` à travers le hub.
if (process.env.NODE_ENV === 'development') {
  const modules = new Map() // id du module -> fichiers JS chargés et leur contenu

  // 1. Le chargeur de Turbopack suppose que tous les fichiers JS viennent de
  //    /_next/. Ceux d'un module (/pricing-static/_next/...) ne seraient jamais
  //    marqués comme chargés, et la navigation resterait bloquée.
  const lists = globalThis.TURBOPACK_CHUNK_LISTS
  const register = lists.push.bind(lists)
  lists.push = (list) => {
    const src = list.script?.getAttribute?.('src') ?? ''
    const id = src.match(/^\/([a-z0-9-]+)-static\//)?.[1]
    if (!id) return register(list)
    globalThis.TURBOPACK.push([list.script])
    watch(id)
  }

  // 2. Rechargement à chaud : on écoute le serveur de dev de chaque module.
  //    Composant serveur modifié : rafraîchit en gardant l'état.
  //    Composant client modifié : recharge la page.
  const read = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.text())
  const scripts = (id) =>
    [...document.querySelectorAll(`script[src^="/${id}-static/"]`)].map((s) => s.getAttribute('src'))

  async function snapshot(id) {
    const files = modules.get(id)
    for (const url of scripts(id)) if (!files.has(url)) files.set(url, await read(url))
  }

  let checking = false
  async function hasChanged(id) {
    if (checking) return false
    checking = true
    try {
      // Turbopack n'écrit les nouveaux fichiers JS que lorsqu'on redemande la page.
      await fetch(location.href, { headers: { rsc: '1' } }).then((r) => r.text())
      return await differs(id)
    } finally {
      setTimeout(() => (checking = false), 300)
    }
  }

  async function differs(id) {
    for (const [url, before] of modules.get(id)) if ((await read(url)) !== before) return true
    return false
  }

  function watch(id) {
    if (modules.has(id)) return setTimeout(snapshot, 500, id)
    modules.set(id, new Map())
    setTimeout(snapshot, 500, id)
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = new WebSocket(
      `${protocol}://${location.host}/${id}-static/_next/hmr?id=${crypto.randomUUID()}`,
    )
    socket.onmessage = async ({ data }) => {
      if (typeof data !== 'string') return
      const { type } = JSON.parse(data)
      if (type === 'serverComponentChanges') window.next.router.refresh()
      if (type === 'built' && (await hasChanged(id))) location.reload()
    }
  }
}
