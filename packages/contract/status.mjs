import { CONTRACT } from './version.mjs'

// Carte d'identité d'un module, lue par le hub : /<module>/atrium-status
export function GET() {
  return Response.json({ contract: CONTRACT, build: process.env.ATRIUM_BUILD })
}
