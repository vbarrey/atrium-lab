import { headers } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { getOverview } from '../../../lib/overview'
import Manager from './manager'

export const metadata = { title: 'Modules' }

async function Content() {
  await connection()
  return <Manager initial={await getOverview()} host={(await headers()).get('host')} />
}

export default function Page() {
  return <Suspense><Content /></Suspense>
}
