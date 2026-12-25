'use client'
import { createElement as h, Fragment, useState } from 'react'

// Certaines actions (router.refresh(), revalidatePath...) redemandent toute la
// page au module, layout racine compris. Comme ce composant est le même partout,
// React le garde en place, et useState conserve la barre fournie par le hub.
// Pour children, c'est son emplacement de page que le hub garde : Next y range
// le message d'erreur du hub (app/error.js), que le module n'a pas. Le contenu,
// lui, arrive par le contexte de Next et continue de changer.
export default function Frame({ nav: initialNav, children: initialChildren }) {
  const [nav] = useState(initialNav)
  const [children] = useState(initialChildren)
  return h(Fragment, null, nav, h('main', null, children))
}
