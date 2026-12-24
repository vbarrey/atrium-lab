// Crée le code qui protège la page Modules, en attendant Entra ID.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib.mjs'

const file = path.join(ROOT, 'hub/.env')
const before = existsSync(file) ? readFileSync(file, 'utf8').replace(/^ADMIN_CODE=.*\n?/m, '') : ''
const code = randomBytes(12).toString('base64url')
writeFileSync(file, `${before}ADMIN_CODE=${code}\n`, { mode: 0o600 })
console.log(`Code admin : ${code}\nEnregistré dans hub/.env (ignoré par git). Appliquer : (cd hub && docker compose up -d)`)
