'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { string } from 'valibot'

export default function Sidebar({ modules }) {
  const [n, setN] = useState(0)
  const active = usePathname().split('/')[1] || 'home'
  return (
    <nav data-lib={typeof string}>
      <b>SIDEBAR HUB</b>{' '}
      <button id="side" onClick={() => setN(n + 1)}>
        side:{n}
      </button>{' '}
      <Link id="nav-home" href="/">
        Accueil
      </Link>{' '}
      {modules.map((m) => (
        <Link key={m.id} id={`nav-${m.id}`} href={`/${m.id}`}>
          {m.label}{' '}
        </Link>
      ))}
      <span id="active">actif:{active}</span>
    </nav>
  )
}
