// Au F5, le contenu du module attendait que le JS du hub soit chargé et que React
// démarre. Ce script, placé dans les premiers octets de la page, le demande tout de
// suite ; le routeur de Next reçoit ensuite cette réponse au lieu d'en refaire une.
// En cas de doute (autre adresse, erreur), la requête normale part comme avant.
function headStart() {
  const page = location.pathname + location.search
  const original = window.fetch
  const headers = { rsc: '1' }
  const early = original(page + (location.search ? '&' : '?') + '_rsc', { headers })
  // La réponse cite les fichiers JS et CSS du module : autant les demander sans attendre.
  const seen = new Set()
  early
    .then(async (res) => {
      if (!res.ok) return
      const reader = res.clone().body.pipeThrough(new TextDecoderStream()).getReader()
      let text = ''
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        text += part.value
        for (const [href, type] of text.matchAll(/\/[a-z0-9-]+-static\/_next\/static\/[^"\\]+?\.(js|css)(?:\?[^"\\]*)?(?=["\\])/g)) {
          if (seen.has(href)) continue
          seen.add(href)
          const link = document.createElement('link')
          Object.assign(link, { rel: 'preload', as: type === 'js' ? 'script' : 'style', href })
          document.head.append(link)
        }
      }
    })
    .catch(() => {})
  const restore = () => {
    if (window.fetch === patched) window.fetch = original
  }
  function patched(input, init) {
    const url = new URL(input.url ?? input, location.href)
    const sent = new Headers(init?.headers ?? input.headers)
    url.searchParams.delete('_rsc')
    const mine =
      url.pathname + url.search === page &&
      (init?.method ?? 'GET') === 'GET' &&
      sent.get('rsc') === '1' &&
      !sent.has('next-router-prefetch')
    if (!mine) return original(input, init)
    restore()
    return early.then(
      (res) => {
        // Une redirection doit être traitée par le routeur lui-même.
        if (!res.ok || res.redirected) return original(input, init)
        // Le routeur compare l'adresse de la réponse à celle qu'il a demandée.
        return Object.defineProperty(res, 'url', { value: new URL(input.url ?? input, location.href).href })
      },
      () => original(input, init),
    )
  }
  window.fetch = patched
  setTimeout(restore, 10000)
}

export default function HeadStart() {
  if (process.env.NODE_ENV === 'development') return null // sans intérêt en local
  return <script dangerouslySetInnerHTML={{ __html: `(${headStart})()`.replaceAll('</', '<\\/') }} />
}
