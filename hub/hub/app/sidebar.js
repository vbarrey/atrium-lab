'use client'
import clsx from 'clsx'
import dayjs from 'dayjs'
import 'dayjs/locale/fr'
import { ChevronsUpDown, ExternalLink, House, LayoutGrid, Menu, Settings2 } from 'lucide-react'
import Link from 'next/link'
import { DropdownMenu } from 'radix-ui'
import HoverLink from './hover-link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useState } from 'react'
import { string } from 'valibot'
import { externalUrl } from '../lib/links'
import { builds } from '../lib/report'

const BADGES = { down: 'indisponible', outdated: 'à mettre à jour' }

// Tient à jour la liste des modules, et repère ceux redéployés depuis que cet
// onglet est ouvert : leur ancien code est peut-être encore en mémoire.
function useModules(initial, pathname) {
  const [modules, setModules] = useState(initial)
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
        if (!builds.has(id)) builds.set(id, build)
        else if (builds.get(id) !== build) setUpdated((set) => new Set(set).add(id))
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

const ITEM = 'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-accent'
const badge = 'ml-auto rounded-full border border-border px-2 py-0.5 text-xs font-normal text-muted'

function Letter({ children }) {
  return <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-md bg-accent text-xs font-semibold text-primary">{children}</span>
}

export default function Sidebar({ initial, host }) {
  const pathname = usePathname()
  const active = pathname.split('/')[1] || 'home'
  const { modules, updated } = useModules(initial, pathname)
  const [n, setN] = useState(0)
  const [open, setOpen] = useState(false)
  const [portal, setPortal] = useState(null)
  const current = modules.find((m) => m.id === active)
  const state = (on) => ({ className: clsx(ITEM, on && 'bg-accent text-primary'), 'aria-current': on ? 'page' : undefined })
  useEffect(() => setOpen(false), [pathname])
  // Les styles de chaque module ne s'appliquent que lorsqu'il est affiché.
  useLayoutEffect(() => {
    const { documentElement: html, body } = document
    const owner = pathname.split('/')[1] || 'hub'
    if (html.dataset.atrium === owner) return
    html.dataset.atrium = owner
    // Une fenêtre restée ouverte dans le module précédent peut avoir bloqué le défilement.
    body.removeAttribute('style')
    body.removeAttribute('class')
  }, [pathname])

  return (
    <nav className="atrium-nav" data-lib={typeof string} aria-label="Modules">
      <div className="flex items-center justify-between border-b border-border bg-background p-3 md:hidden">
        <span className="font-semibold">Atrium</span>
        <button id="menu" aria-expanded={open} aria-controls="atrium-menu" aria-label="Menu" onClick={() => setOpen(!open)} className="flex size-11 items-center justify-center rounded-md hover:bg-accent">
          <Menu className="size-5" />
        </button>
      </div>
      <div id="atrium-menu" className={clsx(open ? 'flex' : 'hidden', 'flex-col border-r border-border bg-background md:fixed md:inset-y-0 md:left-0 md:flex md:w-64')}>
        <div className="hidden items-center gap-3 p-4 md:flex">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"><LayoutGrid className="size-4" /></span>
          <span className="font-semibold">Atrium</span>
        </div>
        <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          <Link id="nav-home" href="/" {...state(active === 'home')}><House className="size-4" />Accueil</Link>
          <p className="px-3 pt-4 pb-1 text-xs font-medium text-muted">Modules</p>
          {/* Les modules éteints volontairement n'apparaissent pas, ceux en panne sont grisés. */}
          {modules.filter((m) => m.state !== 'stopped').map((m) => {
            const text = BADGES[m.state] ?? (m.beta && 'bêta')
            const content = <><Letter>{m.label[0]}</Letter>{m.label} {text && <small className={badge}>{text}</small>}</>
            const props = { id: `nav-${m.id}`, 'data-state': m.state, ...state(m.id === active) }
            if (m.state !== 'ok') return <span key={m.id} {...props} className={clsx(ITEM, 'cursor-not-allowed opacity-50')} aria-disabled="true">{content}</span>
            // Module externe : il garde sa propre page, dans un nouvel onglet.
            if (m.external) return <a key={m.id} {...props} href={externalUrl(m, host)} target="_blank" rel="noopener">{content}<ExternalLink className="ml-auto size-4" aria-label="(nouvel onglet)" /></a>
            // Module redéployé : un chargement complet évite de mélanger deux versions.
            if (updated.has(m.id)) return <a key={m.id} {...props} href={`/${m.id}`}>{content}</a>
            return <HoverLink key={m.id} {...props} href={`/${m.id}`}>{content}</HoverLink>
          })}
        </div>
        {current && updated.has(active) && (
          <p className="m-3 rounded-md border border-border p-3 text-sm" role="status">
            {current.label} a été mis à jour.{' '}
            <button id="reload" className="font-medium text-primary underline" onClick={() => location.reload()}>Recharger</button>
          </p>
        )}
        <div className="flex flex-col gap-1 border-t border-border p-3">
          <Link id="nav-modules" href="/hub/modules" {...state(active === 'hub')}><Settings2 className="size-4" />Gérer</Link>
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger id="account" className={ITEM}>
              <Letter>V</Letter>Mon compte<ChevronsUpDown className="ml-auto size-4 text-muted" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal container={portal}>
              <DropdownMenu.Content side="top" align="start" sideOffset={6} className="z-50 w-56 rounded-md border border-border bg-background p-1 shadow-lg">
                <DropdownMenu.Label className="px-3 py-2 text-xs text-muted" suppressHydrationWarning>{dayjs().locale('fr').format('dddd D MMMM')}</DropdownMenu.Label>
                <DropdownMenu.Item className="rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-accent">Préférences</DropdownMenu.Item>
                <DropdownMenu.Item className="rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-accent">Se déconnecter</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
        {/* Témoins des tests : état conservé et page active. */}
        <p className="flex items-center gap-2 px-4 pb-3 text-xs text-muted">
          <b>SIDEBAR HUB</b>
          <button id="side" onClick={() => setN(n + 1)}>side:{n}</button>
          <span id="active">actif:{active}</span>
        </p>
      </div>
      <div ref={setPortal} />
    </nav>
  )
}
