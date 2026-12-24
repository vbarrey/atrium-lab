import path from 'node:path'
import modules from '../modules.json' with { type: 'json' }

const isDocument = [
  { type: 'header', key: 'sec-fetch-dest', value: 'document' },
]

export default {
  // Identique dans toutes les apps, sinon Next recharge la page.
  deploymentId: 'atrium',
  turbopack: { root: path.join(import.meta.dirname, '..') },
  async rewrites() {
    return {
      beforeFiles: modules.flatMap(({ id, port }) => [
        // Chargement direct (F5, lien partagé) : le hub répond avec son shell.
        { source: `/${id}`, has: isDocument, destination: '/shell' },
        { source: `/${id}/:path*`, has: isDocument, destination: '/shell' },
        // Sans Caddy (dev), le hub relaie le reste. Avec Caddy, ces règles ne servent pas.
        { source: `/${id}`, destination: `http://localhost:${port}/${id}` },
        {
          source: `/${id}/:path*`,
          destination: `http://localhost:${port}/${id}/:path*`,
        },
        {
          source: `/${id}-static/:path*`,
          destination: `http://localhost:${port}/${id}-static/:path*`,
        },
      ]),
    }
  },
}
