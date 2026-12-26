'use server'
import { CONTRACT } from '@atrium-lab/contract/version'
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

// Revient à une version précédente, ou repasse à une plus récente.
export async function changeVersion(id, version) {
  if (!(await isAdmin())) return { error: 'Session expirée, saisis à nouveau le code.' }
  if (!/^\d{8}-\d{6}$/.test(version)) return { error: 'Version inconnue.' }
  if (!(await getModules()).some((m) => m.id === id)) return { error: 'Module inconnu.' }
  try {
    await supervisor(`/modules/${id}/version/${version}?contract=${CONTRACT}`, { method: 'POST', timeout: 90000 })
    return { ok: true }
  } catch (error) {
    return { error: error.message }
  } finally {
    forgetModules()
  }
}

// Une fois corrigées, pour repartir d'une liste vide.
export async function clearErrors(id) {
  if (!(await isAdmin())) return { error: 'Session expirée, saisis à nouveau le code.' }
  if (id !== 'hub' && !(await getModules()).some((m) => m.id === id)) return { error: 'Module inconnu.' }
  try {
    await supervisor(`/errors/${id}`, { method: 'DELETE' })
    return { ok: true }
  } catch (error) {
    return { error: error.message }
  }
}

export async function login(_, form) {
  return (await signIn(form.get('code') ?? '')) ? { ok: true } : { error: 'Code incorrect.' }
}

export async function logout() {
  await signOut()
}
