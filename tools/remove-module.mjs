// npm run remove-module -- <id> [--delete]
// Retire un module, interne ou externe. Son dossier est gardé, sauf avec --delete.
import { execFileSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { isExternal, readModules, ROOT, syncGateway, writeModules } from './lib.mjs'

const args = process.argv.slice(2)
const id = args.find((a) => !a.startsWith('--'))
const modules = readModules()
const target = modules.find((m) => m.id === id)
if (!target) {
  console.error(`Usage : npm run remove-module -- <id> [--delete]\nModules : ${modules.map((m) => m.id).join(', ')}`)
  process.exit(1)
}
const dir = path.join(ROOT, 'modules', id)
const own = !isExternal(target) && existsSync(dir)
const output = (command, options) => execFileSync(command[0], command.slice(1), { cwd: ROOT, encoding: 'utf8', ...options }).trim()

// Ce qui n'est pas dans git serait perdu pour de bon.
if (own && args.includes('--delete') && output(['git', 'status', '--porcelain', '--', dir])) {
  console.error(`${path.relative(ROOT, dir)} contient des changements absents de git. Fais un commit d'abord, ou retire --delete.`)
  process.exit(1)
}

const steps = []
if (own) {
  try {
    const stopped = output(['docker', 'compose', 'ps', '-aq'], { cwd: dir })
    if (stopped) execFileSync('docker', ['compose', 'down'], { cwd: dir, stdio: 'inherit' })
  } catch {
    steps.push(`(cd ${path.relative(ROOT, dir)} && docker compose down)`)
  }
}
writeModules(modules.filter((m) => m.id !== id))
syncGateway()
if (own && args.includes('--delete')) rmSync(dir, { recursive: true })

if (isExternal(target)) {
  steps.push('(cd gateway && docker compose up -d)', 'dans le dossier du module : docker compose up -d, puis supprimer compose.atrium.yaml')
}
console.log(`« ${target.label} » retiré.${own && !args.includes('--delete') ? ` Son code reste dans modules/${id}.` : ''}`)
if (steps.length) console.log(`Reste à faire :\n${steps.map((s) => `  ${s}`).join('\n')}`)
console.log(`Pour supprimer aussi ses anciennes images : docker rmi $(docker images -q atrium-${id})`)
