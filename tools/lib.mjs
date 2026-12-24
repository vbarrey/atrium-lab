import { execFileSync } from 'node:child_process'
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

// Caddy a une patte dans le réseau de chaque module ; les modules ne se voient pas.
export function syncGateway() {
  const modules = readModules()
  const note = '# Généré depuis hub/config/modules.json par `npm run sync-gateway`.\n'
  const list = (f) => modules.map(f).join('')
  writeFileSync(
    path.join(ROOT, 'gateway/compose.override.yaml'),
    `${note}services:\n  caddy:\n    networks:\n${list((m) => `      ${m.id}: {}\n`)}networks:\n${list((m) => `  ${m.id}: { name: atrium-${m.id} }\n`)}`,
  )
  writeFileSync(
    path.join(ROOT, 'gateway/ports.caddy'),
    `${note}map {re.mod.1} {module_port} {\n\thub 3000\n${list((m) => `\t${m.id} ${m.port}\n`)}\tdefault 1\n}\n`,
  )
}
