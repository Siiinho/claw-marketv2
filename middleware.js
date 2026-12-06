// Routing Middleware da Vercel (roda antes de servir o app): domínio personalizado de cada mercado.
// Lógica e explicação em server/dominioHost.js; desenho em docs/DOMINIO-PERSONALIZADO.md.
// Sem VITE_DOMINIO_BASE na Vercel, não faz nada (todo pedido segue como hoje).
import { responderHost } from './server/dominioHost.js'

export const config = {
  // Só páginas (caminhos sem ponto) e o index.html. /api e arquivos estáticos (js, css, fotos)
  // não passam aqui: não têm dado de mercado e assim o custo fica baixo.
  matcher: ['/', '/index.html', '/((?!api/|assets/)[^.]*)'],
}

export default function middleware(request) {
  return responderHost(request, { env: process.env })
}
