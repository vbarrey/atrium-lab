import Link from 'next/link'

export default function Page() {
  return (
    <div>
      <h1 id="t">HISTORIQUE CHATBOT</h1>
      <Link id="c-home" href="/chatbot">
        discussion
      </Link>
      <div style={{ height: 3000 }} />
      <Link id="c-item" href="/pricing/item/2">
        voir item 2
      </Link>
    </div>
  )
}
