'use client'
import { useState } from 'react'
import { hello } from './actions'
export default function A() {
  const [r, s] = useState('-')
  return (
    <button
      id="act"
      onClick={async () => {
        try {
          s(await hello())
        } catch (e) {
          s('ERR ' + e.message)
        }
      }}
    >
      act:{r}
    </button>
  )
}
