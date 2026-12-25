import { getModules } from '../../../../lib/modules'
import { supervisor } from '../../../../lib/supervisor'

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const days = Math.min(366, Math.max(1, Number(searchParams.get('days')) || 1))
  if (!(await getModules()).some((m) => m.id === id)) return Response.json({ error: 'Module inconnu' }, { status: 404 })
  try {
    return Response.json((await supervisor(`/activity/${id}?days=${days}`)) ?? [], { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 })
  }
}
