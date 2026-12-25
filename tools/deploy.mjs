// Déploie une nouvelle version sans coupure :
//   npm run deploy -- pricing            (ou hub, ou --dir=../autre/dossier)
// Les options après l'identifiant vont à `docker build`.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib.mjs'

const KEEP = 5 // versions gardées pour revenir en arrière
const args = process.argv.slice(2)
const id = args.shift()
if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) {
  console.error('Usage : npm run deploy -- <module ou hub> [--dir=...] [options de docker build]')
  process.exit(1)
}
const dirOption = args.findIndex((a) => a.startsWith('--dir='))
const dir = path.resolve(
  dirOption >= 0 ? args.splice(dirOption, 1)[0].slice(6) : id === 'hub' ? path.join(ROOT, 'hub') : path.join(ROOT, 'modules', id),
)
if (!existsSync(path.join(dir, 'Dockerfile'))) throw new Error(`Pas de Dockerfile dans ${dir}`)

const show = (...command) => execFileSync('docker', command, { cwd: dir, stdio: 'inherit' })
const read = (...command) => execFileSync('docker', command, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const attempt = (...command) => {
  try {
    return read(...command)
  } catch {
    return null
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const service = id === 'hub' ? 'hub' : 'app'
const image = `atrium-${id}`
const stamp = (date) => date.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
const version = stamp(new Date())
const ps = () => read('compose', 'ps', '-aq', service).split('\n').filter(Boolean)
const running = () => read('compose', 'ps', '-q', service).split('\n').filter(Boolean)

// 1. Construire. L'image en service fournit les anciens fichiers JS.
const [old] = running()
const latest = `${image}:latest`
const rescue = `${image}:avant-deploiement`
// Un `docker compose build` a pu remplacer l'image du conteneur en service : Docker
// l'a alors supprimée. On s'en passe, sans pouvoir revenir à cette version-là.
const oldImage = old && attempt('image', 'inspect', '-f', '{{.Id}}', read('inspect', '-f', '{{.Image}}', old))
if (old && !oldImage) console.warn("L'image en service n'existe plus (reconstruite entre-temps ?) : cette version ne sera pas proposée en retour arrière.")
attempt('tag', latest, rescue) // pour la remettre si la nouvelle version échoue
if (oldImage) {
  const tags = read('image', 'inspect', '-f', '{{join .RepoTags " "}}', oldImage)
  // Lancée par `docker compose up`, elle n'a pas de numéro : on lui en donne un.
  if (!/:\d{8}-\d{6}\b/.test(tags)) {
    read('tag', oldImage, `${image}:${stamp(new Date(read('image', 'inspect', '-f', '{{.Created}}', oldImage)))}`)
  }
}
const node = process.env.NODE_IMAGE ? ['--build-arg', `NODE_IMAGE=${process.env.NODE_IMAGE}`] : []
const versionsKept = () =>
  read('image', 'ls', '--format', '{{.Tag}}', image).split('\n').filter((t) => /^\d{8}-\d{6}$/.test(t)).sort().reverse()
const previousTag = oldImage ? read('image', 'inspect', '-f', '{{index .RepoTags 0}}', oldImage) : versionsKept().map((t) => `${image}:${t}`)[0]
const previous = previousTag ? ['--build-arg', `PREVIOUS=${previousTag}`] : []
show('build', '-q', '-t', `${image}:${version}`, '--build-arg', `ATRIUM_BUILD=${version}`, ...node, ...previous, ...args, '.')
read('tag', `${image}:${version}`, `${image}:latest`)

if (!old) {
  show('compose', 'up', '-d', '--no-build')
} else {
  // 2. Démarrer la nouvelle version à l'écart : hors du réseau que Caddy connaît.
  const before = new Set(ps())
  read('compose', 'up', '--no-start', '--no-build', '--no-recreate', '--no-deps', '--scale', `${service}=2`, service)
  const created = ps().find((c) => !before.has(c))
  if (!created) throw new Error('Docker Compose n’a pas créé la nouvelle version.')
  const network = `atrium-${id}`
  try {
    read('network', 'disconnect', network, created)
    read('start', created)
    const url = `http://localhost:3000/${id === 'hub' ? 'hub/status' : `${id}/atrium-status`}`
    const probe = `fetch('${url}').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))`
    let ready = false
    for (let i = 0; i < 60 && !ready; i++) {
      ready = attempt('exec', created, 'node', '-e', probe) !== null
      if (!ready) await wait(500)
    }
    if (!ready) throw new Error(`La nouvelle version ne répond pas. L'ancienne reste en service.\n${attempt('logs', '--tail', '20', created)}`)
    // 3. Basculer : la nouvelle prend le nom connu de Caddy, l'ancienne finit ses
    //    requêtes en cours (30 secondes au plus) puis s'arrête.
    read('network', 'connect', '--alias', `module-${id}`, '--alias', service, network, created)
  } catch (error) {
    attempt('rm', '-f', created)
    attempt('tag', oldImage || rescue, latest)
    attempt('rmi', `${image}:${version}`)
    attempt('rmi', rescue)
    console.error(error.message)
    process.exit(1)
  }
  read('stop', '-t', '30', old)
  read('rm', '-f', old)
}

// 4. Ne garder que les dernières versions.
attempt('rmi', rescue)
for (const tag of versionsKept().slice(KEEP)) attempt('rmi', `${image}:${tag}`)
console.log(`« ${id} » : version ${version} en service.`)
