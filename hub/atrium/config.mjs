import { realpathSync } from 'node:fs'
import path from 'node:path'
import { CONTRACT, NEXT, REACT } from './version.mjs'

// Le navigateur partage un seul Next et un seul React entre toutes les apps, et
// Turbopack les reconnaît à leur chemin. Mieux vaut échouer ici que chez l'utilisateur.
function checkVersions(root) {
  const expected = `next@${NEXT}_react-dom@${REACT}_react@${REACT}__react@${REACT}`
  const actual = realpathSync(path.join(root, 'node_modules/next')).split(path.sep).at(-3)
  if (actual !== expected) {
    throw new Error(`Contrat Atrium : attendu ${expected}, trouvé ${actual}. Voir le README.`)
  }
}

// Réglages Next.js communs au hub et aux modules. Usage :
//   export default atrium({ name: 'pricing', dir: import.meta.dirname })
export function atrium({ name, dir, ...config }) {
  const root = path.join(dir, '..')
  if (process.env.NEXT_PHASE !== 'phase-production-server') checkVersions(root)
  return {
    output: 'standalone',
    ...(name === 'hub' ? {} : { assetPrefix: `/${name}-static` }),
    ...config,
    // Même identifiant partout, sinon Next recharge la page d'une app à l'autre.
    deploymentId: CONTRACT,
    // Racine = dossier du package.json. Le code vit dans un sous-dossier au nom
    // de l'app, ce qui rend chaque chemin de fichier unique entre les apps.
    turbopack: { ...config.turbopack, root: root },
    experimental: {
      ...config.experimental,
      // Identifiants stables. Par défaut, ils dépendent de la taille de l'app.
      turbopackModuleIds: 'named',
      // Une librairie chargée par le hub doit rester complète pour les modules.
      turbopackRemoveUnusedExports: false,
      turbopackRemoveUnusedImports: false,
      // En dev, les infos de debug passent sinon par le WebSocket de l'app.
      reactDebugChannel: false,
    },
  }
}
