'use server'
import { isAdmin, signIn, signOut } from '../../../lib/admin'
import { forgetModules, getModules } from '../../../lib/modules'
import { supervisor } from '../../../lib/supervisor'

// Une Server Action est une URL publique : chacune vérifie les droits elle-même.
export async function control(id, action) {
  if (!(await isAdmin())) return { error: 'Session expirée, saisis à nouveau le code.' }
  if (!['start', 'stop', 'restart'].includes(action)) return { error: 'Action inconnue.' }
  if (!(await getModules()).some((m) => m.id === id)) return { error: 'Module inconnu.' }
  try {
    await supervisor(`/modules/${id}/${action}`, { method: 'POST', timeout: 25000 })
    return { ok: true }
  } catch (error) {
    return { error: error.message }
  } finally {
    forgetModules()
  }
}

export async function login(_, form) {
  return (await signIn(form.get('code') ?? '')) ? { ok: true } : { error: 'Code incorrect.' }
}

export async function logout() {
  await signOut()
}
