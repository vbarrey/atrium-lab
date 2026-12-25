// Relie un module externe, sans le modifier :
//   npm run link-app -- wiki "Wiki" --port=3000 --dir=../wiki --service=web
//   npm run link-app -- erp "ERP" --upstream=10.0.0.12:8080
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { assignPort, checkNewId, readModules, syncGateway, writeModules } from './lib.mjs'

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
  --upstream=hote:port     module hors de Docker (host.docker.internal:3000, 10.0.0.12:8080...)
  --dir=../app             dossier de son fichier compose : y écrit compose.atrium.yaml
  --service=web            nom de son service dans ce fichier (app par défaut)
  --public-port=8150       imposer son port public, sinon le premier libre dès 8101
  --subdomain              à <id>.<adresse du hub> plutôt que sur un port (DNS générique)
  --path                   sous /<id>, transmis tel quel : s'il gère un préfixe
  --strip                  sous /<id>, retiré par Caddy : si ses adresses sont toutes relatives
  --health=/health         adresse à interroger pour savoir s'il répond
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

const access = ['subdomain', 'path', 'strip'].find((mode) => args.includes(`--${mode}`)) ?? 'port'
const wanted = option('public-port')
if (wanted && !(wanted >= 1024 && wanted <= 65535)) fail('--public-port : un nombre entre 1024 et 65535.')
const publicPort = access === 'port' ? await assignPort(wanted && Number(wanted)).catch((e) => fail(e.message)) : undefined
writeModules([
  ...readModules(),
  { id, label, type: 'external', access, upstream, ...(publicPort && { publicPort }), ...(health && { health }), ...(args.includes('--beta') && { beta: true }) },
])
syncGateway()

const lines = ['', `« ${label} » relié. Adresse : ${{ port: `http://localhost:${publicPort}`, subdomain: `http://${id}.localhost:8080` }[access] ?? `/${id}/`}`, '']
lines.push('  (cd gateway && docker compose up -d)')
if (!option('upstream')) {
  const compose = `# Relie ce module externe à Atrium, sans toucher à son fichier compose.
services:
  ${service}:
    labels: { atrium.module: ${id} } # facultatif : le rend pilotable depuis le hub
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
