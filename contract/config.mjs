import path from 'node:path'

// Réglages Next.js communs au hub et aux modules. Usage :
//   export default atrium({ name: 'pricing', dir: import.meta.dirname })
export function atrium({ name, dir, ...config }) {
  return {
    output: 'standalone',
    ...(name === 'hub' ? {} : { assetPrefix: `/${name}-static` }),
    ...config,
    // Même identifiant partout, sinon Next recharge la page d'une app à l'autre.
    deploymentId: 'atrium',
    // Racine = dossier du package.json. Le code vit dans un sous-dossier au nom
    // de l'app, ce qui rend chaque chemin de fichier unique entre les apps.
    turbopack: { ...config.turbopack, root: path.join(dir, '..') },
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
