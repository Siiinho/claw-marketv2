// Leads da página de captura /guia-jornal/ (função da Vercel em /api/leads).
//
// POST /api/leads  body JSON { nome, email, mercado, whatsapp?, aceite: true, origem?, site? }
//   1) Confere tudo AQUI no servidor (o navegador só ajuda a pessoa a preencher).
//   2) Grava em cm_leads no Supabase com a SUPABASE_SERVICE_ROLE_KEY (o navegador não lê nem grava a tabela).
//   3) Se BREVO_API_KEY estiver na Vercel, cria/atualiza o contato na Brevo e põe na lista
//      BREVO_LISTA_ID; a automação da Brevo manda o e-mail 1 e a sequência. Sem a chave, o lead
//      fica gravado com brevo_status = 'pendente' e nada é enviado.
//   Se a Brevo falhar, o lead continua gravado e a pessoa recebe o guia na página do mesmo jeito.
//
// Variáveis na Vercel (nunca no código nem no chat): SUPABASE_SERVICE_ROLE_KEY (já existe),
// BREVO_API_KEY e BREVO_LISTA_ID (quando a conta Brevo existir), LEADS_SAL (texto aleatório
// qualquer, para o hash do IP; opcional).
import crypto from 'node:crypto'

const env = (k) => process.env[k] || ''
const SUPA = () => env('SUPABASE_URL') || env('VITE_SUPABASE_URL') || env('NEXT_PUBLIC_SUPABASE_URL')
const SERV = () => env('SUPABASE_SERVICE_ROLE_KEY')

// o texto exato do aceite fica gravado junto com o lead (prova do consentimento, LGPD)
export const ACEITE_TEXTO =
  'Aceito receber o guia e e-mails do ClawMarket sobre o sistema e o teste grátis. Posso cancelar quando quiser pelo link no fim de cada e-mail.'

const MAX_POR_IP_10MIN = 5

const limpar = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

export function validarLead(body) {
  const b = body && typeof body === 'object' ? body : {}
  const nome = limpar(b.nome, 80)
  const email = limpar(b.email, 254).toLowerCase()
  const mercado = limpar(b.mercado, 100)
  let whatsapp = String(b.whatsapp ?? '').replace(/\D/g, '')
  const origem = limpar(b.origem, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '') || null
  const erros = {}
  if (!nome) erros.nome = 'Coloque o seu nome.'
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) erros.email = 'Confira o e-mail.'
  if (!mercado) erros.mercado = 'Coloque o nome do mercado.'
  if (whatsapp) {
    if (whatsapp.length === 10 || whatsapp.length === 11) whatsapp = `55${whatsapp}` // DDD + número
    if (!/^55\d{10,11}$/.test(whatsapp)) erros.whatsapp = 'Confira o WhatsApp com DDD.'
  }
  if (b.aceite !== true) erros.aceite = 'Marque o aceite para receber o guia.'
  return { erros, lead: { nome, email, mercado: mercado || null, whatsapp: whatsapp || null, origem } }
}

async function supa(caminho, opcoes = {}) {
  const r = await fetch(`${SUPA()}/rest/v1/${caminho}`, {
    ...opcoes,
    headers: { apikey: SERV(), Authorization: `Bearer ${SERV()}`, 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
  })
  if (!r.ok) throw new Error(`banco ${r.status}`)
  return r.status === 204 || r.status === 201 ? null : r.json().catch(() => null)
}

function hashIp(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim()
  if (!ip) return null
  return crypto.createHash('sha256').update(`${env('LEADS_SAL') || 'clawmarket-leads'}|${ip}`).digest('hex').slice(0, 32)
}

// manda o contato para a Brevo; devolve { status, erro }
export async function enviarBrevo(lead, fetcher = fetch) {
  const chave = env('BREVO_API_KEY')
  const lista = Number(env('BREVO_LISTA_ID'))
  if (!chave || !lista) return { status: 'pendente', erro: null }
  try {
    const r = await fetcher('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: { 'api-key': chave, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        email: lead.email,
        attributes: { NOME: lead.nome, MERCADO: lead.mercado || '', WHATSAPP: lead.whatsapp || '', ORIGEM: lead.origem || '' },
        listIds: [lista],
        updateEnabled: true, // quem pedir de novo é atualizado (e volta para a lista)
      }),
    })
    if (r.ok) return { status: 'enviado', erro: null }
    const j = await r.json().catch(() => ({}))
    return { status: 'erro', erro: `brevo ${r.status}: ${String(j.code || j.message || '').slice(0, 160)}` }
  } catch (e) {
    return { status: 'erro', erro: `brevo: ${String(e?.message || e).slice(0, 160)}` }
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' })
  if (!SERV() || !SUPA()) return res.status(503).json({ erro: 'Cadastro ainda não configurado no servidor.' })

  // só aceita envio vindo do próprio site
  const host = req.headers['x-forwarded-host'] || req.headers.host || ''
  const origin = String(req.headers.origin || '')
  if (origin && origin.replace(/^https?:\/\//, '') !== host) return res.status(403).json({ erro: 'origem não permitida' })

  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }

  // campo escondido: gente não preenche, robô preenche. Responde ok e não grava nada.
  if (body && String(body.site || '').trim()) return res.status(200).json({ ok: true })

  const { erros, lead } = validarLead(body)
  if (Object.keys(erros).length) return res.status(400).json({ erro: 'Confira os campos marcados.', campos: erros })

  try {
    const ip_hash = hashIp(req)
    if (ip_hash) {
      const desde = new Date(Date.now() - 10 * 60 * 1000).toISOString()
      const recentes = await supa(`cm_leads?select=id&ip_hash=eq.${ip_hash}&atualizado_em=gte.${encodeURIComponent(desde)}&limit=${MAX_POR_IP_10MIN}`)
      if ((recentes || []).length >= MAX_POR_IP_10MIN) return res.status(429).json({ erro: 'Muitos pedidos seguidos. Tente de novo em alguns minutos.' })
    }

    const agora = new Date().toISOString()
    await supa('cm_leads?on_conflict=email', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ ...lead, aceite_lgpd: true, aceite_texto: ACEITE_TEXTO, aceite_em: agora, ip_hash, atualizado_em: agora }),
    })

    const brevo = await enviarBrevo(lead)
    await supa(`cm_leads?email=eq.${encodeURIComponent(lead.email)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ brevo_status: brevo.status, brevo_erro: brevo.erro }),
    }).catch((e) => console.error('leads brevo_status', e?.message))
    if (brevo.status === 'erro') console.error('leads', brevo.erro)

    return res.status(200).json({ ok: true })
  } catch (e) {
    console.error('leads', e?.message)
    return res.status(502).json({ erro: 'Não deu para salvar agora. Tente de novo em instantes.' })
  }
}
