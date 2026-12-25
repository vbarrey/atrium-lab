'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fail } from '../actions'
import { useCrash } from '../provider'

function Broken({ when }) {
  if (when === 'render') throw new Error('panne au rendu')
  useEffect(() => {
    if (when === 'effect') throw new Error('panne dans un effet')
  }, [when])
  return null
}

// Chaque bouton casse le module d'une façon différente, pour les tests.
export default function Crashes() {
  const [when, setWhen] = useState(null)
  const [clicks, setClicks] = useState(0)
  const crashLayout = useCrash()
  return (
    <p>
      <Broken when={when} />
      <button id="alive" onClick={() => setClicks(clicks + 1)}>vivant:{clicks}</button>
      <button id="e-event" onClick={() => { throw new Error('panne au clic') }}>clic</button>
      <button id="e-promise" onClick={() => { Promise.reject(new Error('panne de promesse')) }}>promesse</button>
      <button id="e-render" onClick={() => setWhen('render')}>rendu</button>
      <button id="e-effect" onClick={() => setWhen('effect')}>effet</button>
      <button id="e-layout" onClick={() => crashLayout(true)}>layout</button>
      <button id="e-action" onClick={() => fail()}>Server Action</button>
      <Link id="e-server" href="/pricing/erreur/serveur" prefetch={false}>page serveur</Link>
    </p>
  )
}
