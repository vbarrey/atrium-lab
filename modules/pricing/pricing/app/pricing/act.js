'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { bump, hello } from './actions'

export default function Act() {
  const router = useRouter()
  const [result, setResult] = useState('-')
  return (
    <p>
      <button id="act" onClick={async () => setResult(await hello())}>act:{result}</button>
      <button id="bump" onClick={() => bump()}>revalidatePath</button>
      <button id="refresh" onClick={() => router.refresh()}>router.refresh</button>
    </p>
  )
}
