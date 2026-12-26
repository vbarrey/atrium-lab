const { SUPERVISOR_URL } = process.env

export async function supervisor(path, { method = 'GET', timeout = 5000, body } = {}) {
  if (!SUPERVISOR_URL) return null // hors Docker
  const res = await fetch(`${SUPERVISOR_URL}${path}`, {
    method,
    ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
  })
  const answer = await res.json()
  if (!res.ok) throw new Error(answer.error ?? `Superviseur : ${res.status}`)
  return answer
}
