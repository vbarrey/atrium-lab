// Relie une app existante, sans la modifier :
//   npm run link-app -- wiki "Wiki" --port=3000 --dir=../wiki --service=web
//   npm run link-app -- erp "ERP" --upstream=10.0.0.12:8080
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { checkNewId, readModules, syncGateway, writeModules } from './lib.mjs'

const args = process.argv.slice(2)
const [id, label = id?.[0].toUpperCase() + id?.slice(1)] = args.filter((a) => !a.startsWith('--'))
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const fail = (message) => {
  console.error(message)
  process.exit(1)
}

if (!id) {
  fail(`Usage : npm run link-app -- <id> ["Nom affiché"] <où la joindre> [options]
  --port=3000              port écouté dans son conteneur
  --upstream=hote:port     app hors de Docker (host.docker.internal:3000, 10.0.0.12:8080...)
  --dir=../app             dossier de son fichier compose : y écrit compose.atrium.yaml
  --service=web            nom de son service dans ce fichier (app par défaut)
  --path                   sous /<id>, transmis tel quel : si elle gère un préfixe
  --strip                  sous /<id>, retiré par Caddy : si ses adresses sont toutes relatives
  --health=/health         adresse à interroger pour savoir si elle répond
  --beta`)
}
const problem = checkNewId(id, label)
if (problem) fail(problem)
const port = option('port')
const upstream = option('upstream') ?? (port && `app-${id}:${port}`)
if (!upstream || !/^[\w.-]+:\d+$/.test(upstream)) fail('Préciser --port=<port> ou --upstream=<hote:port>.')
const health = option('health')
if (health && !/^\/[\w./-]*$/.test(health)) fail('--health doit être un chemin, comme /health.')
const service = option('service') ?? 'app'
if (!/^[\w.-]+$/.test(service)) fail('Nom de service invalide.')

const access = args.includes('--path') ? 'path' : args.includes('--strip') ? 'strip' : 'subdomain'
writeModules([
  ...readModules(),
  { id, label, type: 'external', access, upstream, ...(health && { health }), ...(args.includes('--beta') && { beta: true }) },
])
syncGateway()

const lines = ['', `« ${label} » reliée. Adresse : ${access === 'subdomain' ? `http://${id}.localhost:8080` : `/${id}/`}`, '']
lines.push('  (cd gateway && docker compose up -d)')
if (!option('upstream')) {
  const compose = `# Relie cette app à Atrium, sans toucher à son fichier compose.
services:
  ${service}:
    labels: { atrium.module: ${id} } # facultatif : la rend pilotable depuis le hub
    networks:
      default: {}
      atrium: { aliases: [app-${id}] }
networks:
  atrium: { name: atrium-${id}, external: true }
`
  const dir = option('dir')
  if (dir && existsSync(dir)) {
    writeFileSync(path.join(dir, 'compose.atrium.yaml'), compose)
    lines.push(`  (cd ${dir} && docker compose -f compose.yaml -f compose.atrium.yaml up -d)`)
  } else {
    lines.push('', 'À enregistrer à côté de son compose, dans compose.atrium.yaml :', '', compose)
  }
}
console.log(lines.join('\n'))
