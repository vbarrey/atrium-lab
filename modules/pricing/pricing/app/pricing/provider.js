'use client'
import { createContext, useContext, useState } from 'react'

const Ctx = createContext(null)
const Crash = createContext(null)
export const useCart = () => useContext(Ctx)
export const useCrash = () => useContext(Crash)

export default function Provider({ children }) {
  const [cart, setCart] = useState(0)
  const [crashed, crash] = useState(false)
  if (crashed) throw new Error('panne du layout')
  return (
    <Crash value={crash}>
      <Ctx value={cart}>
        <button id="cart" onClick={() => setCart(cart + 1)}>
          panier:{cart}
        </button>
        {children}
      </Ctx>
    </Crash>
  )
}
