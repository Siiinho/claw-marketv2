// Assinatura do ClawMarket pelo Mercado Pago (função da Vercel em /api/assinatura).
//
// POST ?acao=criar  (app logado, Authorization: Bearer <token do Supabase>)
//   body { plano: 'essencial'|'profissional'|'rede', ciclo: 'mensal'|'anual', vip?: boolean }
//   -> { link } para o checkout do Mercado Pago. O preço sai daqui, nunca do navegador.
// POST ?acao=aviso  (webhook do Mercado Pago)
//   Confere a assinatura do aviso, busca o pagamento NA API do Mercado Pago e só então libera
//   o plano em cm_assinaturas. Valor, produto e mercado são conferidos contra a tabela abaixo.
//
// Variáveis na Vercel (nunca no código nem no chat): MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET,
// SUPABASE_SERVICE_ROLE_KEY; e as VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY que já existem.
// MP_ACEITAR_TESTE=1 só durante os testes com usuários de teste do Mercado Pago.
import crypto from 'node:crypto'

export const PRECOS = {
  essencial: { mensal: 97, anual: 970, nome: 'Essencial' },
  profissional: { mensal: 167, anual: 1670, nome: 'Profissional' },
  rede: { mensal: 297, anual: 2970, nome: 'Rede' },
}
export const PRECO_VIP = 97
const CARENCIA_DIAS = 3 // pagamento recorrente que atrasa um pouco não trava na hora

const env = (k) => process.env[k] || ''
const SUPA = () => env('SUPABASE_URL') || env('VITE_SUPABASE_URL') || env('NEXT_PUBLIC_SUPABASE_URL')
const ANON = () => env('VITE_SUPABASE_ANON_KEY') || env('NEXT_PUBLIC_SUPABASE_ANON_KEY')
const SERV = () => env('SUPABASE_SERVICE_ROLE_KEY')
const MP = () => env('MP_ACCESS_TOKEN')

async function mp(caminho, opcoes = {}) {
  const r = await fetch(`https://api.mercadopago.com${caminho}`, {
    ...opcoes,
    headers: { Authorization: `Bearer ${MP()}`, 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    const causa = Array.isArray(j.cause) ? j.cause.map((c) => c.description || c.code).filter(Boolean).join('; ') : ''
    const e = new Error(`mercado pago ${r.status}: ${j.message || j.error || 'erro'}${causa ? ` (${causa})` : ''}`)
    e.mp = true
    throw e
  }
  return j
}

async function supa(caminho, opcoes = {}) {
  const r = await fetch(`${SUPA()}/rest/v1/${caminho}`, {
    ...opcoes,
    headers: { apikey: SERV(), Authorization: `Bearer ${SERV()}`, 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
  })
  if (!r.ok) throw new Error(`banco ${r.status}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}

// quem está pedindo: confere o token no Supabase e exige ser o dono (admin) do mercado
async function donoDoPedido(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const r = await fetch(`${SUPA()}/auth/v1/user`, { headers: { apikey: ANON(), Authorization: `Bearer ${token}` } })
  if (!r.ok) return null
  const u = await r.json()
  const perfis = await supa(`cm_perfis?id=eq.${encodeURIComponent(u.id)}&select=mercado_id,papel`)
  const p = perfis?.[0]
  if (!p || p.papel !== 'admin' || !p.mercado_id || p.mercado_id === 'bengala') return null
  const email = u.user_metadata?.contato_email || (/@usuarios\.clawmarket\.app$/.test(u.email || '') ? '' : u.email)
  return { id: u.id, mercado: p.mercado_id, email }
}

async function gravar(mercado, campos) {
  await supa('cm_assinaturas?on_conflict=mercado_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ mercado_id: mercado, ...campos, atualizado_em: new Date().toISOString() }),
  })
}

const maisDias = (data, dias) => new Date(new Date(data).getTime() + dias * 864e5).toISOString()
const referencia = (mercado, plano, ciclo, vip) => [mercado, plano, ciclo, vip ? 'vip' : ''].join('|')
function lerReferencia(ref) {
  const [mercado, plano, ciclo, vip] = String(ref || '').split('|')
  if (!mercado || !PRECOS[plano] || !['mensal', 'anual', 'vip'].includes(ciclo)) return null
  return { mercado, plano, ciclo, vip: vip === 'vip' }
}

async function criar(req, res) {
  const dono = await donoDoPedido(req)
  if (!dono) return res.status(401).json({ erro: 'Entre como dono do mercado para assinar.' })
  const { plano, ciclo, vip } = req.body || {}
  const preco = PRECOS[plano]
  if (!preco || !['mensal', 'anual'].includes(ciclo)) return res.status(400).json({ erro: 'Plano inválido.' })
  if (!dono.email) return res.status(400).json({ erro: 'Coloque um e-mail na sua conta antes de assinar.' })
  const origem = `https://${req.headers['x-forwarded-host'] || req.headers.host}`
  const volta = `${origem}/?volta=plano` // sem '#': o app leva para Meu plano com os dados do pagamento
  const aviso = `${origem}/api/assinatura?acao=aviso`
  if (ciclo === 'mensal') {
    // assinatura recorrente: o Mercado Pago cobra todo mês no cartão
    const a = await mp('/preapproval', {
      method: 'POST',
      body: JSON.stringify({
        reason: `ClawMarket ${preco.nome} (mensal)`,
        external_reference: referencia(dono.mercado, plano, 'mensal'),
        payer_email: dono.email,
        back_url: volta,
        auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: preco.mensal, currency_id: 'BRL' },
        status: 'pending',
      }),
    })
    await gravar(dono.mercado, { email_pagador: dono.email, mp_assinatura_id: a.id })
    return res.status(200).json({ link: a.init_point })
  }
  // anual: pagamento único (Pix ou cartão, à vista ou parcelado), com o bônus VIP se pedido
  const itens = [{ id: `plano-${plano}-anual`, title: `ClawMarket ${preco.nome} (anual)`, quantity: 1, unit_price: preco.anual, currency_id: 'BRL' }]
  if (vip) itens.push({ id: 'kit-vip', title: 'Kit Implantação VIP', quantity: 1, unit_price: PRECO_VIP, currency_id: 'BRL' })
  const pref = await mp('/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify({
      items: itens,
      payer: { email: dono.email },
      external_reference: referencia(dono.mercado, plano, 'anual', vip),
      notification_url: aviso,
      back_urls: { success: volta, pending: volta, failure: volta },
      auto_return: 'approved',
    }),
  })
  await gravar(dono.mercado, { email_pagador: dono.email })
  return res.status(200).json({ link: pref.init_point })
}

// aviso do Mercado Pago: x-signature = "ts=...,v1=<hmac sha256 de id:<data.id>;request-id:<x-request-id>;ts:<ts>;>"
function avisoAutentico(req, idRecurso) {
  const segredo = env('MP_WEBHOOK_SECRET')
  const assinatura = String(req.headers['x-signature'] || '')
  const ts = (assinatura.match(/ts=([^,]+)/) || [])[1]
  const v1 = (assinatura.match(/v1=([^,]+)/) || [])[1]
  if (!segredo || !ts || !v1) return false
  // como na documentação: data.id da URL (minúsculo) e x-request-id; o que não veio sai do manifesto
  const idUrl = req.query['data.id'] ?? idRecurso
  const pedido = req.headers['x-request-id']
  const manifesto = `${idUrl ? `id:${String(idUrl).toLowerCase()};` : ''}${pedido ? `request-id:${pedido};` : ''}ts:${ts};`
  const esperado = crypto.createHmac('sha256', segredo).update(manifesto).digest('hex')
  try { return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(v1)) } catch (_) { return false }
}

const aceitaTeste = () => env('MP_ACEITAR_TESTE') === '1'

// Pagamento conferido NA API do Mercado Pago: libera, cancela ou ignora. Usado pelo aviso
// (webhook) e pela volta do checkout (acao=conferir), que cobre aviso atrasado ou perdido.
async function aplicarPagamento(pg, mercadoEsperado = null) {
  if (!pg.live_mode && !aceitaTeste()) return { ok: true, ignorado: 'pagamento de teste' }
  const ref = lerReferencia(pg.external_reference)
  if (!ref) return { ok: true, ignorado: 'sem referência' }
  if (mercadoEsperado && ref.mercado !== mercadoEsperado) return { ok: false, ignorado: 'pagamento de outro mercado' }
  if (['refunded', 'charged_back', 'cancelled'].includes(pg.status)) {
    await gravar(ref.mercado, { status: 'cancelada', mp_ultimo_pagamento: String(pg.id) })
    return { ok: true, status: 'cancelada' }
  }
  if (pg.status !== 'approved') return { ok: true, ignorado: pg.status } // pendente não libera
  // confere o valor pago contra o preço do plano (+ VIP), para ninguém pagar menos e liberar
  const esperado = ref.ciclo === 'anual' ? PRECOS[ref.plano].anual + (ref.vip ? PRECO_VIP : 0) : PRECOS[ref.plano].mensal
  if (Math.abs(Number(pg.transaction_amount) - esperado) > 0.01) return { ok: true, ignorado: 'valor diferente' }
  const linha = (await supa(`cm_assinaturas?mercado_id=eq.${encodeURIComponent(ref.mercado)}&select=atual_ate,mp_ultimo_pagamento`))?.[0]
  if (linha?.mp_ultimo_pagamento === String(pg.id)) return { ok: true, status: 'ativa', repetido: true } // o mesmo pagamento não soma duas vezes
  const atual = linha?.atual_ate
  const base = atual && new Date(atual) > new Date() ? atual : new Date().toISOString()
  await gravar(ref.mercado, {
    plano: ref.plano, status: 'ativa', ciclo: ref.ciclo === 'anual' ? 'anual' : 'mensal',
    atual_ate: maisDias(base, ref.ciclo === 'anual' ? 365 : 30 + CARENCIA_DIAS), mp_ultimo_pagamento: String(pg.id),
  })
  return { ok: true, status: 'ativa' }
}

// Volta do checkout: o app manda o payment_id que o Mercado Pago colocou no endereço. O servidor
// busca o pagamento na API do Mercado Pago (não confia no navegador) e só aceita se for do mercado
// de quem está logado. Assinatura mensal: confere o último pagamento autorizado da assinatura.
async function conferir(req, res) {
  const dono = await donoDoPedido(req)
  if (!dono) return res.status(401).json({ erro: 'Entre como dono do mercado.' })
  const { pagamento, assinatura } = req.body || {}
  if (pagamento && /^\d{1,20}$/.test(String(pagamento))) {
    const pg = await mp(`/v1/payments/${encodeURIComponent(pagamento)}`)
    return res.status(200).json(await aplicarPagamento(pg, dono.mercado))
  }
  if (assinatura && /^[\w-]{1,64}$/.test(String(assinatura))) {
    const a = await mp(`/preapproval/${encodeURIComponent(assinatura)}`)
    const ref = lerReferencia(a.external_reference)
    if (!ref || ref.mercado !== dono.mercado) return res.status(200).json({ ok: false, ignorado: 'assinatura de outro mercado' })
    const busca = await mp(`/v1/payments/search?external_reference=${encodeURIComponent(a.external_reference)}&sort=date_created&criteria=desc&limit=1`)
    const pg = busca?.results?.[0]
    if (!pg) return res.status(200).json({ ok: true, ignorado: 'sem pagamento ainda' })
    return res.status(200).json(await aplicarPagamento(pg, dono.mercado))
  }
  return res.status(400).json({ erro: 'nada para conferir' })
}

async function aviso(req, res) {
  const tipo = req.body?.type || req.query.type || req.query.topic
  const id = req.body?.data?.id || req.query['data.id'] || req.query.id
  if (!id || !avisoAutentico(req, id)) return res.status(401).json({ erro: 'aviso sem assinatura válida' })

  if (tipo === 'payment') {
    const pg = await mp(`/v1/payments/${encodeURIComponent(id)}`)
    return res.status(200).json(await aplicarPagamento(pg))
  }

  if (tipo === 'subscription_preapproval' || tipo === 'preapproval') {
    const a = await mp(`/preapproval/${encodeURIComponent(id)}`)
    const ref = lerReferencia(a.external_reference)
    if (!ref) return res.status(200).json({ ok: true, ignorado: 'sem referência' })
    if (Math.abs(Number(a.auto_recurring?.transaction_amount) - PRECOS[ref.plano].mensal) > 0.01) return res.status(200).json({ ok: true, ignorado: 'valor diferente' })
    if (a.status === 'authorized') {
      // autorizada não é paga: só libera quando o pagamento do mês chega (aviso de pagamento)
      await gravar(ref.mercado, { plano: ref.plano, ciclo: 'mensal', mp_assinatura_id: a.id })
    } else if (['cancelled', 'paused'].includes(a.status)) {
      await gravar(ref.mercado, { status: 'cancelada', mp_assinatura_id: a.id })
    }
    return res.status(200).json({ ok: true })
  }

  if (tipo === 'subscription_authorized_payment') {
    const pa = await mp(`/authorized_payments/${encodeURIComponent(id)}`)
    const a = await mp(`/preapproval/${encodeURIComponent(pa.preapproval_id)}`)
    const ref = lerReferencia(a.external_reference)
    if (!ref) return res.status(200).json({ ok: true, ignorado: 'sem referência' })
    const pago = pa.payment?.status === 'approved' || pa.status === 'processed'
    if (!pago) {
      if (['rejected', 'cancelled'].includes(pa.payment?.status)) await gravar(ref.mercado, { status: 'atrasada' })
      return res.status(200).json({ ok: true, ignorado: pa.payment?.status || pa.status })
    }
    if (Math.abs(Number(pa.transaction_amount) - PRECOS[ref.plano].mensal) > 0.01) return res.status(200).json({ ok: true, ignorado: 'valor diferente' })
    await gravar(ref.mercado, { plano: ref.plano, status: 'ativa', ciclo: 'mensal', atual_ate: maisDias(new Date(), 30 + CARENCIA_DIAS), mp_ultimo_pagamento: String(pa.payment?.id || pa.id) })
    return res.status(200).json({ ok: true })
  }

  return res.status(200).json({ ok: true, ignorado: tipo || 'tipo desconhecido' })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' })
  if (!MP() || !SERV() || !SUPA()) return res.status(503).json({ erro: 'Assinatura ainda não configurada no servidor.' })
  try {
    if (req.query.acao === 'criar') return await criar(req, res)
    if (req.query.acao === 'aviso') return await aviso(req, res)
    if (req.query.acao === 'conferir') return await conferir(req, res)
    return res.status(400).json({ erro: 'ação inválida' })
  } catch (e) {
    console.error('assinatura', e?.message)
    // o motivo que o Mercado Pago deu (sem chaves nem dados do cliente) ajuda a acertar a configuração
    return res.status(502).json({ erro: 'Não foi possível falar com o Mercado Pago agora.', detalhe: String(e?.message || '').slice(0, 300) })
  }
}
