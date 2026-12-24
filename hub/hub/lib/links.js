// Adresse d'un module externe, à partir de celle du hub (localhost:8080, atrium.exemple.fr).
export function externalUrl({ id, external, publicPort }, host) {
  if (external === 'port') return `//${host.replace(/:\d+$/, '')}:${publicPort}/`
  if (external === 'subdomain') return `//${id}.${host}/`
  return `/${id}/`
}
