import Badge from '../../components/badge'
import Act from './act'
import { getVersion } from './actions'
import Counter from './counter'

export const dynamic = 'force-dynamic'
let renders = 0

export default async function Page() {
  return (
    <div>
      <h1 id="t">MODULE PRICING</h1>
      <Badge />
      <Counter />
      <Act />
      <p>version:{await getVersion()} rendu:<span id="renders">{++renders}</span></p>
    </div>
  )
}
