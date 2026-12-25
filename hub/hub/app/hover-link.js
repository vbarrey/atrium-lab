'use client'
import Link from 'next/link'
import { useRef, useState } from 'react'

// À l'affichage, Next précharge seulement l'écran d'attente du module. Au survol
// (ou au premier contact du doigt), on demande la page entière : au clic, elle est
// souvent déjà là.
export default function HoverLink(props) {
  const [hovered, setHovered] = useState(false)
  const timer = useRef(null)
  const hover = () => setHovered(true)
  // Un court délai, pour ne pas tout charger en traversant la sidebar.
  const enter = () => {
    timer.current = setTimeout(hover, 80)
  }
  const leave = () => {
    clearTimeout(timer.current)
    setHovered(false)
  }
  return (
    <Link
      {...props}
      prefetch={hovered ? true : null}
      onPointerEnter={enter}
      onTouchStart={hover}
      onFocus={hover}
      onPointerLeave={leave}
    />
  )
}
