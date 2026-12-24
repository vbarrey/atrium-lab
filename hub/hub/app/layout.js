import { readFile } from 'node:fs/promises'
import { connection } from 'next/server'
import Frame from '../../atrium/frame'
import Sidebar from './sidebar'

// Lu à chaque requête : ajouter un module ne demande pas de rebuilder le hub.
async function getModules() {
  await connection()
  const file = process.env.MODULES_FILE
  return file ? JSON.parse(await readFile(file, 'utf8')) : []
}

export default async function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>
        <Frame nav={<Sidebar modules={await getModules()} />}>{children}</Frame>
      </body>
    </html>
  )
}
