'use client'

const TEXT = { outdated: 'MODULE À METTRE À JOUR', stopped: 'MODULE ÉTEINT' }

export default function Message({ state }) {
  return (
    <div>
      <p id="t">{TEXT[state] ?? 'MODULE INDISPONIBLE'}</p>
      <button onClick={() => location.reload()}>Réessayer</button>
    </div>
  )
}
