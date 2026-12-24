'use client'
import { createContext, useContext, useState } from 'react'

const Ctx = createContext(null)
export const useCart = () => useContext(Ctx)

export default function Provider({ children }) {
  const [cart, setCart] = useState(0)
  return (
    <Ctx value={cart}>
      <button id="cart" onClick={() => setCart(cart + 1)}>
        panier:{cart}
      </button>
      {children}
    </Ctx>
  )
}
