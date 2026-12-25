'use client'
import { useEffect, useState } from 'react'
import { clearErrors } from './actions'
import styles from './modules.module.css'

const number = new Intl.NumberFormat('fr-FR')

// Erreurs JavaScript vues dans les navigateurs depuis 30 jours.
// Le nombre est visible de tous, le détail demande le code admin.
export default function Errors({ id, summary, admin, now, ago, refresh }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState(null)
  const [problem, setProblem] = useState(null)
  const { groups, last } = summary

  useEffect(() => {
    if (!open || !admin) return
    let active = true
    fetch(`/hub/modules/errors?id=${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((next) => active && (setList(next), setProblem(null)), () => active && setProblem('Détail indisponible.'))
    return () => {
      active = false
    }
  }, [id, open, admin, last])

  const title = `${number.format(groups)} ${groups > 1 ? 'erreurs' : 'erreur'} dans les navigateurs`
  if (!admin) return <p className={styles.crashes}><b>{title}</b>, la dernière il y a {ago(now - last)}</p>

  async function clear() {
    const result = await clearErrors(id).catch(() => ({ error: 'Le hub ne répond pas.' }))
    if (result.error) return setProblem(result.error)
    await refresh()
  }

  return (
    <details className={`${styles.versions} ${styles.crashes}`} data-crashes onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {problem && <p role="alert" className={styles.error}>{problem}</p>}
      {!list && !problem && <p>Chargement…</p>}
      {list && (
        <>
          <ul>
            {list.map((e) => (
              <li key={e.key}>
                <div className={styles.crash}>
                  <b>{e.message}</b>
                  <span>
                    {e.fatal ? 'Page plantée' : 'Page restée utilisable'}, {number.format(e.count)} fois, la dernière il y a {ago(now - e.last)}
                  </span>
                  <span>Sur {e.page}{e.build && `, build ${e.build}`}</span>
                  {e.digest && <span>Code {e.digest} : le détail est dans les journaux du module</span>}
                  {e.stack && <details><summary>Emplacement dans le code</summary><pre className={styles.logs} tabIndex={0}>{e.stack}</pre></details>}
                </div>
              </li>
            ))}
          </ul>
          <button className={styles.button} onClick={clear}>Effacer la liste</button>
        </>
      )}
    </details>
  )
}
