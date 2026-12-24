import Frame from '../../atrium/frame'

// Le hub affiche sa barre latérale ici. Ne rien ajouter d'autre : styles et
// providers vont dans le layout du module (app/<module>/layout.js).
export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>
        <Frame>{children}</Frame>
      </body>
    </html>
  )
}
