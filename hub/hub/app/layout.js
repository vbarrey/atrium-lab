import Frame from '@atrium-lab/frame'
import { connection } from 'next/server'
import { getModules } from '../lib/modules'
import Sidebar from './sidebar'
import './hub.css'

export default async function RootLayout({ children }) {
  await connection()
  return (
    <html lang="fr">
      <body>
        <Frame nav={<Sidebar initial={await getModules()} />}>{children}</Frame>
      </body>
    </html>
  )
}
