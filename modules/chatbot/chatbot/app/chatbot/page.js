import Badge from '../../components/badge'
import Chat from './chat'

export const dynamic = 'force-dynamic'

export default function Page() {
  return (
    <div>
      <h1 id="t">MODULE CHATBOT</h1>
      <Badge />
      <Chat />
    </div>
  )
}
