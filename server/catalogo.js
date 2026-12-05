// Catálogo da mercadologia do Bengala (preço, estoque e setor reais da loja), servido SÓ para
// quem está logado num login do Bengala. Antes ele ia dentro do JavaScript do site (qualquer
// pessoa baixava); agora fica no servidor e o app pede GET /api/catalogo depois do login.
// Usado pela função da Vercel (api/catalogo.js) e pelo servidor do PC da loja (vite.config.js).
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const MERCADO_DO_CATALOGO = 'bengala'
const ARQUIVO = path.join(process.cwd(), 'src', 'data', 'catalogoMercadologiaBengala.json')

let conteudo = null
async function lerCatalogo() {
  if (!conteudo) conteudo = await readFile(ARQUIVO, 'utf8')
  return conteudo
}

const supabaseUrl = () => (process.env.CLAW_SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '')
const supabaseAnon = () => process.env.CLAW_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''

// Confere o login no Supabase e o mercado do perfil (lido com o próprio token: as regras por
// mercado deixam cada login ler o próprio perfil). Devolve { status, erro } ou { ok: true }.
async function conferirLogin(autorizacao) {
  const url = supabaseUrl()
  const anon = supabaseAnon()
  // Sem nuvem configurada: só vale no PC da loja (modo sem nuvem), nunca na internet.
  if (!url || !anon) return process.env.VERCEL ? { status: 503, erro: 'Servidor sem Supabase configurado.' } : { ok: true }
  if (!/^Bearer \S+$/.test(autorizacao || '')) return { status: 401, erro: 'Entre no app para ver o catálogo.' }
  const headers = { apikey: anon, Authorization: autorizacao }
  const r = await fetch(`${url}/auth/v1/user`, { headers, signal: AbortSignal.timeout(8000) })
  if (!r.ok) return { status: 401, erro: 'Login vencido. Entre de novo.' }
  const usuario = await r.json().catch(() => null)
  if (!usuario?.id) return { status: 401, erro: 'Login vencido. Entre de novo.' }
  const p = await fetch(`${url}/rest/v1/cm_perfis?id=eq.${encodeURIComponent(usuario.id)}&select=mercado_id`, { headers, signal: AbortSignal.timeout(8000) })
  const perfis = p.ok ? await p.json().catch(() => []) : []
  if (perfis?.[0]?.mercado_id !== MERCADO_DO_CATALOGO) return { status: 403, erro: 'Este catálogo é de outro mercado.' }
  return { ok: true }
}

// Responde o pedido (req/res do Node, iguais na Vercel e no servidor do Vite).
export async function responderCatalogo(req, res) {
  const enviar = (status, corpo) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    // dado da loja: nunca em cache público (CDN) nem compartilhado
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Vary', 'Authorization')
    res.end(corpo)
  }
  if (req.method !== 'GET') return enviar(405, JSON.stringify({ erro: 'Use GET.' }))
  let login
  try { login = await conferirLogin(req.headers.authorization) } catch (_) { return enviar(503, JSON.stringify({ erro: 'Não foi possível conferir o login agora.' })) }
  if (!login.ok) return enviar(login.status, JSON.stringify({ erro: login.erro }))
  try {
    return enviar(200, await lerCatalogo())
  } catch (_) {
    return enviar(500, JSON.stringify({ erro: 'Catálogo indisponível.' }))
  }
}

export const middlewareCatalogo = (req, res) => { responderCatalogo(req, res) }
