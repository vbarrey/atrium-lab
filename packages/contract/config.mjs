import { existsSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { CONTRACT, FRAME, NEXT, REACT } from './version.mjs'

// Le navigateur partage un seul Next, un seul React et un seul Frame entre
// toutes les apps, et Turbopack les reconnaît à leur chemin. Mieux vaut échouer
// ici que chez l'utilisateur.
function checkVersions(root) {
  const installed = (name) =>
    realpathSync(path.join(root, 'node_modules', name)).split(`${path.sep}.pnpm${path.sep}`)[1]?.split(path.sep)[0]
  const next = `next@${NEXT}_react-dom@${REACT}_react@${REACT}__react@${REACT}`
  if (installed('next') !== next) {
    throw new Error(`Contrat Atrium : attendu ${next}, trouvé ${installed('next')}. Voir le README.`)
  }
  if (!installed('@atrium-lab/frame')?.includes(FRAME)) {
    throw new Error(`Contrat Atrium : @atrium-lab/frame ${FRAME} attendu, trouvé ${installed('@atrium-lab/frame')}.`)
  }
}

// Sans ce réglage, le CSS du module déborderait sur la sidebar et les autres modules.
function checkStyles(name, dir) {
  const file = ['mjs', 'js', 'cjs', 'json'].map((ext) => path.join(dir, `postcss.config.${ext}`)).find(existsSync)
  const text = file ? readFileSync(file, 'utf8') : ''
  if (!text.includes('@atrium-lab/contract/postcss') || !new RegExp(`name['"]?\\s*:\\s*['"]${name}['"]`).test(text)) {
    throw new Error(`Contrat Atrium : ajouter '@atrium-lab/contract/postcss': { name: '${name}' } en dernier dans ${dir}/postcss.config.mjs.`)
  }
}

// export default atrium({ name: 'pricing', dir: import.meta.dirname })
export function atrium({ name, dir, ...config }) {
  const root = path.join(dir, '..')
  checkVersions(root)
  checkStyles(name, dir)
  // Identifie ce build, pour repérer les onglets restés sur l'ancien.
  process.env.ATRIUM_BUILD ||= process.env.NODE_ENV === 'development' ? 'dev' : Date.now().toString(36)

  return {
    output: 'standalone',
    assetPrefix: name === 'hub' ? undefined : `/${name}-static`,
    ...config,
    env: { ...config.env, ATRIUM_BUILD: process.env.ATRIUM_BUILD },
    // Même identifiant partout, sinon Next recharge la page d'une app à l'autre.
    deploymentId: CONTRACT,
    // Racine = dossier du package.json. Le code vit dans un sous-dossier au nom
    // de l'app, ce qui rend chaque chemin de fichier unique entre les apps.
    turbopack: { ...config.turbopack, root },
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
