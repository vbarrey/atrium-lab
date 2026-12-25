'use client'
import { useEffect } from 'react'
import { report } from '../lib/report'
import Message from './[...path]/message'

// Une page qui plante, dans le hub ou dans n'importe quel module. Le message
// prend la place de la page, la sidebar et les autres modules restent en place.
export default function Failed({ error, retry }) {
  useEffect(() => report(error, { fatal: true }), [error])
  return <Message state="crashed" code={error?.digest} retry={retry} />
}
