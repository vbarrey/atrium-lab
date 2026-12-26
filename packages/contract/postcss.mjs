// Plugin PostCSS : enferme les styles globaux d'une app. Next ne retire jamais le CSS
// d'une page visitée, et `body`, `a` ou `.btn` toucheraient la sidebar et les autres modules.
//
//   // postcss.config.mjs, en dernier dans la liste
//   export default { plugins: { '@atrium-lab/contract/postcss': { name: 'ventes' } } }
//
// Le hub tient à jour l'attribut data-atrium de <html>. Sans hub, il est absent et tout s'applique.
const HOISTED = /^(-\w+-)?keyframes$|^(font-face|property|import|charset|namespace|font-palette-values|counter-style)$/
const ROOTS = /(^|[\s>+~(,])(:root|:host|html|body)(?![\w-])/g

export const scopeOf = (name) =>
  name === 'hub'
    ? '(.atrium-nav, html[data-atrium="hub"])'
    : `(html:is([data-atrium="${name}"], :not([data-atrium]))) to (.atrium-nav)`

export default function atriumCss({ name } = {}) {
  if (!name) throw new Error("Contrat Atrium : donner le nom de l'app au plugin PostCSS ({ name: 'ventes' }).")
  return {
    postcssPlugin: 'atrium-css',
    OnceExit(root, { AtRule, result }) {
      // Les noms de classe des CSS modules sont déjà uniques.
      if (/\.module\.\w+$/.test(result.opts.from ?? '')) return
      if (root.first?.type === 'comment' && root.first.text.startsWith('atrium: global')) return

      // Une animation ne peut pas être enfermée : on lui donne un nom unique.
      const renamed = new Map()
      root.walkAtRules(/keyframes$/, (rule) => {
        const own = `${rule.params}-${name}`
        renamed.set(rule.params, own)
        rule.params = own
      })
      if (renamed.size) {
        root.walkDecls(/^(-\w+-)?animation(-name)?$|^--.*animat/, (decl) => {
          decl.value = decl.value.replace(/[\w-]+/g, (word) => renamed.get(word) ?? word)
        })
      }
      root.walkAtRules((rule) => {
        if (HOISTED.test(rule.name) && rule.parent !== root) root.append(rule.remove())
      })
      // La sidebar n'est pas <html> : ses variables et sa police se posent sur elle.
      // Ailleurs, sans « :scope », une règle ne s'appliquerait qu'à l'intérieur de <html>.
      root.walkRules((rule) => {
        if (/keyframes$/.test(rule.parent.name ?? '')) return
        rule.selector = rule.selector.replace(ROOTS, (match, before, tag) =>
          name === 'hub' ? `${before}:scope` : /html|:root/.test(tag) ? `${before}${tag}:scope` : match)
      })

      let scope
      for (const node of [...root.nodes]) {
        const free = node.type === 'comment' || (node.type === 'atrule' && (HOISTED.test(node.name) || (node.name === 'layer' && !node.nodes)))
        if (free) { scope = null; continue }
        if (!scope) {
          scope = new AtRule({ name: 'scope', params: scopeOf(name), nodes: [] })
          node.before(scope)
        }
        scope.append(node.remove())
      }
    },
  }
}
atriumCss.postcss = true
