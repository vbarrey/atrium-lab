'use client'
import { useParams, useSearchParams } from 'next/navigation'
import { email, pipe, safeParse, string } from 'valibot'
import { useCart } from '../../provider'

export default function Details() {
  // `email` n'est pas utilisé par le hub, qui a déjà chargé la même librairie.
  const valid = safeParse(pipe(string(), email()), 'a@b.fr').success
  return (
    <p>
      param:{useParams().id} tab:{useSearchParams().get('tab') ?? '-'} ctx:
      {useCart()} lib:{String(valid)}
    </p>
  )
}
