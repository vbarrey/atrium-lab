// Envoie au hub les erreurs JavaScript de la page, qu'elles viennent du hub ou d'un
// module : les modules n'ont rien à installer.
const MAX = 20 // erreurs différentes par chargement de page
const IGNORED = /ResizeObserver loop|^Script error\.?$|^NEXT_|AbortError|-extension:\/\//

export const builds = new Map() // module -> version chargée dans cet onglet, rempli par la sidebar
const seen = new WeakSet()
const known = new Set()
const queue = new Map()
let timer

// Ni domaine ni paramètres d'URL, qui peuvent contenir des données personnelles.
const clean = (text) => String(text ?? '').replace(/(\S)\?[^\s:)]+/g, '$1').replaceAll(location.origin, '')

export function report(error, { fatal = false } = {}) {
  try {
    if (error !== null && typeof error === 'object') {
      if (seen.has(error)) return
      seen.add(error)
    }
    const name = error?.name && error.name !== 'Error' ? `${error.name}: ` : ''
    const raw = `${name}${error?.message ?? error}`
    if (IGNORED.test(`${raw}\n${error?.stack ?? ''}`) || IGNORED.test(error?.message ?? '')) return

    const stack = clean(error?.stack).split('\n').filter((l) => /:\d+:\d+/.test(l)).slice(0, 8).map((l) => l.trim())
    // Le module vient du fichier en cause, sinon de la page affichée.
    const first = location.pathname.split('/')[1]
    const module = stack.join().match(/\/([a-z][a-z0-9-]*)-static\/_next\//)?.[1] ?? (first || 'hub')
    // Next masque les erreurs du serveur, et ne donne qu'un code présent dans les journaux.
    const digest = error?.digest ? String(error.digest) : ''
    const message = (digest ? 'Erreur du serveur' : clean(raw)).slice(0, 300)

    const key = [module, message, digest || stack[0], fatal].join('|')
    const waiting = queue.get(key)
    if (waiting) return void waiting.count++
    if (!known.has(key) && known.size >= MAX) return
    known.add(key)
    queue.set(key, {
      module, message, digest, fatal, stack: stack.join('\n').slice(0, 1500), page: location.pathname.slice(0, 200),
      build: module === 'hub' ? process.env.ATRIUM_BUILD : builds.get(module), count: 1,
    })
    // Regroupe : une erreur dans une boucle ne fait qu'un envoi toutes les 2 secondes.
    timer ??= setTimeout(send, 2000)
  } catch {} // signaler une erreur ne doit jamais en provoquer une autre
}

function send() {
  clearTimeout(timer)
  timer = undefined
  if (!queue.size) return
  const errors = [...queue.values()]
  queue.clear()
  for (let i = 0; i < errors.length; i += 5) {
    fetch('/hub/errors', {
      method: 'POST',
      keepalive: true, // part même si l'onglet se ferme
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(errors.slice(i, i + 5)),
    }).catch(() => {})
  }
}

export function listen() {
  addEventListener('error', (e) => e.error !== undefined && e.error !== null ? report(e.error) : e.message && report(e.message))
  addEventListener('unhandledrejection', (e) => report(e.reason))
  addEventListener('pagehide', send)
}
