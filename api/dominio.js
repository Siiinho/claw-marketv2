// Domínio personalizado dos mercados (função da Vercel em /api/dominio).
//
// GET  ?acao=ping                 -> { ok, host }. Público e sem dado nenhum: serve para conferir se
//                                    um subdomínio qualquer (*.<base>) já chega na Vercel com HTTPS.
// POST ?acao=status               -> domínio base, se está ligado e quantos mercados estão pending/active.
// POST ?acao=ativar               -> confere o wildcard (DNS + certificado + Vercel) num subdomínio
//                                    aleatório e, se der certo, liga o domínio e ativa os pendentes.
// POST ?acao=desativar            -> desliga tudo (todos voltam a usar só #/<slug>). Não apaga nada.
// Os POST exigem Authorization: Bearer <CLAWMARKET_ADMIN_TOKEN> (segredo só na Vercel).
//
// Variáveis na Vercel: VITE_DOMINIO_BASE (ex.: clawmarket.com.br), CLAWMARKET_ADMIN_TOKEN,
// SUPABASE_SERVICE_ROLE_KEY e a VITE_SUPABASE_URL que já existe.
import crypto from 'node:crypto'
import { normalizarDominioBase } from '../src/lib/dominio.js'

const env = (k) => process.env[k] || ''
const SUPA = () => env('SUPABASE_URL') || env('VITE_SUPABASE_URL')
const SERV = () => env('SUPABASE_SERVICE_ROLE_KEY')

async function rpc(nome, corpo = {}) {
  const r = await fetch(`${SUPA()}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: SERV(), Authorization: `Bearer ${SERV()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  if (!r.ok) throw new Error(`banco ${r.status}`)
  return r.json().catch(() => null)
}

export function tokenConfere(cabecalho, segredo) {
  const dado = String(cabecalho || '').replace(/^Bearer\s+/i, '')
  if (!segredo || segredo.length < 24 || !dado) return false
  const a = crypto.createHash('sha256').update(dado).digest()
  const b = crypto.createHash('sha256').update(segredo).digest()
  return crypto.timingSafeEqual(a, b)
}

// Um subdomínio que ninguém usa precisa responder pela Vercel com HTTPS válido: prova que o DNS
// wildcard e o certificado *.<base> estão certos antes de ligar o domínio para os mercados.
export async function conferirWildcard(base, f = fetch) {
  const teste = `verifica-${crypto.randomBytes(4).toString('hex')}.${base}`
  try {
    const r = await f(`https://${teste}/api/dominio?acao=ping`, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
    const j = await r.json().catch(() => null)
    return r.ok && j?.ok && j.host === teste ? { ok: true, teste } : { ok: false, teste, motivo: `resposta inesperada (${r.status})` }
  } catch (e) {
    return { ok: false, teste, motivo: `não abriu: ${e?.cause?.code || e?.message || 'erro'} (DNS ou certificado ainda não prontos)` }
  }
}

export default async function handler(req, res) {
  const acao = String(req.query?.acao || '')
  if (acao === 'ping') {
    res.setHeader('cache-control', 'no-store')
    return res.status(200).json({ ok: true, host: String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '') })
  }
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' })
  if (!tokenConfere(req.headers.authorization, env('CLAWMARKET_ADMIN_TOKEN'))) return res.status(401).json({ erro: 'Sem permissão.' })
  if (!SUPA() || !SERV()) return res.status(500).json({ erro: 'Falta SUPABASE_SERVICE_ROLE_KEY ou VITE_SUPABASE_URL na Vercel.' })
  const base = normalizarDominioBase(env('VITE_DOMINIO_BASE'))
  try {
    if (acao === 'status') return res.status(200).json({ base: base || null, ...(await rpc('cm_dominio_resumo')) })
    if (acao === 'desativar') return res.status(200).json({ ok: true, ...(await rpc('cm_desativar_dominios')) })
    if (acao === 'ativar') {
      if (!base) return res.status(400).json({ erro: 'Coloque VITE_DOMINIO_BASE na Vercel (ex.: clawmarket.com.br) e faça Redeploy.' })
      const conferido = await conferirWildcard(base)
      if (!conferido.ok) {
        console.warn('[dominio] wildcard ainda não responde', conferido)
        return res.status(409).json({ erro: 'O domínio ainda não responde pela Vercel. Nada foi ativado.', ...conferido })
      }
      const r = await rpc('cm_ativar_dominios', { p_base: base })
      return res.status(200).json({ ok: true, base, ...r })
    }
    return res.status(400).json({ erro: 'Ação inválida.' })
  } catch (e) {
    console.error('[dominio]', e?.message)
    return res.status(502).json({ erro: 'Não deu para falar com o banco agora.' })
  }
}
