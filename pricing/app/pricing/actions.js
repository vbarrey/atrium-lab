'use server'
export async function hello() {
  return 'action-ok-v' + (process.env.VER || 1)
}
