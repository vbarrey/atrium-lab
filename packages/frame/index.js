'use client'
import { createElement as h, Fragment, useState } from 'react'

// Certaines actions (router.refresh(), revalidatePath...) redemandent toute la
// page au module, layout racine compris. Comme ce composant est le même partout,
// React le garde en place, et useState conserve la barre fournie par le hub.
export default function Frame({ nav: initialNav, children }) {
  const [nav] = useState(initialNav)
  return h(Fragment, null, nav, h('main', null, children))
}
