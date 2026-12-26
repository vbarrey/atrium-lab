// Fait marcher import() et next/dynamic dans les modules. Le navigateur n'a qu'un
// chargeur, celui du hub, qui cherche tous les fichiers sous /_next/. On note donc
// de quel module vient chaque bout de code, pour demander ses fichiers au bon endroit.
export function routeChunks() {
  const { TURBOPACK } = globalThis
  const owners = new Map() // identifiant du code -> id du module
  const push = TURBOPACK.push.bind(TURBOPACK)

  TURBOPACK.push = (chunk) => {
    const src = Array.isArray(chunk) ? (chunk[0]?.getAttribute?.('src') ?? '') : ''
    const owner = src.match(/^(?:\/_next\/\.\.)?\/([a-z][a-z0-9-]*)-static\//)?.[1] ?? 'hub'
    // Le premier fichier chargé fournit le code : c'est aussi lui qui compte ici.
    if (Array.isArray(chunk)) for (const id of chunk) if (typeof id === 'string' && !owners.has(id)) owners.set(id, owner)
    return push(chunk)
  }

  // Le chargeur n'est accessible que depuis un bout de code : on en ajoute un.
  push(['atrium-loader', 'atrium-loader', (context) => patch(Object.getPrototypeOf(context))])
  push(['atrium-loader', { otherChunks: [], runtimeModuleIds: ['atrium-loader'] }])

  function patch(loader) {
    const load = loader.l
    if (!load) return console.error('Atrium : chargeur de Turbopack non reconnu, import() ne marchera pas dans les modules.')
    loader.l = function (chunk) {
      const owner = owners.get(this.m.id) ?? 'hub'
      if (owner === 'hub') return load.call(this, chunk)
      const move = (path) => `../${owner}-static/_next/${path}`
      return load.call(this, typeof chunk === 'string' ? move(chunk) : { ...chunk, path: move(chunk.path) })
    }
  }
}
