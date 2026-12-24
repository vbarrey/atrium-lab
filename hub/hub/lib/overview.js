import { adminEnabled, isAdmin } from './admin'
import { getModules } from './modules'
import { supervisor } from './supervisor'

const NO_ACTIVITY = { perMinute: Array(60).fill(0), requests: 0, errors: 0, average: null, last: null }

// Réunit ce que le hub observe (le module répond-il ?) et ce que dit Docker.
export async function getOverview() {
  const [modules, containers, activity, admin] = await Promise.all([
    getModules({ wait: true }),
    supervisor('/modules').catch(() => null),
    supervisor('/activity').catch(() => null),
    isAdmin(),
  ])
  return {
    admin,
    adminEnabled: adminEnabled(),
    supervised: containers !== null,
    at: Date.now(),
    modules: modules.map((m) => ({
      ...m,
      container: containers?.find((c) => c.id === m.id) ?? null,
      activity: containers && (activity?.[m.id] ?? NO_ACTIVITY),
    })),
  }
}
