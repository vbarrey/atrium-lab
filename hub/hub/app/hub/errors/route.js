import { getModules } from '../../../lib/modules'
import { supervisor } from '../../../lib/supervisor'

const SIZE = 16384
const PER_MINUTE = 120
let minute = 0
let received = 0

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '')

// Ouverte à tous ceux qui voient le hub : tout est vérifié, tronqué et limité.
export async function POST(request) {
  const refuse = (status) => new Response(null, { status })
  const { headers } = request
  try {
    if (new URL(headers.get('origin')).host !== headers.get('host')) return refuse(403)
  } catch {
    return refuse(403)
  }
  if (!headers.get('content-type')?.startsWith('application/json')) return refuse(415)
  if (!(Number(headers.get('content-length')) <= SIZE && headers.has('content-length'))) return refuse(413)

  const body = await request.json().catch(() => null)
  if (!Array.isArray(body)) return refuse(400)
  const now = Math.floor(Date.now() / 60000)
  if (now !== minute) [minute, received] = [now, 0]
  if (received >= PER_MINUTE) return refuse(429)

  const ids = new Set(['hub', ...(await getModules()).filter((m) => !m.external).map((m) => m.id)])
  const errors = body.slice(0, 5).filter((e) => typeof e?.message === 'string' && e.message).map((e) => ({
    module: ids.has(e.module) ? e.module : 'hub',
    message: text(e.message, 300),
    stack: text(e.stack, 1500),
    digest: text(e.digest, 40),
    page: text(e.page, 200),
    build: text(e.build, 40),
    fatal: e.fatal === true,
    count: Math.min(1000, Math.max(1, Math.floor(Number(e.count)) || 1)),
  }))
  received += errors.length
  if (!errors.length) return refuse(400)

  try {
    // Sans Docker, pas de superviseur : l'erreur s'affiche dans le terminal du hub.
    if (!(await supervisor('/errors', { method: 'POST', body: errors }))) {
      for (const e of errors) console.error('[navigateur]', JSON.stringify(e))
    }
  } catch (error) {
    console.error('Erreurs des navigateurs :', error.message)
    return refuse(502)
  }
  return refuse(204)
}
