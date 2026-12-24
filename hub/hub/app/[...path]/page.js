'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { CONTRACT } from '../../../atrium/version.mjs'

// Chargement direct d'une URL de module (F5, lien partagé) : le hub répond avec
// sa sidebar, puis va chercher le contenu du module.
export default function Shell() {
  const router = useRouter()
  const [error, setError] = useState(null)

  useEffect(() => {
    const url = location.pathname + location.search
    fetch(url, { method: 'HEAD', headers: { rsc: '1' } })
      .then((res) => {
        const contract = res.headers.get('x-nextjs-deployment-id')
        if (res.status >= 500) setError('MODULE INDISPONIBLE')
        // Sans ce contrôle, la page se rechargerait en boucle.
        else if (contract !== CONTRACT) setError('MODULE À METTRE À JOUR')
        else router.replace(url + location.hash, { scroll: false })
      })
      .catch(() => setError('MODULE INDISPONIBLE'))
  }, [router])

  return <p id="t">{error ?? 'SKELETON'}</p>
}
