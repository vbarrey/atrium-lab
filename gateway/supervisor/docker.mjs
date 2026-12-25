// Le strict nécessaire de l'API Docker, par son socket.
import http from 'node:http'

export function docker(method, path, { body, stream = false } = {}) {
  return new Promise((resolve, reject) => {
    const headers = body ? { 'content-type': 'application/json' } : {}
    const req = http.request({ socketPath: '/var/run/docker.sock', method, path, headers }, (res) => {
      if (stream) return resolve(res)
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('error', reject)
      res.on('end', () => {
        const data = Buffer.concat(chunks)
        if (res.statusCode < 400) return resolve(data)
        reject(new Error(`Docker ${res.statusCode} : ${data.toString().slice(0, 300)}`))
      })
    })
    req.on('error', reject)
    req.end(body && JSON.stringify(body))
  })
}

export const json = async (method, path, options) => {
  const data = await docker(method, path, options)
  return data.length ? JSON.parse(data) : null
}
const filter = (filters) => encodeURIComponent(JSON.stringify(filters))
export const labelled = (label) => json('GET', `/containers/json?all=1&filters=${filter({ label: [label] })}`)

// Lister les images peut être lent : un seul appel pour tous les modules, gardé un peu.
let imagesCache = null
export function images(fresh = false) {
  if (fresh || !imagesCache || Date.now() - imagesCache.at > 10000) {
    const list = json('GET', `/images/json?filters=${filter({ reference: ['atrium-*'] })}`)
    imagesCache = { at: Date.now(), list }
    list.catch(() => (imagesCache = null))
  }
  return imagesCache.list
}

// Docker préfixe chaque morceau de journal de 8 octets : type, puis longueur.
export function* frames(state, chunk) {
  state.buffer = Buffer.concat([state.buffer, chunk])
  while (state.buffer.length >= 8) {
    const size = state.buffer.readUInt32BE(4)
    if (state.buffer.length < 8 + size) return
    yield state.buffer.subarray(8, 8 + size).toString()
    state.buffer = state.buffer.subarray(8 + size)
  }
}

export async function logs(id, tail = 200) {
  const body = await docker('GET', `/containers/${id}/logs?stdout=1&stderr=1&timestamps=1&tail=${tail}`)
  return [...frames({ buffer: Buffer.alloc(0) }, body)].join('')
}

// Exécute une commande dans un conteneur et renvoie sa sortie, ou null si elle échoue.
export async function exec(id, command) {
  const { Id } = await json('POST', `/containers/${id}/exec`, { body: { Cmd: command, AttachStdout: true } })
  const body = await docker('POST', `/exec/${Id}/start`, { body: { Detach: false } })
  const { ExitCode } = await json('GET', `/exec/${Id}/json`)
  return ExitCode === 0 ? [...frames({ buffer: Buffer.alloc(0) }, body)].join('') : null
}
