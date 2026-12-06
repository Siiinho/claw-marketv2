// Nuvem (Supabase): logins e dados da loja iguais em todos os aparelhos.
import { podeContarVisita } from './empresa'
// Só liga quando VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY estão preenchidas (na Vercel e no
// .env do PC). Sem elas o app continua guardando tudo no próprio aparelho.
// A tabela e as regras de acesso estão em supabase/clawmarket.sql.
import { supabase as clienteReal, supabaseAtivo } from './supabase'
import { MERCADO_PADRAO, gerarSlug, enderecoValido, caminhoPublico, linkPublicoDoMercado, normalizarDominioBase } from './dominio'

// Os testes automáticos trocam o cliente por um falso (window.__clawmarketSupabase).
const cliente = () => (typeof window !== 'undefined' && window.__clawmarketSupabase) || clienteReal
export const nuvemAtiva = () => Boolean(cliente()) && (supabaseAtivo || Boolean(typeof window !== 'undefined' && window.__clawmarketSupabase))

const TABELA = 'cm_itens'

// ---------- vários mercados ----------
// Cada login é de um mercado (cm_perfis.mercado_id) e a nuvem só deixa ver e gravar o dele.
// O Bengala (primeiro cliente) guarda os ids como sempre; os outros mercados guardam
// "<mercado>~<id>", assim o mesmo "config/loja" ou "encarte/publicado" existe para cada um.
export { MERCADO_PADRAO }
const SLUG = /^[a-z0-9][a-z0-9-]{1,39}$/
let mercadoLogin = MERCADO_PADRAO
let mercadoSite = null // site do cliente aberto por #/m/<mercado>/... ou pelo subdomínio do mercado
let mercadoTravado = null // site aberto pelo subdomínio <mercado>.<domínio base>: só ESTE mercado
export const mercadoDoLogin = () => mercadoLogin
export const mercadoAtual = () => mercadoTravado || mercadoSite || mercadoLogin
export function definirMercadoSite(slug) {
  // No subdomínio de um mercado nenhuma rota troca o mercado (isolamento: #/<outro> não abre outro).
  if (mercadoTravado) return
  mercadoSite = slug && SLUG.test(slug) ? slug : null
}
// Chamado uma vez quando o app abre pelo subdomínio do mercado (ver src/components/SiteDoHost.jsx).
export function travarMercadoSite(slug) { if (!mercadoTravado && slug && SLUG.test(slug)) mercadoTravado = slug }
export const mercadoEstaTravado = () => Boolean(mercadoTravado)
const prefixo = (m) => (m && m !== MERCADO_PADRAO ? `${m}~` : '')
const comPrefixo = (id, m = mercadoLogin) => `${prefixo(m)}${id}`
const semPrefixo = (id, m = mercadoLogin) => {
  const p = prefixo(m)
  return p && String(id).startsWith(p) ? String(id).slice(p.length) : id
}
// Endereço público de uma página do mercado: o jornal fica no endereço exclusivo dele
// (#/bom-preco) e o WhatsApp em #/bom-preco/whatsapp. O jornal do Bengala fica em #/bengala (desde
// 05/12/2026 o #/encarte é o jornal de demonstração do ClawMarket) e o WhatsApp dele segue em #/whatsapp.
// No subdomínio do mercado os caminhos são relativos a ele (#/ e #/whatsapp).
export function caminhoDoMercado(pagina, m = mercadoAtual()) {
  return caminhoPublico(pagina, m, { noSubdominio: Boolean(mercadoTravado) && m === mercadoTravado })
}

// Endereço a partir do nome ("Mercado Bom Preço" -> "mercado-bom-preco"), igual à nuvem (cm_slug).
export const enderecoDoNome = (nome) => gerarSlug(nome)
export { enderecoValido }
// O endereço está livre? (null = não deu para conferir agora)
export async function enderecoLivre(e) {
  if (!enderecoValido(e)) return false
  if (!nuvemAtiva()) return null
  const { data, error } = await cliente().rpc('cm_endereco_livre', { p_endereco: e })
  return error ? null : Boolean(data)
}

// ---------- domínio personalizado (<subdominio>.<VITE_DOMINIO_BASE>) ----------
// Domínio base do ClawMarket. Vazio enquanto o domínio não existe: todo link usa #/<slug>.
export const dominioBase = () => normalizarDominioBase(import.meta.env?.VITE_DOMINIO_BASE)
// Subdomínio e status do mercado do login ({ subdominio, status: 'pending'|'active' } ou null).
let dominioLogin = null
export const dominioDoLogin = () => dominioLogin
async function lerDominioDoLogin() {
  try {
    const { data, error } = await cliente().rpc('cm_dominio_meu_mercado')
    const linha = Array.isArray(data) ? data[0] : data
    dominioLogin = !error && linha?.subdominio ? { subdominio: linha.subdominio, status: linha.status } : null
  } catch (_) {
    dominioLogin = null // banco sem a migração do domínio: fica no endereço atual
  }
  return dominioLogin
}
// Link do jornal (ou do WhatsApp) do mercado do login para o painel, QR e tag: o domínio
// personalizado quando ATIVO; senão o endereço atual (origem + #/<slug>).
export function linkPublico(pagina = 'encarte', origem = typeof window !== 'undefined' ? `${window.location.origin}${import.meta.env?.BASE_URL || '/'}` : '') {
  const m = mercadoAtual()
  const d = m === mercadoLogin ? dominioLogin : null
  return linkPublicoDoMercado({ mercado: m, subdominio: d?.subdominio, status: d?.status, dominioBase: dominioBase(), origem, pagina })
}
// Site aberto pelo subdomínio: qual mercado ele é? Devolve { id } só se o subdomínio
// existir e estiver ATIVO; null se não existir; undefined se não deu para conferir agora.
export async function mercadoDoSubdominio(subdominio) {
  if (!nuvemAtiva()) return undefined
  const { data, error } = await cliente().rpc('cm_mercado_do_subdominio', { p_subdominio: subdominio })
  if (error) return undefined
  // a função devolve só o id (texto) do mercado, ou null
  return typeof data === 'string' && SLUG.test(data) ? { id: data } : null
}
const DOMINIO = 'usuarios.clawmarket.app'

// O Supabase entra por e-mail: o nome de usuário vira um e-mail interno (ninguém recebe nada).
export const normalizarUsuario = (u) => String(u || '').trim().toLowerCase()
export function emailDoUsuario(usuario) {
  const base = normalizarUsuario(usuario).normalize('NFD').replace(/[̀-ͯ]/g, '')
  const local = base.replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'usuario'
  // sufixo com o código do nome original: "João" e "joao" não viram o mesmo login
  let h = 0
  for (const ch of normalizarUsuario(usuario)) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return `${local}.${h.toString(36)}@${DOMINIO}`
}
// O prefixo continua igual para as senhas já criadas valerem (a senha real é "cm-" + a digitada).
const senhaNuvem = (senha) => `cm-${senha}`

// Senha forte: pelo menos 8 caracteres, com letra e número (criação e troca). Devolve o erro ou ''.
export function erroSenhaFraca(senha) {
  const s = String(senha || '')
  if (s.length < 8) return 'A senha precisa de pelo menos 8 caracteres.'
  if (!/[a-zA-Z]/.test(s) || !/[0-9]/.test(s)) return 'A senha precisa ter letras e números.'
  if (/^admin[0-9]*$/i.test(s)) return 'Escolha uma senha diferente de "admin".'
  return ''
}

const perfilParaUsuario = (p) => p && ({
  id: p.id,
  mercadoId: p.mercado_id || MERCADO_PADRAO,
  nome: p.nome || p.usuario,
  usuario: p.usuario,
  papel: p.papel,
  master: !!p.master,
  trocarSenha: !!p.trocar_senha,
  cargo: { admin: 'Administrador', gerente: 'Gerente', repositor: 'Repositor' }[p.papel] || 'Repositor',
})

async function lerPerfil(id) {
  for (let tentativa = 0; tentativa < 5; tentativa += 1) {
    const { data } = await cliente().from('cm_perfis').select('*').eq('id', id).maybeSingle()
    if (data) {
      const perfil = perfilParaUsuario(data)
      mercadoLogin = perfil.mercadoId
      // A linha do mercado (com o código de convite) só o dono/admin lê; a equipe pega só o nome.
      const { data: m } = await cliente().from('cm_mercados').select('id,nome,convite').eq('id', perfil.mercadoId).maybeSingle()
      let mercadoNome = m?.nome || null
      if (!mercadoNome) {
        const { data: nome } = await cliente().rpc('cm_nome_meu_mercado')
        mercadoNome = nome || null
      }
      await lerDominioDoLogin()
      return { ...perfil, mercadoNome, convite: m?.convite || null, dominio: dominioLogin }
    }
    await new Promise((r) => setTimeout(r, 300)) // o perfil é criado por gatilho logo após o cadastro
  }
  return null
}

export async function sessaoNuvem() {
  const { data } = await cliente().auth.getSession()
  const id = data?.session?.user?.id
  return id ? lerPerfil(id) : null
}

// Entra pelo e-mail (contas novas) ou pelo nome de usuário (contas antigas, como as do Bengala).
export async function entrarNuvem(usuario, senha) {
  const id = normalizarUsuario(usuario)
  const email = id.includes('@') ? id : emailDoUsuario(usuario)
  // Sem atalho de primeiro acesso: o app nunca cria conta com senha padrão (admin/admin).
  // O primeiro administrador é criado no cadastro, com a senha escolhida na hora.
  const { data, error } = await cliente().auth.signInWithPassword({ email, password: senhaNuvem(senha) })
  if (error || !data?.user) return null
  return lerPerfil(data.user.id)
}

// Conta nova: com `mercadoNome` cria um mercado (a pessoa é a dona); com `convite` entra na equipe.
export async function criarContaNuvem({ nome, senha, mercadoNome, mercadoEndereco, convite, contato }) {
  const fraca = erroSenhaFraca(senha)
  if (fraca) return { ok: false, erro: fraca }
  // conta nova entra pelo e-mail de verdade (dá para recuperar a senha); sem e-mail, o jeito antigo
  const emailReal = contato?.email ? normalizarUsuario(contato.email) : ''
  const usuario = emailReal || normalizarUsuario(nome)
  const extras = mercadoNome ? { mercado_nome: String(mercadoNome).trim(), ...(mercadoEndereco ? { mercado_endereco: mercadoEndereco } : {}) } : convite ? { convite: String(convite).trim().toLowerCase() } : {}
  const { data, error } = await cliente().auth.signUp({
    email: emailReal || emailDoUsuario(usuario),
    password: senhaNuvem(senha),
    // e-mail, documento e aceite dos termos ficam nos dados da conta (só o dono e o servidor leem)
    options: { data: { usuario, nome: String(nome).trim(), ...extras, ...(contato?.email ? { contato_email: contato.email } : {}), ...(contato?.documento ? { documento: contato.documento } : {}), ...(contato?.aceiteTermos ? { aceite_termos: contato.aceiteTermos, aceite_em: contato.aceiteEm } : {}) } },
  })
  if (error) {
    const texto = error.message || ''
    const msg = /registered|exists|duplicate|already/i.test(texto) ? (emailReal ? 'Esse e-mail já tem conta. Entre com ele ou use "Esqueci minha senha".' : 'Já existe um usuário com esse nome. Escolha outro.')
      : /saving new user|database error/i.test(texto) && convite ? 'Código do mercado não encontrado. Peça o código ao dono do mercado.'
      : 'Não foi possível criar a conta agora.'
    return { ok: false, erro: msg }
  }
  if (!data?.session) return { ok: false, erro: 'Conta criada, mas o Supabase pediu confirmação de e-mail. Desligue "Confirm email" no Supabase.' }
  return { ok: true, usuario: await lerPerfil(data.user.id) }
}

// "Esqueci minha senha": o Supabase manda um link para o e-mail; ele volta ao app com ?recuperar=1
export async function recuperarSenhaNuvem(email) {
  const e = normalizarUsuario(email)
  const volta = `${window.location.origin}${import.meta.env.BASE_URL}?recuperar=1`
  const { error } = await cliente().auth.resetPasswordForEmail(e, { redirectTo: volta })
  return !error
}

// Assinatura do mercado (só leitura: quem grava é o servidor, depois do Mercado Pago)
export async function lerAssinaturaNuvem() {
  if (!nuvemAtiva()) return null
  const { data, error } = await cliente().from('cm_assinaturas').select('plano,status,ciclo,atual_ate').eq('mercado_id', mercadoLogin).maybeSingle()
  if (error) throw error
  return data || null
}
// Pede ao servidor o link do checkout do Mercado Pago para o plano escolhido
export async function criarAssinaturaNuvem({ plano, ciclo, vip }) {
  const { data } = await cliente().auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, erro: 'Entre de novo para assinar.' }
  const r = await fetch('/api/assinatura?acao=criar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ plano, ciclo, vip: !!vip }) })
  const j = await r.json().catch(() => ({}))
  return r.ok && j.link ? { ok: true, link: j.link } : { ok: false, erro: [j.erro || 'Não foi possível abrir o pagamento agora.', j.detalhe].filter(Boolean).join(' ') }
}

// Volta do checkout do Mercado Pago: pede ao servidor para conferir o pagamento na hora (sem
// esperar o aviso do Mercado Pago, que pode atrasar).
export async function conferirAssinaturaNuvem({ pagamento, assinatura }) {
  const { data } = await cliente().auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false }
  const r = await fetch('/api/assinatura?acao=conferir', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ pagamento, assinatura }) })
  return r.json().catch(() => ({ ok: false }))
}

export async function sairNuvem() {
  await cliente().auth.signOut()
  mercadoLogin = MERCADO_PADRAO
  dominioLogin = null
}

// Código para entrar na equipe: devolve o nome do mercado (ou null se não existir).
// Desde 04/12/2026 a função cm_convite_mercado só responde para quem está logado (não dá para
// testar códigos sem login). No cadastro "Sou da equipe" quem confere o código é o próprio
// Supabase ao criar a conta (cm_novo_usuario recusa código inválido).
export async function nomeDoConvite(codigo) {
  const c = String(codigo || '').trim().toLowerCase()
  if (!c || !nuvemAtiva() || !(await tokenNuvem())) return null
  const { data, error } = await cliente().rpc('cm_convite_mercado', { p_convite: c })
  return error ? null : data || null
}

export async function trocarSenhaNuvem(nova) {
  if (erroSenhaFraca(nova)) return false
  const { error } = await cliente().auth.updateUser({ password: senhaNuvem(nova) })
  if (error) return false
  await cliente().rpc('cm_senha_trocada')
  return true
}

export async function listarPerfisNuvem() {
  // Só os logins do próprio mercado (a nuvem também barra os outros pelas regras por mercado).
  const { data } = await cliente().from('cm_perfis').select('*').eq('mercado_id', mercadoLogin).order('criado_em')
  return (data || []).map(perfilParaUsuario)
}

export async function alterarPapelNuvem(id, papel) {
  const { error } = await cliente().from('cm_perfis').update({ papel }).eq('id', id)
  return !error
}

// ---------- dados da loja ----------
// Cada item vira uma linha (colecao, id, dados). Apagar marca `excluido`.
// Baixa só as linhas do mercado do login: nunca a tabela inteira.
export async function baixarTudoNuvem() {
  const linhas = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await cliente().from(TABELA).select('colecao,id,dados,excluido').eq('mercado_id', mercadoLogin).order('colecao').order('id').range(de, de + 999)
    if (error) throw error
    linhas.push(...(data || []).map((l) => ({ ...l, id: semPrefixo(l.id) })))
    if (!data || data.length < 1000) break
  }
  return linhas
}

export async function gravarNuvem(linhas) {
  for (let i = 0; i < linhas.length; i += 200) {
    const { error } = await cliente().from(TABELA).upsert(linhas.slice(i, i + 200).map((l) => ({ ...l, id: comPrefixo(l.id) })))
    if (error) throw error
  }
}

// Avisa `aoMudar(linha)` a cada gravação de qualquer aparelho. Devolve a função de cancelar.
export function assinarNuvem(aoMudar, filtroColecao) {
  const canal = cliente()
    .channel(`cm-${filtroColecao || 'tudo'}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABELA, ...(filtroColecao ? { filter: `colecao=eq.${filtroColecao}` } : {}) }, (m) => {
      if (m.new && m.new.colecao) aoMudar({ ...m.new, id: semPrefixo(m.new.id) })
    })
    .subscribe()
  return () => { try { cliente().removeChannel(canal) } catch (_) {} }
}

// Login atual, para o servidor do ClawMarket conferir quem está pedindo.
export async function tokenNuvem() {
  if (!nuvemAtiva()) return null
  const { data } = await cliente().auth.getSession()
  return data?.session?.access_token || null
}

// ---------- fotos dos produtos (pasta pública "produtos" do Supabase Storage) ----------
const PASTA_FOTOS = 'produtos'

// Uma linha inteira, direto do banco. O aviso em tempo real de uma linha grande (mais de 1 MB)
// chega sem os dados; aí é preciso buscar a linha para não confundir com "apagado".
export async function lerItemNuvem(colecao, id) {
  const { data, error } = await cliente().from(TABELA).select('dados,excluido').eq('colecao', colecao).eq('id', comPrefixo(id)).maybeSingle()
  if (error) throw error
  return data || null
}

// Foto que está dentro do jornal como texto (data:image/...) vai para a pasta da nuvem e volta
// como link. Assim o jornal publicado fica pequeno: abre rápido no celular e o aviso em tempo
// real chega inteiro. O nome é o resumo do conteúdo: a mesma foto nunca sobe duas vezes.
const fotosJaEnviadas = new Map()
export async function subirFotoDoJornal(dataUrl) {
  const texto = String(dataUrl || '')
  if (!nuvemAtiva() || !texto.startsWith('data:image/')) return null
  if (fotosJaEnviadas.has(texto)) return fotosJaEnviadas.get(texto)
  try {
    const blob = await (await fetch(texto)).blob()
    const resumo = await crypto.subtle.digest('SHA-1', await blob.arrayBuffer())
    const nome = [...new Uint8Array(resumo)].map((b) => b.toString(16).padStart(2, '0')).join('')
    const extensao = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
    const caminho = `jornal/${nome}.${extensao}`
    const pasta = cliente().storage.from(PASTA_FOTOS)
    const { error } = await pasta.upload(caminho, blob, { upsert: true, contentType: blob.type, cacheControl: '31536000' })
    if (error && !/exist|duplicate/i.test(error.message || '')) return null
    const url = pasta.getPublicUrl(caminho)?.data?.publicUrl || null
    if (url) fotosJaEnviadas.set(texto, url)
    return url
  } catch (_) {
    return null
  }
}

// Sobe a foto que está na pasta de imagens do PC (ex.: /api/imagens-produtos/789.jpg) para a
// nuvem e devolve o endereço público, que abre em qualquer aparelho.
export async function enviarFotoNuvem(ean, urlLocal) {
  const armazenamento = cliente()?.storage
  if (!armazenamento || !ean || !urlLocal) return null
  try {
    const r = await fetch(urlLocal)
    if (!r.ok) return null
    const blob = await r.blob()
    if (!String(blob.type || '').startsWith('image/')) return null
    const extensao = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
    const caminho = `${ean}.${extensao}`
    const { error } = await armazenamento.from(PASTA_FOTOS).upload(caminho, blob, { upsert: true, contentType: blob.type, cacheControl: '86400' })
    if (error) return null
    return armazenamento.from(PASTA_FOTOS).getPublicUrl(caminho)?.data?.publicUrl || null
  } catch (_) {
    return null
  }
}

// Códigos que já têm foto na nuvem (para o envio em lote não repetir o que já subiu).
async function fotosJaNaNuvem() {
  const pasta = cliente()?.storage?.from(PASTA_FOTOS)
  const nomes = new Set()
  if (!pasta) return nomes
  for (let inicio = 0; inicio < 100000; inicio += 1000) {
    const { data, error } = await pasta.list('', { limit: 1000, offset: inicio, sortBy: { column: 'name', order: 'asc' } })
    if (error || !data?.length) break
    data.forEach((arquivo) => nomes.add(String(arquivo.name).replace(/\.[a-z]+$/i, '')))
    if (data.length < 1000) break
  }
  return nomes
}

// Envia de uma vez as fotos da pasta do PC (A:\imagens) dos produtos da mercadologia, para
// que o celular e a Vercel achem a foto ao bipar. Só funciona no PC da loja (logado), que é
// quem tem /api/imagens-produtos. `aoProgresso({ feitos, total, enviados, semFoto })`.
export async function enviarFotosCatalogoNuvem(codigos, aoProgresso = () => {}, sinal = {}) {
  if (!nuvemAtiva()) throw new Error('A nuvem não está ligada neste aparelho.')
  const { data } = await cliente().auth.getSession()
  if (!data?.session) throw new Error('Entre com um login para enviar as fotos.')
  const jaTem = await fotosJaNaNuvem()
  const fila = codigos.filter((c) => !jaTem.has(c))
  const estado = { feitos: codigos.length - fila.length, total: codigos.length, enviados: 0, semFoto: 0, jaNaNuvem: codigos.length - fila.length }
  aoProgresso({ ...estado })
  let i = 0
  const trabalhador = async () => {
    while (i < fila.length && !sinal.parar) {
      const ean = fila[i++]
      const url = await enviarFotoNuvem(ean, `/api/imagens-produtos/${ean}.jpg`)
      if (url) estado.enviados += 1
      else estado.semFoto += 1
      estado.feitos += 1
      aoProgresso({ ...estado })
    }
  }
  await Promise.all([trabalhador(), trabalhador(), trabalhador(), trabalhador(), trabalhador(), trabalhador()])
  return estado
}

// ---------- visitas do site do cliente ----------
// Conta uma abertura por vez que a página abre, e um visitante na primeira abertura do dia no aparelho.
const hojeSP = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
export async function registrarVisita(pagina) {
  if (!nuvemAtiva()) return
  // visitante único só com o sim da pessoa no aviso de cookies; sem ele, conta só a abertura
  const chave = `clawmarket:visita:${mercadoAtual()}:${pagina}:${hojeSP()}`
  let novo = false
  if (podeContarVisita()) { try { novo = !localStorage.getItem(chave); localStorage.setItem(chave, '1') } catch (_) { novo = true } }
  try { await cliente().rpc('cm_registrar_visita', { p_pagina: pagina, p_novo: novo, p_mercado: mercadoAtual() }) } catch (_) { /* sem internet: não conta */ }
}
export async function lerVisitasNuvem(dias = 30) {
  if (!nuvemAtiva()) return null
  const desde = new Date(Date.now() - dias * 86400000).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  const { data, error } = await cliente().from('cm_visitas').select('dia,pagina,visitantes,aberturas').eq('mercado_id', mercadoLogin).gte('dia', desde).order('dia')
  if (error) throw new Error('Não deu para ler as visitas agora.')
  return data || []
}

// ---------- encarte publicado (o cliente lê sem login) ----------
export async function publicarEncarteNuvem(encarte) {
  await gravarNuvem([{ colecao: 'encarte', id: 'publicado', dados: encarte, excluido: false }])
}

// Só a hora da última publicação do jornal do mercado aberto (pedido mínimo, sem o jornal).
export async function versaoEncarteNuvem() {
  const { data, error } = await cliente().from(TABELA).select('atualizado_em').eq('colecao', 'encarte').eq('id', comPrefixo('publicado', mercadoAtual())).maybeSingle()
  if (error) return undefined
  return data?.atualizado_em || null
}

// Aviso em tempo real só da linha do jornal deste mercado (não dos jornais de todos os mercados).
export function assinarEncarteNuvem(aoMudar) {
  const id = comPrefixo('publicado', mercadoAtual())
  const canal = cliente()
    .channel(`cm-encarte-${id}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABELA, filter: `id=eq.${id}` }, (m) => {
      if (!m.new || m.new.colecao === 'encarte') aoMudar()
    })
    .subscribe()
  return () => { try { cliente().removeChannel(canal) } catch (_) {} }
}

export async function lerEncarteNuvem() {
  const { data, error } = await cliente().from(TABELA).select('dados').eq('colecao', 'encarte').eq('id', comPrefixo('publicado', mercadoAtual())).maybeSingle()
  if (error) return undefined
  return data?.dados ? { ...data.dados, origem: 'nuvem' } : null
}
