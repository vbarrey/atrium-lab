'use client'
import { useState } from 'react'

// Cadre commun au hub et aux modules. Certaines actions (router.refresh(),
// revalidatePath...) redemandent toute la page au module, layout racine compris.
// Comme ce composant est le même partout, React le garde en place, et useState
// conserve la barre latérale fournie au départ par le hub.
export default function Frame({ nav: initialNav, children }) {
  const [nav] = useState(initialNav)
  return (
    <>
      {nav}
      <main>{children}</main>
    </>
  )
}
