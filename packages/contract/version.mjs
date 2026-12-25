// Versions partagées dans le navigateur. Les changer avec `npm run bump-next`.
export const NEXT = '16.5.3'
export const REACT = '19.2.3'
export const FRAME = '1.1.0'

// Sert de deploymentId : deux apps au contrat différent ne se mélangent pas.
// La version de ce package n'en fait pas partie : un correctif ici n'oblige pas
// à redéployer tous les modules.
export const CONTRACT = `next${NEXT}-react${REACT}-frame${FRAME}`.replaceAll('.', '-')
