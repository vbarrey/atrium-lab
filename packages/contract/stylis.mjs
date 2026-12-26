// Pour les librairies qui créent leurs styles en JavaScript (Emotion donc MUI,
// styled-components) : le plugin PostCSS ne les voit pas. Leurs classes sont uniques,
// seuls les styles globaux (html, body, a, *...) sont à enfermer.
//
//   <AppRouterCacheProvider options={{ stylisPlugins: [atriumStylis('stock')] }}>
export function atriumStylis(name) {
  const where = `:where(html:is([data-atrium="${name}"], :not([data-atrium])))`
  const enclose = (selector) => {
    if (/\.[\w-]+/.test(selector)) return selector
    const root = selector.match(/^(html|:root)(.*)$/s)
    if (root) return `${root[1]}:is([data-atrium="${name}"], :not([data-atrium]))${root[2]}`
    const [, base, pseudo] = selector.match(/^(.*?)(::[\w-]+(?:\(.*\))?)?$/s)
    return `${where} ${base || '*'}:not(:where(.atrium-nav, .atrium-nav *))${pseudo ?? ''}`
  }
  return function atriumScope(element) {
    if (element.type !== 'rule' || !Array.isArray(element.props) || /keyframes/.test(element.parent?.type ?? '') || element.root?.type === '@keyframes') return
    element.props = element.props.map(enclose)
  }
}
