import { getOverview } from '../../../../lib/overview'


export async function GET() {
  return Response.json(await getOverview(), { headers: { 'cache-control': 'no-store' } })
}
