'use server'
import { revalidatePath } from 'next/cache'

let version = 1

export async function hello() {
  return `action-ok`
}

export async function bump() {
  version++
  revalidatePath('/pricing')
}

export async function getVersion() {
  return version
}

export async function fail() {
  throw new Error("panne d'une action")
}
