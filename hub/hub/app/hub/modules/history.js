'use client'
import { useEffect, useState } from 'react'
import styles from './modules.module.css'

const number = new Intl.NumberFormat('fr-FR')
const RANGES = [
  { id: 'hour', label: '1 h', text: 'en une heure' },
  { id: 'day', label: '24 h', text: 'en 24 heures', days: 1, count: 24 },
  { id: 'month', label: '30 j', text: 'en 30 jours', days: 30, count: 30 },
  { id: 'year', label: '1 an', text: 'en un an', days: 366, count: 12 },
]

// Découpe la période en barres, dans le fuseau de l'utilisateur.
function slots({ id, count }, now) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now)
    const back = count - 1 - i
    if (id === 'day') d.setMinutes(0, 0, 0), d.setHours(d.getHours() - back)
    if (id === 'month') d.setHours(0, 0, 0, 0), d.setDate(d.getDate() - back)
    if (id === 'year') d.setHours(0, 0, 0, 0), d.setDate(1), d.setMonth(d.getMonth() - back)
    return d.getTime()
  })
}

const FORMAT = {
  day: { hour: '2-digit', minute: '2-digit' },
  month: { day: 'numeric', month: 'short' },
  year: { month: 'long' },
}

export default function History({ id, live, now, ago }) {
  const [range, setRange] = useState(RANGES[0])
  const [hours, setHours] = useState(null)

  useEffect(() => {
    if (!range.days) return
    let active = true
    setHours(null)
    fetch(`/hub/modules/history?id=${id}&days=${range.days}`)
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .then((list) => active && setHours(list))
    return () => {
      active = false
    }
  }, [id, range])

  let bars, requests, errors, average
  if (!range.days) {
    bars = live.perMinute.map((n) => ({ n }))
    ;({ requests, errors, average } = live)
  } else {
    const starts = slots(range, now)
    const format = new Intl.DateTimeFormat('fr-FR', FORMAT[range.id])
    bars = starts.map((t) => ({ n: 0, title: format.format(t) }))
    requests = errors = 0
    let duration = 0
    for (const h of hours ?? []) {
      const slot = starts.findLastIndex((t) => t <= h.hour * 3600e3)
      if (slot < 0) continue
      bars[slot].n += h.requests
      requests += h.requests
      errors += h.errors
      duration += h.duration
    }
    average = requests ? Math.round(duration / requests) : null
  }
  const max = Math.max(4, ...bars.map((b) => b.n))
  const loading = range.days && !hours

  return (
    <figure className={styles.activity}>
      <div className={styles.ranges} role="group" aria-label="Période">
        {RANGES.map((r) => (
          <button key={r.id} aria-pressed={r === range} onClick={() => setRange(r)}>{r.label}</button>
        ))}
      </div>
      <div className={styles.bars} role="img" aria-label={`${requests} requêtes ${range.text}`}>
        {bars.map((b, i) => (
          <i key={i} title={b.title && `${b.title} : ${number.format(b.n)}`} style={{ height: b.n ? `${Math.max(8, (b.n / max) * 100)}%` : 0 }} />
        ))}
      </div>
      <figcaption>
        {loading ? 'Chargement…' : requests === 0 ? `Aucune requête ${range.text}` : (
          <>
            <b>{number.format(requests)}</b> {requests > 1 ? 'requêtes' : 'requête'} {range.text}, {average} ms en moyenne
            {errors > 0 && <strong>, {number.format(errors)} en erreur</strong>}.
            {live.last && ` Dernière il y a ${ago(now - live.last)}.`}
          </>
        )}
      </figcaption>
    </figure>
  )
}
