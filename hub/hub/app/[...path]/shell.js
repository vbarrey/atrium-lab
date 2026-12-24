'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import Message from './message'

const KEY = 'atrium-shell'

export default function Shell() {
  const router = useRouter()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const url = location.pathname + location.search
    // Si le module ne répond pas, Next recharge la page et on revient ici : au
    // deuxième passage, on affiche le message au lieu de boucler.
    try {
      const [navigation] = performance.getEntriesByType('navigation')
      if (sessionStorage.getItem(KEY) === url && navigation?.type !== 'reload') {
        sessionStorage.removeItem(KEY)
        return setFailed(true)
      }
      sessionStorage.setItem(KEY, url)
    } catch {}
    router.replace(url + location.hash, { scroll: false })
    return () => {
      try {
        sessionStorage.removeItem(KEY)
      } catch {}
    }
  }, [router])

  return failed ? <Message state="down" /> : <p id="t">SKELETON</p>
}
