'use client'
import Link from 'next/link'
import { useState } from 'react'
import modules from '../../modules.json'

export default function Sidebar() {
  const [n, setN] = useState(0)
  return (
    <nav>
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
    </nav>
  )
}
