import { isAdmin } from '../../../../lib/admin'
import { getModules } from '../../../../lib/modules'
import { supervisor } from '../../../../lib/supervisor'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  if (!(await isAdmin())) return Response.json({ error: 'Accès refusé' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!(await getModules()).some((m) => m.id === id)) return Response.json({ error: 'Module inconnu' }, { status: 404 })
  try {
    return Response.json((await supervisor(`/modules/${id}/logs`)) ?? { logs: '' }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 })
  }
}
