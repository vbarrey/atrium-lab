// Installe la version actuelle des packages du contrat dans toutes les apps.
import { apps, installContract, run } from './lib.mjs'

for (const app of apps()) {
  installContract(app)
  run('pnpm', ['install', '--ignore-workspace', '--no-frozen-lockfile'], app)
}
