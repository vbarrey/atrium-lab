// À copier en .pnpmfile.cjs à la racine de chaque app.
// Next déclare des dépendances optionnelles (sass, playwright...). Si une app en
// installe une, pnpm change le chemin de Next, qui n'est alors plus partagé.
module.exports = {
  hooks: {
    readPackage(pkg) {
      if (pkg.name === 'next' || pkg.name === 'styled-jsx') {
        for (const name of Object.keys(pkg.peerDependencies ?? {})) {
          if (name !== 'react' && name !== 'react-dom') {
            delete pkg.peerDependencies[name]
            delete pkg.peerDependenciesMeta?.[name]
          }
        }
      }
      return pkg
    },
  },
}
