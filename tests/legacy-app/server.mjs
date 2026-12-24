// Une application d'avant Atrium : elle n'en sait rien, et utilise des adresses
// absolues, une connexion par cookie et un WebSocket. BASE la place sous un préfixe,
// RELATIVE lui fait utiliser des adresses relatives.
import { createHash, randomUUID } from 'node:crypto'
import http from 'node:http'

const BASE = process.env.BASE ?? ''
// Chaque exemplaire n'accepte que ses propres sessions.
const SESSION = randomUUID()
const LINKS = process.env.RELATIVE ? '.' : BASE
const script = `
fetch('${LINKS}/api/hello').then(r => r.json()).then(d => document.querySelector('#api').textContent = d.message)
const ws = new WebSocket(new URL('${LINKS}/ws', location.href).href.replace(/^http/, 'ws'))
ws.onmessage = e => document.querySelector('#ws').textContent = e.data`

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x')
  const send = (type, body, headers = {}) => res.writeHead(200, { 'content-type': type, ...headers }).end(body)
  const signedIn = (req.headers.cookie ?? '').split('; ').includes(`session=${SESSION}`)
  if (pathname === `${BASE}/static/app.js`) return send('text/javascript', script)
  if (pathname === `${BASE}/static/app.css`) return send('text/css', 'h1 { color: rgb(120, 0, 120) }')
  if (pathname === `${BASE}/api/hello`) return send('application/json', JSON.stringify({ message: signedIn ? 'API OK' : 'API refusée', host: req.headers.host }))
  if (pathname === `${BASE}/login`) {
    if (req.method === 'POST') return res.writeHead(303, { location: `${BASE}/`, 'set-cookie': `session=${SESSION}; HttpOnly; Path=${BASE || '/'}` }).end()
    return send('text/html', `<form method="post"><h1>Connexion</h1><button>Entrer</button></form>`)
  }
  if (pathname !== `${BASE}/`) return res.writeHead(404).end('introuvable')
  if (!signedIn) return res.writeHead(302, { location: `${BASE}/login` }).end()
  send('text/html; charset=utf-8', `<link rel="stylesheet" href="${LINKS}/static/app.css"><h1>VIEILLE APP</h1><p id="api"></p><p id="ws"></p><p id="cookies">${(req.headers.cookie ?? '').replace(/=[^;]*/g, '')}</p><script src="${LINKS}/static/app.js"></script>`)
})

server.on('upgrade', (req, socket) => {
  if (req.url !== `${BASE}/ws`) return socket.destroy()
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
  const text = Buffer.from('WS OK')
  socket.write(Buffer.concat([Buffer.from([0x81, text.length]), text]))
  socket.on('error', () => {})
})
server.listen(process.env.PORT ?? 80)
process.on('SIGTERM', () => process.exit(0))
