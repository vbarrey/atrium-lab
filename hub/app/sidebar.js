'use client'
import Link from 'next/link'
import {useState} from 'react'
export default function Sidebar(){ const [n,s]=useState(0)
 return <nav><b>SIDEBAR HUB</b> <button id="side" onClick={()=>s(n+1)}>side:{n}</button> <Link id="home" href="/">home</Link> <Link id="pricing" href="/pricing">pricing</Link></nav>}
