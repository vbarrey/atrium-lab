import Frame from '@atrium-lab/frame'
import { headers } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { getModules } from '../lib/modules'
import Sidebar from './sidebar'
import './hub.css'

async function Nav() {
  await connection()
  return <Sidebar initial={await getModules()} host={(await headers()).get('host')} />
}

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>
        <Frame nav={<Suspense fallback={<nav className="atrium-nav" aria-busy="true"><b>SIDEBAR HUB</b></nav>}><Nav /></Suspense>}>{children}</Frame>
      </body>
    </html>
  )
}
