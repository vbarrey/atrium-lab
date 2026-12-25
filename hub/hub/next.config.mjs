import { atrium } from '@atrium-lab/contract/config'

export default atrium({
  name: 'hub',
  dir: import.meta.dirname,
  // Garde les trois dernières pages en mémoire : en revenant dans un module, on
  // retrouve son formulaire à moitié rempli. Le navigateur utilise le Next du hub,
  // donc ce réglage ici suffit pour tous les modules.
  cacheComponents: true,
})
