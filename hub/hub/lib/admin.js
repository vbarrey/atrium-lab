import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'

// Protection provisoire par code. Avec Entra ID, seules isAdmin() et signIn()
// changent : isAdmin() vérifiera le rôle de l'utilisateur connecté.
const NAME = 'atrium-admin'
const HOURS = 8
const { ADMIN_CODE } = process.env

const sign = (expires) => createHmac('sha256', ADMIN_CODE).update(`${NAME}:${expires}`).digest('hex')
const same = (a, b) => {
  const hash = (v) => createHash('sha256').update(String(v)).digest()
  return timingSafeEqual(hash(a), hash(b))
}

export const adminEnabled = () => Boolean(ADMIN_CODE)

export async function isAdmin() {
  if (!ADMIN_CODE) return false
  const [expires, signature] = ((await cookies()).get(NAME)?.value ?? '').split('.')
  return Number(expires) > Date.now() && same(signature, sign(expires))
}

export async function signIn(code) {
  await new Promise((r) => setTimeout(r, 400)) // freine les essais en série
  if (!ADMIN_CODE || !same(code, ADMIN_CODE)) return false
  const expires = Date.now() + HOURS * 3600e3
  ;(await cookies()).set(NAME, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: (await headers()).get('x-forwarded-proto') === 'https',
    path: '/hub',
    maxAge: HOURS * 3600,
  })
  return true
}

export async function signOut() {
  ;(await cookies()).delete({ name: NAME, path: '/hub' })
}
