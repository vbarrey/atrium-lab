// Adresse d'une app existante. Le sous-domaine part de l'adresse actuelle du hub :
// localhost:8080 donne wiki.localhost:8080, atrium.exemple.fr donne wiki.atrium.exemple.fr.
export const externalUrl = ({ id, external }, host) => (external === 'subdomain' ? `//${id}.${host}/` : `/${id}/`)
