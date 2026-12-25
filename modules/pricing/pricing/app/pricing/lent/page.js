// Page volontairement lente, pour les tests d'attente et de préchargement.
export const dynamic = 'force-dynamic'
let renders = 0

export default async function Page() {
  await new Promise((r) => setTimeout(r, 1500))
  return <h1 id="t">PAGE LENTE {++renders}</h1>
}
