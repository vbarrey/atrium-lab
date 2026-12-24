'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
export default function S() {
  const r = useRouter()
  const [down, sd] = useState(false)
  useEffect(() => {
    const u = location.pathname + location.search
    fetch(u, { method: 'HEAD' })
      .then((x) => (x.status < 500 ? r.replace(u) : sd(true)))
      .catch(() => sd(true))
  }, [r])
  return <p id="t">{down ? 'MODULE INDISPONIBLE' : 'SKELETON'}</p>
}
