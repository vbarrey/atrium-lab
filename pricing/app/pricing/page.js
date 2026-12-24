import C from './counter'
import A from './act'
import Badge from '../../components/badge'
export const dynamic = 'force-dynamic'
export default function P() {
  return (
    <div>
      <h1 id="t">MODULE PRICING</h1>
      <Badge />
      <C />
      <A />
    </div>
  )
}
