'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import styles from './c.module.css'
export default function C() {
  const [n, s] = useState(0)
  const [e, se] = useState('no')
  useEffect(() => se('yes'), [])
  return (
    <div>
      <button id="mod" className={styles.b} onClick={() => s(n + 1)}>
        mod:{n}
      </button>
      <span id="eff">{e}</span>
      <Link id="detail" href="/pricing/detail">
        detail
      </Link>
    </div>
  )
}
