import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export const ROOT = path.join(import.meta.dirname, '..')
export const MODULES_FILE = path.join(ROOT, 'hub/config/modules.json')

export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
export const run = (command, args, cwd = ROOT) => execFileSync(command, args, { cwd, stdio: 'inherit' })
export const readModules = () => readJson(MODULES_FILE)
export const apps = () => [
  path.join(ROOT, 'hub'),
  ...readdirSync(path.join(ROOT, 'modules')).map((m) => path.join(ROOT, 'modules', m)),
].filter((dir) => existsSync(path.join(dir, 'package.json')))

export function writeModules(modules) {
  const lines = modules.map((m) => '  ' + JSON.stringify(m, null, 1).replace(/\n\s*/g, ' '))
  writeFileSync(MODULES_FILE, `[\n${lines.join(',\n')}\n]\n`)
}

// Copie les packages du contrat dans une app et pointe son package.json dessus.
// Avec un registre (GitHub Packages), cette étape devient un simple `pnpm add`.
export function installContract(app) {
  const target = path.join(app, 'atrium')
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target)
  const file = path.join(app, 'package.json')
  const pkg = readJson(file)
  for (const name of ['frame', 'contract']) {
    const dir = path.join(ROOT, 'packages', name)
    const { version, peerDependencies } = readJson(path.join(dir, 'package.json'))
    const tarball = `atrium-lab-${name}-${version}.tgz`
    execFileSync('npm', ['pack', '--silent', '--pack-destination', target], { cwd: dir, stdio: 'ignore' })
    pkg.dependencies[`@atrium-lab/${name}`] = `file:atrium/${tarball}`
    if (name === 'contract') {
      pkg.dependencies.next = peerDependencies.next
      pkg.dependencies.react = pkg.dependencies['react-dom'] = peerDependencies.react
    }
  }
  pkg.dependencies = Object.fromEntries(Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  copyFileSync(path.join(ROOT, 'tools/pnpmfile.cjs'), path.join(app, '.pnpmfile.cjs'))
}

export const isExternal = (m) => m.type === 'external'

// Une app existante, au choix :
//   subdomain  wiki.exemple.fr       aucune adresse à changer, marche avec toutes les apps
//   path       /wiki, transmis       l'app doit savoir qu'elle vit sous un préfixe
//   strip      /wiki, retiré         l'app doit n'utiliser que des adresses relatives
function appRoute({ id, access }, upstream) {
  const matcher = access === 'subdomain' ? `header_regexp Host (?i)^${id}\\.` : `path /${id} /${id}/*`
  const logs = `\tlog_append module ${id}\n\tlog_append prefetch {header.X-Atrium-Probe}\n\tlog_append dest {header.Sec-Fetch-Dest}\n`
  const proxy =
    access === 'strip'
      ? `\tredir /${id} /${id}/ 308\n\turi strip_prefix /${id}\n\treverse_proxy ${upstream} {\n\t\theader_up X-Forwarded-Prefix /${id}\n\t\theader_down Location ^/([^/].*)?$ /${id}/$1\n\t\theader_down Set-Cookie "(?i)path=/([^;]*)" "Path=/${id}/$1"\n\t}\n`
      : `\treverse_proxy ${upstream}\n`
  return `@app_${id} ${matcher}\nhandle @app_${id} {\n${logs}${proxy}}\n`
}

// Caddy a une patte dans le réseau de chaque app ; elles ne se voient pas entre elles.
export function syncGateway() {
  const modules = readModules()
  const own = modules.filter((m) => !isExternal(m))
  const external = modules.filter(isExternal)
  for (const m of external) {
    if (!/^[a-z][a-z0-9-]*$/.test(m.id) || !/^[\w.-]+:\d+$/.test(m.upstream)) throw new Error(`Entrée invalide : ${JSON.stringify(m)}`)
  }
  // Une app jointe à une adresse extérieure à Docker n'a pas besoin de réseau.
  const networks = [...own, ...external.filter((m) => m.upstream.startsWith(`app-${m.id}:`))]
  const note = '# Généré depuis hub/config/modules.json par `npm run sync-gateway`.\n'
  const list = (items, f) => items.map(f).join('')
  const write = (name, text) => writeFileSync(path.join(ROOT, 'gateway', name), note + text)

  const routes = list(external, (m) => appRoute(m, m.upstream))
  write('generated/apps.caddy', routes)
  write('generated/apps.local.caddy', list(external, (m) => appRoute(m, `localhost:${m.upstream.split(':')[1]}`)))
  write(
    'generated/ports.caddy',
    `map {re.mod.1} {module_port} {\n\thub 3000\n${list(own, (m) => `\t${m.id} ${m.port}\n`)}\tdefault 1\n}\n`,
  )
  // L'étiquette change avec les routes : `docker compose up -d` relance alors Caddy.
  const version = createHash('sha256').update(routes).digest('hex').slice(0, 12)
  write(
    'compose.override.yaml',
    `services:\n  caddy:\n    labels: { atrium.routes: "${version}" }\n    networks:\n${list(networks, (m) => `      ${m.id}: {}\n`)}networks:\n${list(networks, (m) => `  ${m.id}: { name: atrium-${m.id} }\n`)}`,
  )
}

export const RESERVED = ['hub', 'gateway', 'supervisor', 'caddy']

export function checkNewId(id, label) {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) return 'Identifiant : minuscules, chiffres et tirets, en commençant par une lettre.'
  if (RESERVED.includes(id) || id.endsWith('-static')) return `« ${id} » est réservé.`
  if (!/^[^<>{}"'`\\]+$/.test(label)) return 'Nom affiché : évite < > { } " \' ` et \\.'
  if (readModules().some((m) => m.id === id)) return `« ${id} » existe déjà.`
}
