// npm run bump-next -- 16.6.0 [version de React]
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { readJson, ROOT, run } from './lib.mjs'

const [next, react] = process.argv.slice(2)
if (!next) throw new Error('Usage : npm run bump-next -- <version de Next> [version de React]')

const file = (name) => path.join(ROOT, 'packages', name)
const version = readFileSync(file('contract/version.mjs'), 'utf8')
const reactVersion = react ?? version.match(/REACT = '(.+)'/)[1]
writeFileSync(
  file('contract/version.mjs'),
  version.replace(/NEXT = '.+'/, `NEXT = '${next}'`).replace(/REACT = '.+'/, `REACT = '${reactVersion}'`),
)
const pkg = readJson(file('contract/package.json'))
Object.assign(pkg.peerDependencies, { next, react: reactVersion })
pkg.version = pkg.version.replace(/^(\d+)\.(\d+)\.\d+$/, (_, major, minor) => `${major}.${+minor + 1}.0`)
writeFileSync(file('contract/package.json'), JSON.stringify(pkg, null, 2) + '\n')
run('node', ['tools/sync-contract.mjs'])
