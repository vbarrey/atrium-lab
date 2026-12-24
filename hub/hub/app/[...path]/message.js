'use client'

export default function Message({ state }) {
  return (
    <div>
      <p id="t">{state === 'outdated' ? 'MODULE À METTRE À JOUR' : 'MODULE INDISPONIBLE'}</p>
      <button onClick={() => location.reload()}>Réessayer</button>
    </div>
  )
}
