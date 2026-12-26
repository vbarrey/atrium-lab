import Frame from '@atrium-lab/frame'
import { headers } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { getModules } from '../lib/modules'
import Sidebar from './sidebar'
import './frame.css'
import './hub.css'

async function Nav() {
  await connection()
  return <Sidebar initial={await getModules()} host={(await headers()).get('host')} />
}

// Avant le premier affichage : dit quels styles s'appliquent. La sidebar prend le relais.
const STYLES = "document.documentElement.dataset.atrium=location.pathname.split('/')[1]||'hub'"

// Mêmes balises que le layout racine des modules : en ajouter ici, même <head>,
// ferait perdre la sidebar quand un module renvoie sa page entière.
export default function RootLayout({ children }) {
  const nav = (
    <>
      <script dangerouslySetInnerHTML={{ __html: STYLES }} />
      <Suspense fallback={<nav className="atrium-nav" aria-busy="true"><b>SIDEBAR HUB</b></nav>}><Nav /></Suspense>
    </>
  )
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>
        <Frame nav={nav}>{children}</Frame>
      </body>
    </html>
  )
}
