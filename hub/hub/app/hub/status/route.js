import { getModules } from '../../../lib/modules'


export async function GET() {
  return Response.json(await getModules({ wait: true }), { headers: { 'cache-control': 'no-store' } })
}
