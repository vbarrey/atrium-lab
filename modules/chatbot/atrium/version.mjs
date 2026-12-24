// Versions communes au hub et à tous les modules. À changer partout ensemble.
export const NEXT = '16.5.3'
export const REACT = '19.2.3'

// Sert de deploymentId : deux apps au contrat différent ne se mélangent pas.
export const CONTRACT = `atrium-next${NEXT}-react${REACT}`.replaceAll('.', '-')
