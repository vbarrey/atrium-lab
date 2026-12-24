const { SUPERVISOR_URL } = process.env

export async function supervisor(path = '', { method = 'GET', timeout = 5000 } = {}) {
  if (!SUPERVISOR_URL) return null // hors Docker
  const res = await fetch(`${SUPERVISOR_URL}/modules${path}`, {
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? `Superviseur : ${res.status}`)
  return body
}
