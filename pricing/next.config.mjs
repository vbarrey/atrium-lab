import path from 'node:path'

export default {
  deploymentId: 'atrium',
  assetPrefix: '/pricing-static',
  turbopack: { root: path.join(import.meta.dirname, '..') },
  experimental: {
    serverActions: { allowedOrigins: ['localhost:3000', 'localhost:8080'] },
  },
}
