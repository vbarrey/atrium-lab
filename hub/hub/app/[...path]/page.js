import { notFound } from 'next/navigation'
import { getModules } from '../../lib/modules'
import Message from './message'
import Shell from './shell'

// Chargement direct d'une URL de module (F5, lien partagé). Le hub connaît déjà
// l'état du module : il répond tout de suite, sans demander au navigateur de vérifier.
export default async function Page({ params }) {
  const { path } = await params
  const target = (await getModules()).find((m) => m.id === path[0])
  if (!target) notFound()
  if (target.state === 'ok') return <Shell />
  return <Message state={target.state} />
}
