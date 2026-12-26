import Link from 'next/link'
import Provider from './provider'
import './pricing.css'

export default function Layout({ children }) {
  return (
    <Provider>
      <p>
        <Link id="p-home" href="/pricing">
          liste
        </Link>{' '}
        <Link id="p-1" href="/pricing/item/1">
          item1
        </Link>{' '}
        <Link id="p-2" href="/pricing/item/2?tab=prix">
          item2
        </Link>{' '}
        <Link id="p-old" href="/pricing/ancien">
          redirigé
        </Link>{' '}
        <Link id="p-chat" href="/chatbot/historique">
          vers chatbot
        </Link>{' '}
        <Link id="p-lent" href="/pricing/lent">lente</Link>{' '}
        <Link id="p-404" href="/pricing/item/404">
          404
        </Link>{' '}
        <Link id="p-err" href="/pricing/erreur">erreurs</Link>
      </p>
      {children}
    </Provider>
  )
}
