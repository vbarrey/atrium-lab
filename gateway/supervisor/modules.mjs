import { docker, exec, images, json, labelled, logs } from './docker.mjs'

const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const STOPPED = ['exited', 'created', 'dead']
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// Les modules sont ceux que Docker connaît : un conteneur étiqueté « atrium.module ».
const all = async () => (await labelled('atrium.module')).filter((c) => ID.test(c.Labels['atrium.module']))

// Pendant un déploiement, un module en a deux : celui en service est celui que Caddy
// connaît, donc branché sur son réseau, et à défaut celui qui tourne depuis longtemps.
export async function containers() {
  const found = new Map()
  const rank = (c) => {
    const known = Object.hasOwn(c.NetworkSettings.Networks, `atrium-${c.Labels['atrium.module']}`)
    return (known ? 4 : 0) + (c.State === 'running' ? 2 : STOPPED.includes(c.State) ? 0 : 1)
  }
  for (const c of await all()) {
    const id = c.Labels['atrium.module']
    const before = found.get(id)
    const better = before && (rank(c) - rank(before) || before.Created - c.Created)
    if (!before || better > 0) found.set(id, c)
  }
  return found
}

export const registry = async () =>
  [...(await containers())].map(([id, c]) => ({
    id,
    label: c.Labels['atrium.label'] ?? id,
    beta: c.Labels['atrium.beta'] === 'true',
    status: c.State,
  }))

// --- Réseaux -----------------------------------------------------------------
// Chaque module crée le sien, « atrium-<id> ». On y branche Caddy dès qu'il tourne,
// et on l'en retire quand le module a disparu : rien à configurer ni à relancer.
export async function syncNetworks() {
  const [caddy] = await labelled('atrium.gateway')
  if (!caddy || caddy.State !== 'running') return
  const attached = Object.keys(caddy.NetworkSettings.Networks)
  const wanted = new Set()
  for (const c of await all()) {
    const network = `atrium-${c.Labels['atrium.module']}`
    if (!Object.hasOwn(c.NetworkSettings.Networks, network)) continue
    wanted.add(network)
    if (!STOPPED.includes(c.State) && !attached.includes(network)) {
      attached.push(network)
      await docker('POST', `/networks/${network}/connect`, { body: { Container: caddy.Id } })
      console.log('Caddy rejoint', network)
    }
  }
  for (const network of attached) {
    if (!network.startsWith('atrium-') || network === 'atrium-hub' || wanted.has(network)) continue
    await docker('POST', `/networks/${network}/disconnect`, { body: { Container: caddy.Id } })
    await docker('DELETE', `/networks/${network}`).catch(() => {}) // encore utilisé : on le laisse
    console.log('Caddy quitte', network)
  }
}

// --- Ressources --------------------------------------------------------------
const samples = new Map() // dernier relevé CPU de chaque conteneur

async function usage(id) {
  const s = await json('GET', `/containers/${id}/stats?stream=false&one-shot=true`)
  const now = { cpu: s.cpu_stats?.cpu_usage?.total_usage ?? 0, at: Date.now() }
  const before = samples.get(id)
  samples.set(id, now)
  const cpu = before && now.at > before.at ? (now.cpu - before.cpu) / 1e6 / (now.at - before.at) : null
  const memory = s.memory_stats?.usage - (s.memory_stats?.stats?.inactive_file ?? 0)
  return { cpu: cpu === null || cpu < 0 ? null : Math.round(cpu * 1000) / 10, memory: Number.isFinite(memory) ? memory : null }
}

export async function describe(id, container) {
  const { State, RestartCount, HostConfig, Image } = await json('GET', `/containers/${container.Id}/json`)
  return {
    id,
    status: State.Status, // running, exited, restarting...
    startedAt: State.StartedAt,
    finishedAt: State.FinishedAt,
    exitCode: State.ExitCode,
    outOfMemory: State.OOMKilled,
    restarts: RestartCount,
    limits: { memory: HostConfig.Memory || null, cpu: HostConfig.NanoCpus ? HostConfig.NanoCpus / 1e9 : null },
    // Sans elles plutôt que rien : la page doit rester utilisable si Docker traîne.
    versions: await Promise.race([versions(id, Image), wait(2000).then(() => [])]),
    ...(State.Running ? await usage(container.Id) : { cpu: null, memory: null }),
  }
}

// --- Versions ----------------------------------------------------------------
async function versions(id, current, fresh) {
  const list = []
  for (const image of await images(fresh)) {
    const tag = image.RepoTags?.map((t) => t.split(':'))
      .find(([name, t]) => name === `atrium-${id}` && /^\d{8}-\d{6}$/.test(t))?.[1]
    if (tag) list.push({ version: tag, createdAt: image.Created * 1000, current: image.Id === current })
  }
  return list.sort((a, b) => b.version.localeCompare(a.version))
}

const probe = (id) => [
  'node',
  '-e',
  `fetch('http://localhost:3000/${id}/atrium-status').then(async r=>{if(!r.ok)process.exit(1);console.log(await r.text())},()=>process.exit(1))`,
]

// Remplace un module par une autre de ses versions, sans coupure : la nouvelle
// démarre à l'écart, doit répondre, puis prend le nom que Caddy connaît. L'ancienne
// finit alors ses requêtes en cours avant de s'arrêter.
const switching = new Set()
export async function switchVersion(id, version, contract) {
  if (switching.has(id)) throw new Error('Un changement de version est déjà en cours.')
  switching.add(id)
  let created
  try {
    const container = (await containers()).get(id)
    if (!container) throw new Error('Module inconnu.')
    const old = await json('GET', `/containers/${container.Id}/json`)
    const target = (await versions(id, old.Image, true)).find((v) => v.version === version)
    if (!target) throw new Error('Version inconnue.')
    if (target.current) throw new Error('Cette version est déjà en service.')
    const [before, after] = await Promise.all([
      // Reconstruite entre-temps, l'image en service peut avoir disparu.
      json('GET', `/images/${old.Image}/json`).catch(() => ({ Config: {} })),
      json('GET', `/images/atrium-${id}:${version}/json`),
    ])

    const network = `atrium-${id}`
    const others = Object.entries(old.NetworkSettings.Networks).filter(([name]) => name !== network)
    const endpoint = old.NetworkSettings.Networks[network]
    if (!endpoint || !others.length) throw new Error('Réseaux inattendus : ce module ne vient pas du modèle.')
    const aliases = (e) => (e.Aliases ?? []).filter((a) => !container.Id.startsWith(a))

    // Même configuration que l'ancien, sauf ce qui vient de son image.
    const { Env = [], Labels, Cmd, Entrypoint } = old.Config
    const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
    const name = `${old.Name.slice(1)}-atrium-next`
    await docker('DELETE', `/containers/${name}?force=1`).catch(() => {})
    created = (
      await json('POST', `/containers/create?name=${name}`, {
        body: {
          Image: `atrium-${id}:${version}`,
          Env: Env.filter((e) => !before.Config.Env?.includes(e)),
          Labels: { ...Labels, 'com.docker.compose.image': after.Id },
          ...(same(Cmd, before.Config.Cmd) ? {} : { Cmd }),
          ...(same(Entrypoint, before.Config.Entrypoint) ? {} : { Entrypoint }),
          HostConfig: { ...old.HostConfig, NetworkMode: others[0][0] },
          NetworkingConfig: { EndpointsConfig: { [others[0][0]]: { Aliases: aliases(others[0][1]) } } },
        },
      })
    ).Id
    for (const [other, e] of others.slice(1)) {
      await docker('POST', `/networks/${other}/connect`, { body: { Container: created, EndpointConfig: { Aliases: aliases(e) } } })
    }
    await docker('POST', `/containers/${created}/start`)

    let status = null
    for (let i = 0; i < 60 && !status; i++) {
      status = await exec(created, probe(id)).catch(() => null)
      if (!status) await wait(500)
    }
    if (!status) throw new Error(`Cette version ne démarre pas.\n${await logs(created, 20)}`)
    if (contract && JSON.parse(status).contract !== contract) {
      throw new Error('Cette version suit un autre contrat (Next ou React différent) : elle ne marcherait plus avec le hub.')
    }

    await docker('POST', `/networks/${network}/connect`, { body: { Container: created, EndpointConfig: { Aliases: aliases(endpoint) } } })
    await docker('POST', `/containers/${container.Id}/stop?t=30`)
    await docker('DELETE', `/containers/${container.Id}?force=1`)
    await docker('POST', `/containers/${created}/rename?name=${old.Name.slice(1)}`)
    await docker('POST', `/images/${after.Id.replace(':', '%3A')}/tag?repo=atrium-${id}&tag=latest`)
    created = null
  } finally {
    if (created) await docker('DELETE', `/containers/${created}?force=1`).catch(() => {})
    switching.delete(id)
  }
}
