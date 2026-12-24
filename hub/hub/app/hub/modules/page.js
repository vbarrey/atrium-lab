import { headers } from 'next/headers'
import { getOverview } from '../../../lib/overview'
import Manager from './manager'

export const metadata = { title: 'Modules' }

export default async function Page() {
  return <Manager initial={await getOverview()} host={(await headers()).get('host')} />
}
