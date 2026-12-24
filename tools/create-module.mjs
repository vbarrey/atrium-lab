// npm run create-module -- <id> ["Nom affiché"] [--beta] [--dir=/autre/dossier]
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { installContract, readModules, ROOT, run, syncGateway, writeModules } from './lib.mjs'

const args = process.argv.slice(2)
const [id, label = id?.[0].toUpperCase() + id?.slice(1)] = args.filter((a) => !a.startsWith('--'))
const beta = args.includes('--beta')
const parent = args.find((a) => a.startsWith('--dir='))?.slice(6) ?? path.join(ROOT, 'modules')

const fail = (message) => {
  console.error(message)
  process.exit(1)
}
const modules = readModules()
if (!id) fail('Usage : npm run create-module -- <id> ["Nom affiché"] [--beta] [--dir=...]')
if (!/^[a-z][a-z0-9-]*$/.test(id)) fail('Identifiant : minuscules, chiffres et tirets, en commençant par une lettre.')
if (['hub', 'gateway', 'supervisor'].includes(id) || id.endsWith('-static')) fail(`« ${id} » est réservé.`)
if (!/^[^<>{}"'`\\]+$/.test(label)) fail('Nom affiché : évite < > { } " \' ` et \\.')
if (modules.some((m) => m.id === id)) fail(`Le module « ${id} » existe déjà.`)

const target = path.resolve(parent, id)
if (existsSync(target)) fail(`${target} existe déjà.`)
const port = Math.max(3000, ...modules.map((m) => m.port)) + 1
const fill = (text) => text.replaceAll('__ID__', id).replaceAll('__LABEL__', label).replaceAll('__PORT__', port)

function copy(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const from = path.join(dir, entry.name)
    const to = path.join(dir, fill(entry.name))
    if (from !== to) renameSync(from, to)
    if (entry.isDirectory()) copy(to)
    else writeFileSync(to, fill(readFileSync(to, 'utf8')))
  }
}
cpSync(path.join(ROOT, 'tools/template'), target, { recursive: true })
copy(target)
renameSync(path.join(target, 'dockerignore'), path.join(target, '.dockerignore'))
installContract(target)
run('pnpm', ['install', '--ignore-workspace', '--no-frozen-lockfile'], target)

writeModules([...modules, { id, label, port, ...(beta && { beta }) }])
syncGateway()

console.log(`
Module « ${label} » créé dans ${target}

  Dev     (cd ${target} && pnpm dev), puis relancer npm run caddy
  Docker  (cd gateway && docker compose up -d) && (cd ${target} && docker compose up -d --build)`)
