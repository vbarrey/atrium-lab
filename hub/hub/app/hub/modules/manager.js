'use client'
import { useActionState, useCallback, useEffect, useState } from 'react'
import { externalUrl } from '../../../lib/links'
import { changeVersion, control, login, logout } from './actions'
import Errors from './errors'
import History from './history'
import styles from './modules.module.css'

const number = new Intl.NumberFormat('fr-FR')
const PENDING = { start: 'Démarrage…', stop: 'Arrêt…', restart: 'Redémarrage…', version: 'Changement de version…' }

function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min`
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
  return `${Math.floor(s / 86400)} j`
}

// Croise ce que le hub voit (le module répond) et ce que Docker dit.
function health({ state, container }) {
  if (container && ['exited', 'created'].includes(container.status)) {
    if (container.outOfMemory) return ['bad', 'Arrêté : mémoire dépassée']
    return container.exitCode && ![137, 143].includes(container.exitCode)
      ? ['bad', `Arrêté après une erreur (code ${container.exitCode})`]
      : ['off', 'Éteint']
  }
  if (container?.status === 'restarting') return ['bad', 'Redémarre en boucle']
  if (state === 'ok') return ['ok', 'En marche']
  if (state === 'outdated') return ['warn', 'À mettre à jour']
  return ['bad', container ? 'Allumé, mais ne répond pas' : 'Ne répond pas']
}

export default function Manager({ initial, host }) {
  const [data, setData] = useState(initial)
  const [offline, setOffline] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/hub/modules/data')
      if (!res.ok) throw new Error()
      setData(await res.json())
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => document.hidden || refresh(), 5000)
    return () => clearInterval(timer)
  }, [refresh])

  const running = data.modules.filter((m) => health(m)[0] === 'ok').length

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Modules</h1>
          <p>{running} sur {data.modules.length} en marche{offline && ' (connexion perdue, nouvel essai en cours)'}</p>
        </div>
        <Access data={data} refresh={refresh} />
      </header>
      {!data.supervised && (
        <p className={styles.note}>
          Le superviseur ne répond pas : seul l’état des modules est visible. Il est lancé par <code>gateway/compose.yaml</code>.
        </p>
      )}
      <ul className={styles.list}>
        {data.modules.map((m) => <Module key={m.id} module={m} data={data} host={host} refresh={refresh} />)}
      </ul>
      {data.hubCrashes && (
        <section className={styles.module} data-module="hub">
          <div className={styles.title}><h2>Hub</h2></div>
          <Errors id="hub" summary={data.hubCrashes} admin={data.admin} now={data.at} ago={ago} refresh={refresh} />
        </section>
      )}
    </div>
  )
}

function Access({ data, refresh }) {
  const [result, submit, busy] = useActionState(async (previous, form) => {
    const next = await login(previous, form)
    await refresh()
    return next
  }, null)

  if (!data.supervised) return null
  if (!data.adminEnabled) {
    return <p className={styles.note}>Lecture seule. Pour agir : <code>npm run admin-code</code></p>
  }
  if (data.admin) {
    return <button className={styles.button} onClick={async () => { await logout(); await refresh() }}>Quitter le mode admin</button>
  }
  return (
    <form className={styles.access} action={submit}>
      <label htmlFor="code">Code admin</label>
      <input id="code" name="code" type="password" autoComplete="current-password" required />
      <button className={styles.button} disabled={busy}>Déverrouiller</button>
      {result?.error && <span role="alert">{result.error}</span>}
    </form>
  )
}

function Module({ module, data, host, refresh }) {
  const { id, label, beta, build, external, container, activity, crashes } = module
  const [pending, setPending] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState(null)
  const [logs, setLogs] = useState(null)
  const [tone, text] = health(module)
  const on = container && !['exited', 'created'].includes(container.status)

  async function run(action, version) {
    setConfirming(false)
    setError(null)
    setPending(action)
    const result = await (action === 'version' ? changeVersion(id, version) : control(id, action)).catch(() => ({ error: 'Le hub ne répond pas.' }))
    if (result.error) setError(result.error)
    // Le conteneur est lancé avant que Next ne réponde : on attend un peu.
    for (let i = 0; i < 15; i++) {
      await refresh()
      if (result.error || action === 'stop') break
      const list = await fetch('/hub/status').then((r) => r.json()).catch(() => [])
      if (list.find((m) => m.id === id)?.state === 'ok') break
      await new Promise((r) => setTimeout(r, 700))
    }
    await refresh()
    dispatchEvent(new Event('atrium:modules'))
    setPending(null)
  }

  async function toggleLogs() {
    if (logs !== null) return setLogs(null)
    setLogs('Chargement…')
    const res = await fetch(`/hub/modules/logs?id=${id}`).catch(() => null)
    const body = await res?.json().catch(() => null)
    setLogs(body?.logs || body?.error || (body ? 'Aucun message.' : 'Journaux indisponibles.'))
  }

  return (
    <li className={styles.module} data-module={id} data-tone={pending ? 'wait' : tone}>
      <div className={styles.title}>
        <h2>{label}</h2>
        {beta && <small>bêta</small>}
        {external && <small>externe</small>}
        <span className={styles.status}>{pending ? PENDING[pending] : text}</span>
      </div>

      {activity && <History id={id} live={activity} now={data.at} ago={ago} />}
      {external && (
        <p>
          <a href={externalUrl(module, host)} target="_blank" rel="noopener">Ouvrir {label}</a>
          {data.supervised && !container && '. Lancé hors d’Atrium : à piloter depuis son propre projet.'}
        </p>
      )}
      {container && (
        <>
          <dl className={styles.facts}>
            <Fact name={on ? 'Allumé depuis' : 'Éteint depuis'}>
              {ago(data.at - Date.parse(on ? container.startedAt : container.finishedAt))}
            </Fact>
            <Fact name="Mémoire">
              {container.memory === null ? '–' : `${Math.round(container.memory / 1048576)}`}
              {container.limits.memory && ` / ${Math.round(container.limits.memory / 1048576)}`} Mo
            </Fact>
            <Fact name="Processeur">{container.cpu === null ? '–' : `${number.format(container.cpu)} %`}</Fact>
            <Fact name="Pannes relancées">{container.restarts}</Fact>
            {!external && <Fact name="Build">{build ?? '–'}</Fact>}
          </dl>
        </>
      )}

      {crashes && <Errors id={id} summary={crashes} admin={data.admin} now={data.at} ago={ago} refresh={refresh} />}
      {data.admin && container && !external && (
        <Versions list={container.versions} disabled={!!pending} onPick={(version) => run('version', version)} />
      )}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {data.admin && container && (
        <div className={styles.actions}>
          {confirming ? (
            <>
              <span>Éteindre {label} pour tout le monde ?</span>
              <button className={styles.danger} onClick={() => run('stop')}>Oui, éteindre</button>
              <button className={styles.button} onClick={() => setConfirming(false)}>Annuler</button>
            </>
          ) : (
            <>
              {on && <button className={styles.button} disabled={!!pending} onClick={() => run('restart')}>Redémarrer</button>}
              {on && <button className={styles.button} disabled={!!pending} onClick={() => setConfirming(true)}>Éteindre</button>}
              {!on && <button className={styles.primary} disabled={!!pending} onClick={() => run('start')}>Allumer</button>}
              <button className={styles.button} aria-expanded={logs !== null} onClick={toggleLogs}>Journaux</button>
            </>
          )}
        </div>
      )}
      {logs !== null && <pre className={styles.logs} tabIndex={0}>{logs}</pre>}
    </li>
  )
}

function Fact({ name, children }) {
  return <div><dt>{name}</dt><dd>{children}</dd></div>
}

const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

function Versions({ list, disabled, onPick }) {
  const [picked, setPicked] = useState(null)
  if (list.length < 2) return null
  const current = list.find((v) => v.current)
  return (
    <details className={styles.versions}>
      <summary>Versions ({list.length})</summary>
      <ul>
        {list.map((v) => (
          <li key={v.version} data-version={v.version}>
            <span>{day.format(v.createdAt)}</span>
            {v.current ? <b>en service</b> : picked === v.version ? (
              <span className={styles.actions}>
                <button className={styles.primary} disabled={disabled} onClick={() => { setPicked(null); onPick(v.version) }}>Confirmer</button>
                <button className={styles.button} onClick={() => setPicked(null)}>Annuler</button>
              </span>
            ) : (
              <button className={styles.button} disabled={disabled} onClick={() => setPicked(v.version)}>
                {current && v.version < current.version ? 'Revenir à celle-ci' : 'Passer à celle-ci'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}
