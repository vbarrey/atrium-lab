// Développement uniquement. Le chargeur de Turbopack suppose que tous les
// fichiers JS viennent de /_next/. Ceux d'un module (/pricing-static/_next/...)
// ne sont donc jamais marqués comme chargés, et la navigation reste bloquée.
if (process.env.NODE_ENV === 'development') {
  const lists = globalThis.TURBOPACK_CHUNK_LISTS
  const register = lists.push.bind(lists)
  lists.push = (list) => {
    const src = list.script?.getAttribute?.('src') ?? ''
    if (/^\/[a-z0-9-]+-static\//.test(src)) globalThis.TURBOPACK.push([list.script])
    else register(list)
  }
}
