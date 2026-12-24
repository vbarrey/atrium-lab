import { getModules } from '../../../lib/modules'

export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json(await getModules({ wait: true }), { headers: { 'cache-control': 'no-store' } })
}
