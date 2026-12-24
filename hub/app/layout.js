import Sidebar from './sidebar'
export default function L({ children }) {
  return (
    <html>
      <body>
        <Sidebar />
        <main>{children}</main>
      </body>
    </html>
  )
}
