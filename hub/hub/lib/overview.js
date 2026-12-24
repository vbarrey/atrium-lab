import { adminEnabled, isAdmin } from './admin'
import { getModules } from './modules'
import { supervisor } from './supervisor'

// Réunit ce que le hub observe (le module répond-il ?) et ce que dit Docker.
export async function getOverview() {
  const [modules, containers, admin] = await Promise.all([
    getModules({ wait: true }),
    supervisor().catch(() => null),
    isAdmin(),
  ])
  return {
    admin,
    adminEnabled: adminEnabled(),
    supervised: containers !== null,
    at: Date.now(),
    modules: modules.map((m) => ({ ...m, container: containers?.find((c) => c.id === m.id) ?? null })),
  }
}
