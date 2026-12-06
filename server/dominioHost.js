// Domínio personalizado no servidor: decide, ANTES de servir o app, o que fazer com o host.
// Usado pelo middleware da Vercel (middleware.js na raiz) e pelos testes (tests/*.test.mjs).
//
//  - host de fora do domínio base (claw-marketv2.vercel.app, prévias, localhost) ou domínio base
//    não configurado (VITE_DOMINIO_BASE vazio): segue normal. O endereço #/<slug> continua igual.
//  - <dominio-base>, www.<base>, app.<base>: segue normal (é o app/painel).
//  - <sub>.<base>: confere no banco (cm_mercado_do_subdominio, que só responde subdomínio ATIVO)
//      achou    -> segue, com o cabeçalho x-clawmarket-mercado (o app trava nesse mercado);
//      não achou/reservado/pendente -> 404 próprio, sem nada de nenhum mercado;
//      banco fora do ar -> 503 "tente de novo" (nunca cai no site de outro mercado).
import { classificarHost, normalizarDominioBase } from '../src/lib/dominio.js'

// Igual ao next() de @vercel/functions: a Vercel continua a requisição normalmente.
export function continuar(headers = {}) {
  const h = new Headers(headers)
  h.set('x-middleware-next', '1')
  return new Response(null, { headers: h })
}

const pagina = (titulo, texto) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${titulo} · ClawMarket</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff8ec;font-family:system-ui,sans-serif;color:#1f2937}
main{max-width:22rem;margin:1.5rem;padding:1.5rem;background:#fff;border-radius:1rem;box-shadow:0 10px 30px rgba(0,0,0,.08);text-align:center}
h1{font-size:1.25rem;margin:0 0 .5rem}p{margin:0;color:#4b5563;font-size:.9rem;line-height:1.4}</style></head>
<body><main><h1>${titulo}</h1><p>${texto}</p></main></body></html>`

export function naoEncontrado() {
  return new Response(pagina('Endereço não encontrado', 'Este jornal de ofertas não existe ou ainda não está no ar. Confira o endereço com o mercado.'), {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  })
}
export function indisponivel() {
  return new Response(pagina('Não deu para abrir agora', 'Confira a internet e tente de novo em instantes.'), {
    status: 503,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '30' },
  })
}

// Pergunta ao banco (chave anon, pública; a função só devolve o id de subdomínio ativo).
// Devolve { id } | null (não existe/inativo) | undefined (sem resposta).
export async function buscarMercado(subdominio, { env, fetch: f = fetch }) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const chave = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY
  if (!url || !chave) return undefined
  try {
    const r = await f(`${url.replace(/\/+$/, '')}/rest/v1/rpc/cm_mercado_do_subdominio`, {
      method: 'POST',
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_subdominio: subdominio }),
    })
    if (!r.ok) return undefined
    const id = await r.json() // a função devolve só o id (texto) ou null
    return typeof id === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(id) ? { id } : null
  } catch (_) {
    return undefined
  }
}

// Cache curto em memória (a mesma instância atende várias requisições): ativo por 60 s, não
// encontrado por 15 s. Ativar/desativar um mercado leva no máximo isso para valer.
const cache = new Map()
export const limparCache = () => cache.clear()
async function mercadoComCache(sub, deps) {
  const agora = (deps.agora || Date.now)()
  const c = cache.get(sub)
  if (c && c.ate > agora) return c.valor
  const valor = await buscarMercado(sub, deps)
  if (valor !== undefined) cache.set(sub, { valor, ate: agora + (valor ? 60000 : 15000) })
  if (cache.size > 5000) cache.clear()
  return valor
}

export async function responderHost(request, deps) {
  const env = deps.env || {}
  const base = normalizarDominioBase(env.VITE_DOMINIO_BASE || env.DOMINIO_BASE)
  if (!base) return continuar()
  const host = request.headers.get('host') || new URL(request.url).host
  const h = classificarHost(host, base)
  if (h.tipo === 'outro' || h.tipo === 'app') return continuar()
  if (h.tipo === 'invalido') return naoEncontrado()
  const mercado = await mercadoComCache(h.subdominio, deps)
  if (mercado === undefined) return indisponivel()
  if (!mercado) return naoEncontrado()
  return continuar({ 'x-clawmarket-mercado': mercado.id })
}
