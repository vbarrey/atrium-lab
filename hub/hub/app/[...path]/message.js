'use client'

const TEXT = { outdated: 'MODULE À METTRE À JOUR', stopped: 'MODULE ÉTEINT', crashed: 'CETTE PAGE A PLANTÉ' }

export default function Message({ state, code, retry }) {
  return (
    <div role="alert">
      <p id="t">{TEXT[state] ?? 'MODULE INDISPONIBLE'}</p>
      {/* Le détail d'une erreur serveur est dans les journaux du module, sous ce code. */}
      {code && <p>Code : {code}</p>}
      <button id="retry" onClick={() => (retry ? retry() : location.reload())}>Réessayer</button>
    </div>
  )
}
