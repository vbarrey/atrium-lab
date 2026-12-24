import { notFound } from 'next/navigation'
import Details from './details'

export default async function Page({ params }) {
  const { id } = await params
  if (id === '404') notFound()
  await new Promise((r) => setTimeout(r, 200))
  return (
    <div>
      <h1 id="t">ITEM {id}</h1>
      <Details />
    </div>
  )
}
