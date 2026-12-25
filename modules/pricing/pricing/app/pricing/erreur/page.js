import Crashes from './crashes'

export const dynamic = 'force-dynamic'

export default function Page() {
  return (
    <div>
      <h1 id="t">ERREURS VOLONTAIRES</h1>
      <Crashes />
    </div>
  )
}
