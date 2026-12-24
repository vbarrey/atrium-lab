'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

// Chargement direct d'une URL de module (F5, lien partagé) : le hub répond avec
// sa sidebar, puis va chercher le contenu du module.
export default function Shell() {
  const router = useRouter()
  const [error, setError] = useState(null)

  useEffect(() => {
    const url = location.pathname + location.search
    fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (res.status < 500)
          router.replace(url + location.hash, { scroll: false })
        else setError('MODULE INDISPONIBLE')
      })
      .catch(() => setError('MODULE INDISPONIBLE'))
  }, [router])

  return <p id="t">{error ?? 'SKELETON'}</p>
}
