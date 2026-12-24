'use client'
import { useState } from 'react'
import { getDefaults, object, optional, string } from 'valibot'

// Lit une réponse streamée, comme le ferait un vrai chatbot.
export default function Chat() {
  const [text, setText] = useState('')
  const [chunks, setChunks] = useState(0)

  async function ask() {
    setText('')
    setChunks(0)
    const res = await fetch('/chatbot/api/stream')
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      setText((t) => t + r.value)
      setChunks((c) => c + 1)
    }
  }

  return (
    <div>
      <button id="ask" onClick={ask}>
        Demander
      </button>
      <p id="answer">{text}</p>
      <p>lib:{getDefaults(object({ a: optional(string(), 'v1.0') })).a}</p>
      <small id="chunks">{chunks}</small>
    </div>
  )
}
