export const dynamic = 'force-dynamic'

export async function GET() {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      for (const word of ['Bonjour ', 'depuis ', 'le ', 'chatbot']) {
        controller.enqueue(encoder.encode(word))
        await new Promise((r) => setTimeout(r, 150))
      }
      controller.close()
    },
  })
  return new Response(stream, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}
