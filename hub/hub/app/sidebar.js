'use client'
import Link from 'next/link'
import HoverLink from './hover-link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { string } from 'valibot'
import { externalUrl } from '../lib/links'

const BADGES = { down: 'indisponible', outdated: 'à mettre à jour' }

// Tient à jour la liste des modules, et repère ceux redéployés depuis que cet
// onglet est ouvert : leur ancien code est peut-être encore en mémoire.
function useModules(initial, pathname) {
  const [modules, setModules] = useState(initial)
  const builds = useRef(new Map())
  const [updated, setUpdated] = useState(() => new Set())

  useEffect(() => {
    let active = true
    async function refresh() {
      if (document.hidden) return
      const res = await fetch('/hub/status').catch(() => null)
      if (!active || !res?.ok) return
      const next = await res.json()
      if (!active) return
      setModules(next)
      for (const { id, build } of next) {
        if (!build) continue
        if (!builds.current.has(id)) builds.current.set(id, build)
        else if (builds.current.get(id) !== build) setUpdated((set) => new Set(set).add(id))
      }
    }
    refresh()
    const timer = setInterval(refresh, 10000)
    document.addEventListener('visibilitychange', refresh)
    addEventListener('atrium:modules', refresh) // après une action de la page Modules
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      removeEventListener('atrium:modules', refresh)
    }
  }, [pathname])

  return { modules, updated }
}

export default function Sidebar({ initial, host }) {
  const pathname = usePathname()
  const active = pathname.split('/')[1] || 'home'
  const { modules, updated } = useModules(initial, pathname)
  const [n, setN] = useState(0)
  const current = modules.find((m) => m.id === active)

  return (
    <nav className="atrium-nav" data-lib={typeof string}>
      <b>SIDEBAR HUB</b>
      <button id="side" onClick={() => setN(n + 1)}>side:{n}</button>
      <Link id="nav-home" href="/">Accueil</Link>
      {/* Les modules éteints volontairement n'apparaissent pas, ceux en panne sont grisés. */}
      {modules.filter((m) => m.state !== 'stopped').map((m) => {
        const badge = BADGES[m.state] ?? (m.beta && 'bêta')
        const content = <>{m.label} {badge && <small>{badge}</small>}</>
        const props = { id: `nav-${m.id}`, 'data-state': m.state }
        if (m.state !== 'ok') return <span key={m.id} {...props} aria-disabled="true">{content}</span>
        // Module externe : il garde sa propre page, dans un nouvel onglet.
        if (m.external) return <a key={m.id} {...props} href={externalUrl(m, host)} target="_blank" rel="noopener">{content}<span aria-label="(nouvel onglet)">↗</span></a>
        // Module redéployé : un chargement complet évite de mélanger deux versions.
        if (updated.has(m.id)) return <a key={m.id} {...props} href={`/${m.id}`}>{content}</a>
        return <HoverLink key={m.id} {...props} href={`/${m.id}`}>{content}</HoverLink>
      })}
      <Link id="nav-modules" href="/hub/modules">Gérer</Link>
      <span id="active">actif:{active}</span>
      {current && updated.has(active) && (
        <p className="atrium-update" role="status">
          {current.label} a été mis à jour.{' '}
          <button id="reload" onClick={() => location.reload()}>Recharger</button>
        </p>
      )}
    </nav>
  )
}
