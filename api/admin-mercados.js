// Tela "Mercados cadastrados" e webhook de cadastro novo (função da Vercel em /api/admin-mercados).
//
// Só o admin master (login "admin", cm_perfis.master = true) usa as ações abaixo. O servidor
// confere o token do Supabase a cada pedido: esconder o item do menu não basta.
//   GET  ?acao=lista      -> mercados, assinaturas, último disparo do webhook e a configuração
//   POST ?acao=config     body { url }        -> grava a URL do webhook ('' apaga)
//   POST ?acao=testar     -> envia um evento de teste para a URL configurada
//   POST ?acao=reenviar   body { mercado }    -> envia de novo o cadastro de um mercado
// Disparo automático (sem login de usuário):
//   POST ?acao=cadastro   body { mercado }, cabeçalho x-cm-disparo = segredo do banco
//   Chamado pelo gatilho cm_mercados_avisar_cadastro (pg_net) no momento do cadastro.
//
// Variáveis na Vercel: SUPABASE_SERVICE_ROLE_KEY e VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
// (já existem). Opcionais: WEBHOOK_CADASTRO_URL (usada quando o campo da tela estiver vazio; sem
// ela vale URL_WEBHOOK_PADRAO abaixo) e WEBHOOK_CADASTRO_SEGREDO (assina o corpo em
// x-clawmarket-assinatura, HMAC SHA-256).
// O payload NUNCA leva senha, token, código de convite, documento nem dado de pagamento.
import crypto from 'node:crypto'

const env = (k) => process.env[k] || ''
const SUPA = () => env('SUPABASE_URL') || env('VITE_SUPABASE_URL') || env('NEXT_PUBLIC_SUPABASE_URL')
const ANON = () => env('VITE_SUPABASE_ANON_KEY') || env('NEXT_PUBLIC_SUPABASE_ANON_KEY')
const SERV = () => env('SUPABASE_SERVICE_ROLE_KEY')
const DOMINIO_INTERNO = /@usuarios\.clawmarket\.app$/i
const EVENTO = 'mercado.cadastrado'
const SITE = 'https://claw-marketv2.vercel.app'
// Destino padrão (caixa de teste do webhook.site escolhida pelo dono em 06/12/2026). Vale quando o
// campo da tela e a variável WEBHOOK_CADASTRO_URL estão vazios. Troque pela URL definitiva depois.
export const URL_WEBHOOK_PADRAO = 'https://webhook.site/ceab779b-22c3-48a7-b5aa-9d5dbc13ce25'

async function supa(caminho, opcoes = {}) {
  const r = await fetch(`${SUPA()}/rest/v1/${caminho}`, {
    ...opcoes,
    headers: { apikey: SERV(), Authorization: `Bearer ${SERV()}`, 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
  })
  if (!r.ok) throw new Error(`banco ${r.status}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}

async function usuariosAuth() {
  const lista = []
  for (let pagina = 1; pagina <= 20; pagina += 1) {
    const r = await fetch(`${SUPA()}/auth/v1/admin/users?page=${pagina}&per_page=1000`, { headers: { apikey: SERV(), Authorization: `Bearer ${SERV()}` } })
    if (!r.ok) throw new Error(`auth ${r.status}`)
    const j = await r.json()
    const us = j.users || []
    lista.push(...us)
    if (us.length < 1000) break
  }
  return lista
}
async function usuarioAuth(id) {
  if (!id) return null
  const r = await fetch(`${SUPA()}/auth/v1/admin/users/${encodeURIComponent(id)}`, { headers: { apikey: SERV(), Authorization: `Bearer ${SERV()}` } })
  return r.ok ? r.json() : null
}
// e-mail de contato: o do cadastro (contas novas) ou o login, se não for o e-mail interno do app
const emailDe = (u) => (u ? u.user_metadata?.contato_email || (DOMINIO_INTERNO.test(u.email || '') ? '' : u.email || '') : '')

// Quem está pedindo: o token tem de ser de um login com master = true no banco.
async function masterDoPedido(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const r = await fetch(`${SUPA()}/auth/v1/user`, { headers: { apikey: ANON() || SERV(), Authorization: `Bearer ${token}` } })
  if (!r.ok) return null
  const u = await r.json().catch(() => null)
  if (!u?.id) return null
  const p = (await supa(`cm_perfis?id=eq.${encodeURIComponent(u.id)}&select=id,master,papel`))?.[0]
  return p?.master === true && p.papel === 'admin' ? { id: u.id } : null
}

async function lerConfig(chave) {
  return (await supa(`cm_admin_config?chave=eq.${encodeURIComponent(chave)}&select=valor`))?.[0]?.valor || ''
}
async function gravarConfig(chave, valor) {
  await supa('cm_admin_config?on_conflict=chave', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ chave, valor, atualizado_em: new Date().toISOString() }),
  })
}

// URL do webhook: a da tela do admin; se vazia, a variável WEBHOOK_CADASTRO_URL; se vazia, o padrão.
async function urlWebhook() {
  const daTela = await lerConfig('webhook_cadastro_url').catch(() => '')
  if (daTela) return { url: daTela, origem: 'tela' }
  if (env('WEBHOOK_CADASTRO_URL')) return { url: env('WEBHOOK_CADASTRO_URL'), origem: 'variavel' }
  return { url: URL_WEBHOOK_PADRAO, origem: 'padrao' }
}
export function urlValida(url) {
  try {
    const u = new URL(String(url))
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')
  } catch (_) { return false }
}

// ---------- dados de um mercado (sem nada sensível) ----------
const lojasCadastradas = (lojas) => (Array.isArray(lojas) ? lojas.filter((l) => l && (l.nome || l.endereco)).length : null)
const whatsDe = (cfg) => String(cfg?.whats || (Array.isArray(cfg?.lojas) ? cfg.lojas.find((l) => l?.whatsapp)?.whatsapp : '') || '').trim()
const idConfig = (m) => (m === 'bengala' ? 'loja' : `${m}~loja`)

// Situação para a tela: plano mostrado e status (em teste, ativo, teste vencido, cancelado...).
export function situacao(a, agora = Date.now()) {
  if (!a) return { plano: '—', status: 'sem_assinatura' }
  const venceu = a.atual_ate && new Date(a.atual_ate).getTime() < agora
  const PLANOS = { essencial: 'Essencial', profissional: 'Profissional', rede: 'Rede' }
  if (a.status === 'teste') return { plano: 'Teste grátis', status: venceu ? 'teste_vencido' : 'em_teste' }
  if (a.status === 'cortesia') return { plano: `Cortesia (${PLANOS[a.plano] || a.plano})`, status: 'cortesia' }
  const plano = PLANOS[a.plano] || a.plano || '—'
  if (a.status === 'ativa') return { plano, status: venceu ? 'vencido' : 'ativo' }
  if (a.status === 'cancelada') return { plano, status: 'cancelado' }
  if (a.status === 'atrasada') return { plano, status: 'atrasado' }
  if (a.status === 'pendente') return { plano, status: 'pendente' }
  return { plano, status: a.status || '—' }
}

async function montarLista() {
  const [mercados, assinaturas, perfis, configs, envios, users] = await Promise.all([
    supa('cm_mercados?select=id,nome,dono,criado_em&order=criado_em.desc'),
    supa('cm_assinaturas?select=mercado_id,plano,status,atual_ate'),
    supa('cm_perfis?select=id,nome,usuario,papel,master,mercado_id&papel=eq.admin'),
    supa('cm_itens?colecao=eq.config&excluido=eq.false&select=id,mercado_id,whats:dados->mercado->>whatsappOfertas,lojas:dados->mercado->lojas'),
    supa(`cm_webhook_envios?evento=eq.${EVENTO}&select=mercado_id,ok,status_http,erro,enviado_em&order=enviado_em.desc&limit=2000`).catch(() => []),
    usuariosAuth(),
  ])
  const porId = (lista, campo) => new Map((lista || []).map((x) => [x[campo], x]))
  const assin = porId(assinaturas, 'mercado_id')
  const uMap = porId(users, 'id')
  const ultimo = new Map()
  for (const e of envios || []) if (e.mercado_id && !ultimo.has(e.mercado_id)) ultimo.set(e.mercado_id, e)
  const cfgPorId = porId(configs, 'id')
  return (mercados || []).map((m) => {
    // dono: o que criou o mercado; sem ele (Bengala, mais antigo), o primeiro admin que não é o master
    const admins = (perfis || []).filter((p) => p.mercado_id === m.id)
    const perfilDono = admins.find((p) => p.id === m.dono) || admins.find((p) => !p.master) || null
    const userDono = uMap.get(m.dono || perfilDono?.id)
    const cfg = cfgPorId.get(idConfig(m.id))
    const s = situacao(assin.get(m.id))
    const ult = ultimo.get(m.id)
    return {
      id: m.id,
      nome: m.nome,
      dono: perfilDono?.nome || userDono?.user_metadata?.nome || '',
      email: emailDe(userDono),
      whatsapp: whatsDe(cfg),
      criadoEm: m.criado_em,
      plano: s.plano,
      status: s.status,
      testeAte: assin.get(m.id)?.status === 'teste' ? assin.get(m.id)?.atual_ate || null : null,
      lojas: lojasCadastradas(cfg?.lojas),
      webhook: ult ? { ok: ult.ok, statusHttp: ult.status_http, erro: ult.erro, enviadoEm: ult.enviado_em } : null,
    }
  })
}

// Payload do webhook: só o que o pedido lista. Nada de senha, token, convite ou documento.
async function payloadDoMercado(id) {
  const m = (await supa(`cm_mercados?id=eq.${encodeURIComponent(id)}&select=id,nome,dono,criado_em`))?.[0]
  if (!m) return null
  const [a, perfisDono, cfg, u] = await Promise.all([
    supa(`cm_assinaturas?mercado_id=eq.${encodeURIComponent(id)}&select=plano,status,atual_ate`).then((x) => x?.[0]),
    m.dono ? supa(`cm_perfis?id=eq.${encodeURIComponent(m.dono)}&select=nome`) : Promise.resolve([]),
    supa(`cm_itens?colecao=eq.config&id=eq.${encodeURIComponent(idConfig(id))}&select=whats:dados->mercado->>whatsappOfertas,lojas:dados->mercado->lojas`).then((x) => x?.[0]),
    usuarioAuth(m.dono),
  ])
  const s = situacao(a)
  return {
    evento: EVENTO,
    teste: false,
    mercado: { id: m.id, nome: m.nome, site: `${SITE}/#/${m.id}` },
    dono: { nome: perfisDono?.[0]?.nome || u?.user_metadata?.nome || '', email: emailDe(u), whatsapp: whatsDe(cfg) || null },
    plano: { nome: s.plano, status: s.status, teste_ate: a?.status === 'teste' ? a.atual_ate : null },
    cadastrado_em: m.criado_em,
  }
}

// Envia para a URL configurada e registra o resultado. URL vazia: não envia e não dá erro.
export async function enviarWebhook(payload, mercadoId) {
  const { url } = await urlWebhook()
  if (!url) return { enviado: false, motivo: 'sem_url' }
  let ok = false
  let statusHttp = null
  let erro = null
  if (!urlValida(url)) {
    erro = 'URL inválida (use https://)'
  } else {
    const corpo = JSON.stringify(payload)
    const headers = { 'Content-Type': 'application/json', 'User-Agent': 'ClawMarket-Webhook/1.0', 'x-clawmarket-evento': payload.evento }
    if (env('WEBHOOK_CADASTRO_SEGREDO')) headers['x-clawmarket-assinatura'] = `sha256=${crypto.createHmac('sha256', env('WEBHOOK_CADASTRO_SEGREDO')).update(corpo).digest('hex')}`
    try {
      const r = await fetch(url, { method: 'POST', headers, body: corpo, redirect: 'manual', signal: AbortSignal.timeout(8000) })
      statusHttp = r.status
      ok = r.status >= 200 && r.status < 300
      if (!ok) erro = `resposta ${r.status}`
    } catch (e) {
      erro = e?.name === 'TimeoutError' ? 'sem resposta em 8 s' : 'não conectou'
    }
  }
  await supa('cm_webhook_envios', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ mercado_id: mercadoId || null, evento: payload.teste ? 'teste' : payload.evento, ok, status_http: statusHttp, erro }),
  }).catch(() => {})
  return { enviado: true, ok, statusHttp, erro }
}

const seguroIgual = (a, b) => {
  const x = Buffer.from(String(a || ''))
  const y = Buffer.from(String(b || ''))
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y)
}

async function cadastro(req, res) {
  // só o gatilho do banco sabe o segredo; sem ele, nada acontece
  const segredo = await lerConfig('segredo_disparo').catch(() => '')
  if (!segredo || !seguroIgual(req.headers['x-cm-disparo'], segredo)) return res.status(401).json({ erro: 'sem permissão' })
  const id = String(req.body?.mercado || '')
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) return res.status(400).json({ erro: 'mercado inválido' })
  // o mesmo cadastro não dispara duas vezes (o gatilho pode ser repetido pelo pg_net)
  const ja = await supa(`cm_webhook_envios?mercado_id=eq.${id}&evento=eq.${EVENTO}&ok=eq.true&select=id&limit=1`)
  if (ja?.length) return res.status(200).json({ ok: true, repetido: true })
  const payload = await payloadDoMercado(id)
  if (!payload) return res.status(404).json({ erro: 'mercado não encontrado' })
  return res.status(200).json(await enviarWebhook(payload, id))
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!SERV() || !SUPA()) return res.status(503).json({ erro: 'Servidor sem a chave do Supabase (SUPABASE_SERVICE_ROLE_KEY).' })
  const acao = req.query.acao
  try {
    if (acao === 'cadastro') {
      if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' })
      return await cadastro(req, res)
    }
    const master = await masterDoPedido(req)
    if (!master) return res.status(403).json({ erro: 'Só o admin master vê os mercados cadastrados.' })

    if (acao === 'lista' && req.method === 'GET') {
      const [mercados, web] = await Promise.all([montarLista(), urlWebhook()])
      const daTela = await lerConfig('webhook_cadastro_url').catch(() => '')
      return res.status(200).json({ mercados, webhook: { url: daTela, efetiva: web.url, origem: web.origem, temVariavel: Boolean(env('WEBHOOK_CADASTRO_URL')), assinado: Boolean(env('WEBHOOK_CADASTRO_SEGREDO')) } })
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' })
    if (acao === 'config') {
      const url = String(req.body?.url || '').trim()
      if (url && !urlValida(url)) return res.status(400).json({ erro: 'Use um endereço completo com https://' })
      await gravarConfig('webhook_cadastro_url', url)
      return res.status(200).json({ ok: true })
    }
    if (acao === 'testar') {
      const { url } = await urlWebhook()
      if (!url) return res.status(400).json({ erro: 'Coloque a URL do webhook primeiro.' })
      const agora = new Date().toISOString()
      const r = await enviarWebhook({
        evento: EVENTO,
        teste: true,
        mercado: { id: 'mercado-de-teste', nome: 'Mercado de Teste', site: `${SITE}/#/mercado-de-teste` },
        dono: { nome: 'Fulano de Tal', email: 'teste@exemplo.com', whatsapp: '(11) 90000-0000' },
        plano: { nome: 'Teste grátis', status: 'em_teste', teste_ate: agora },
        cadastrado_em: agora,
      }, null)
      return res.status(200).json(r)
    }
    if (acao === 'reenviar') {
      const id = String(req.body?.mercado || '')
      if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) return res.status(400).json({ erro: 'mercado inválido' })
      const payload = await payloadDoMercado(id)
      if (!payload) return res.status(404).json({ erro: 'mercado não encontrado' })
      return res.status(200).json(await enviarWebhook(payload, id))
    }
    return res.status(400).json({ erro: 'ação inválida' })
  } catch (e) {
    console.error('admin-mercados', e?.message)
    return res.status(502).json({ erro: 'Não foi possível ler os dados agora.' })
  }
}
