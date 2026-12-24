// Seul service à parler à Docker. Il n'est joignable que par le hub, ne connaît
// que les conteneurs portant l'étiquette « atrium.module », et ne sait faire que
// quatre choses : décrire, lire les journaux, allumer/éteindre, redémarrer.
import http from 'node:http'

const SOCKET = '/var/run/docker.sock'
const MINUTES = 60
const ACTIONS = { start: 'start', stop: 'stop?t=10', restart: 'restart?t=10' }

function docker(method, path, { stream = false } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath: SOCKET, method, path }, (res) => {
      if (stream) return resolve(res)
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('error', reject)
      res.on('end', () => {
        const body = Buffer.concat(chunks)
        if (res.statusCode >= 400) return reject(new Error(`Docker ${res.statusCode} : ${body.toString().slice(0, 200)}`))
        resolve(body)
      })
    })
    req.on('error', reject)
    req.end()
  })
}
const json = async (path) => JSON.parse(await docker('GET', path))
const labelled = (label) =>
  json(`/containers/json?all=1&filters=${encodeURIComponent(JSON.stringify({ label: [label] }))}`)

// --- Ressources --------------------------------------------------------------
const samples = new Map() // dernier relevé CPU de chaque conteneur

async function usage(id) {
  const s = await json(`/containers/${id}/stats?stream=false&one-shot=true`)
  const now = { cpu: s.cpu_stats.cpu_usage.total_usage, at: Date.now() }
  const before = samples.get(id)
  samples.set(id, now)
  const cpu = before && now.at > before.at ? (now.cpu - before.cpu) / 1e6 / (now.at - before.at) : null
  const memory = s.memory_stats.usage - (s.memory_stats.stats?.inactive_file ?? 0)
  return { cpu: cpu === null || cpu < 0 ? null : Math.round(cpu * 1000) / 10, memory: Number.isFinite(memory) ? memory : null }
}

// --- Activité, lue dans le journal d'accès de Caddy --------------------------
const activity = new Map() // module -> Map(minute -> { requests, errors, duration })
const lastRequest = new Map()

function record(line) {
  let entry
  try {
    entry = JSON.parse(line.slice(line.indexOf('{')))
  } catch {
    return
  }
  // Ni les contrôles d'état du hub, ni les préchargements automatiques des liens.
  // Pour une app existante, ni ses images, styles et scripts.
  if (['script', 'style', 'image', 'font', 'manifest'].includes(entry.dest)) return
  if (!entry.module || entry.prefetch || entry.request?.uri?.includes('/atrium-status')) return
  const minute = Math.floor(entry.ts / 60)
  if (!activity.has(entry.module)) activity.set(entry.module, new Map())
  const minutes = activity.get(entry.module)
  const bucket = minutes.get(minute) ?? { requests: 0, errors: 0, duration: 0 }
  bucket.requests++
  bucket.errors += entry.status >= 500
  bucket.duration += entry.duration * 1000
  minutes.set(minute, bucket)
  lastRequest.set(entry.module, Math.max(lastRequest.get(entry.module) ?? 0, entry.ts * 1000))
  for (const key of minutes.keys()) if (key < minute - MINUTES) minutes.delete(key)
}

// Docker préfixe chaque morceau de journal de 8 octets : type, puis longueur.
function* frames(state, chunk) {
  state.buffer = Buffer.concat([state.buffer, chunk])
  while (state.buffer.length >= 8) {
    const size = state.buffer.readUInt32BE(4)
    if (state.buffer.length < 8 + size) return
    yield state.buffer.subarray(8, 8 + size).toString()
    state.buffer = state.buffer.subarray(8 + size)
  }
}

async function followGateway(since = Math.floor(Date.now() / 1000) - MINUTES * 60) {
  let last = since
  try {
    const [caddy] = await labelled('atrium.gateway')
    const res = await docker('GET', `/containers/${caddy.Id}/logs?stdout=1&stderr=1&follow=1&since=${since}`, { stream: true })
    const state = { buffer: Buffer.alloc(0) }
    let rest = ''
    for await (const chunk of res) {
      for (const text of frames(state, chunk)) {
        const lines = (rest + text).split('\n')
        rest = lines.pop()
        lines.forEach(record)
      }
      last = Math.floor(Date.now() / 1000) + 1
    }
  } catch (error) {
    console.error('Journal de Caddy :', error.message)
  }
  setTimeout(followGateway, 2000, last)
}

function summary(id) {
  const now = Math.floor(Date.now() / 60000)
  const minutes = activity.get(id)
  const buckets = Array.from({ length: MINUTES }, (_, i) => minutes?.get(now - MINUTES + 1 + i))
  const sum = (key) => buckets.reduce((total, b) => total + (b?.[key] ?? 0), 0)
  const requests = sum('requests')
  return {
    perMinute: buckets.map((b) => b?.requests ?? 0),
    requests,
    errors: sum('errors'),
    average: requests ? Math.round(sum('duration') / requests) : null,
    last: lastRequest.get(id) ?? null,
  }
}

// --- API ---------------------------------------------------------------------
async function describe(container) {
  const id = container.Labels['atrium.module']
  const { State, RestartCount } = await json(`/containers/${container.Id}/json`)
  return {
    id,
    status: State.Status, // running, exited, restarting...
    startedAt: State.StartedAt,
    finishedAt: State.FinishedAt,
    exitCode: State.ExitCode,
    restarts: RestartCount,
    ...(State.Running ? await usage(container.Id) : { cpu: null, memory: null }),
  }
}

async function find(id) {
  const [container] = (await labelled('atrium.module')).filter((c) => c.Labels['atrium.module'] === id)
  return container
}

async function handle(req) {
  const [, root, id, action] = new URL(req.url, 'http://x').pathname.split('/')
  if (root === 'activity' && !id) return [200, Object.fromEntries([...activity.keys()].map((m) => [m, summary(m)]))]
  if (root !== 'modules') return [404, { error: 'inconnu' }]
  if (!id && req.method === 'GET') return [200, await Promise.all((await labelled('atrium.module')).map(describe))]

  const container = await find(id)
  if (!container) return [404, { error: 'module inconnu' }]
  if (action === 'logs' && req.method === 'GET') {
    const body = await docker('GET', `/containers/${container.Id}/logs?stdout=1&stderr=1&timestamps=1&tail=200`)
    return [200, { logs: [...frames({ buffer: Buffer.alloc(0) }, body)].join('') }]
  }
  if (Object.hasOwn(ACTIONS, action ?? '') && req.method === 'POST') {
    console.log(new Date().toISOString(), action, id)
    await docker('POST', `/containers/${container.Id}/${ACTIONS[action]}`)
    return [200, { ok: true }]
  }
  return [404, { error: 'action inconnue' }]
}

http
  .createServer(async (req, res) => {
    const [status, body] = await handle(req).catch((error) => {
      console.error(error)
      return [502, { error: error.message }]
    })
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  })
  .listen(4000, () => console.log('Superviseur prêt'))
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0))
followGateway()
