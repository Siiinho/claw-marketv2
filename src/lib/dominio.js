// Endereço próprio de cada mercado: slug (o "endereço" de sempre, #/<slug>) e subdomínio
// personalizado (<subdominio>.<domínio base>, ex.: bengala.clawmarket.com.br).
//
// Funções puras, sem React e sem Vite: o app (navegador), o middleware da Vercel e os testes
// (node --test) usam o MESMO código. A regra que vale no fim é a do banco (supabase/
// 2026-12-06-dominio-personalizado.sql, funções cm_slug e cm_criar_mercado); estas funções
// seguem a mesma regra para o app mostrar a sugestão certa e para o servidor ler o host.
// Desenho completo: docs/DOMINIO-PERSONALIZADO.md.

export const TAMANHO_SLUG = 32 // base gerada do nome (antes do sufixo -2, -3...)
export const TAMANHO_MAXIMO = 40 // limite da coluna cm_mercados.id
export const MERCADO_PADRAO = 'bengala'

// Telas do app em #/<tela>: o endereço do mercado não pode ser igual a elas.
export const RESERVADOS_ROTA = ['encarte', 'encarte-lista', 'folhear', 'whatsapp', 'login', 'm', 'produtos', 'ofertas', 'precificacao',
  'cartazes', 'jornal', 'relatorios', 'sustentabilidade', 'scanner', 'usuarios', 'config', 'mercado', 'visitas', 'api', 'admin',
  'assets', 'clawmarket', 'app', 'site', 'www', 'teste', 'manual', 'conheca', 'anuncio', 'video', 'termos', 'privacidade', 'cookies',
  'assinatura', 'suporte', 'planos', 'vendas', 'plano']
// Nomes que não podem virar subdomínio (infraestrutura, e-mail, marca, páginas do ClawMarket).
export const RESERVADOS_SUBDOMINIO = ['www', 'api', 'admin', 'app', 'painel', 'dashboard', 'login', 'conta', 'contas', 'auth',
  'mail', 'email', 'smtp', 'imap', 'pop', 'pop3', 'webmail', 'mx', 'ns', 'ns1', 'ns2', 'dns', 'ftp', 'sftp', 'ssh', 'vpn',
  'cdn', 'static', 'assets', 'img', 'imagens', 'media', 'files', 'arquivos', 'status', 'blog', 'ajuda', 'help', 'suporte',
  'docs', 'dev', 'staging', 'preview', 'beta', 'teste', 'test', 'demo', 'demonstracao', 'encarte', 'jornal', 'vendas', 'loja',
  'clawmarket', 'claw', 'vercel', 'supabase', 'autodiscover', 'autoconfig', '_dmarc', 'localhost']
const RESERVADOS = new Set([...RESERVADOS_ROTA, ...RESERVADOS_SUBDOMINIO])
export const enderecoReservado = (e) => RESERVADOS.has(String(e || ''))

// Formato do endereço/subdomínio: minúsculas, números e hífen, 2 a 40 letras, sem hífen nas
// pontas e sem "--" (rótulo de DNS válido e fora do formato "xn--" de domínio com acento).
const FORMATO = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/
export const formatoValido = (e) => FORMATO.test(String(e || '')) && !String(e).includes('--')
export const enderecoValido = (e) => formatoValido(e) && !enderecoReservado(e)

// Nome do mercado -> slug. Regras (iguais à cm_slug do banco):
//  1. minúsculas e sem acento ("Pão de Açúcar" -> "pao de acucar");
//  2. "&" vira " e " ("Silva & Filhos" -> "silva-e-filhos");
//  3. qualquer outro caractere que não seja letra a-z ou número vira hífen (espaço, ponto, emoji...);
//  4. hífens repetidos viram um só e saem das pontas;
//  5. corta em 32 letras (e tira o hífen que sobrar na ponta depois do corte).
// Pode devolver '' (nome vazio ou só símbolos): quem cria o mercado usa o reserva 'meu-mercado'.
export function gerarSlug(nome, max = TAMANHO_SLUG) {
  const base = String(nome ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return base.slice(0, max).replace(/-+$/g, '')
}

// Primeiro candidato do cadastro: o endereço pedido (se veio) ou o nome; vazio vira 'meu-mercado' ('mercado' é tela do app);
// uma letra só ganha "-mercado".
export function baseDoEndereco(nome, pedido) {
  let base = gerarSlug(pedido || '') || gerarSlug(nome) || 'meu-mercado'
  if (base.length < 2) base = `${base}-mercado`
  return base
}

// Candidato número n (1 = a base, 2 = base-2, 3 = base-3...), sempre dentro de 40 letras.
export function candidato(base, n) {
  if (n <= 1) return base
  const sufixo = `-${n}`
  return `${base.slice(0, TAMANHO_MAXIMO - sufixo.length).replace(/-+$/g, '')}${sufixo}`
}

// Escolhe o primeiro candidato livre (base, base-2, base-3...), pulando reservados.
// `ocupado(c)` diz se já existe. No banco a escolha é a mesma, mas protegida pela UNIQUE:
// duas pessoas cadastrando "Mercado X" ao mesmo tempo ficam com mercado-x e mercado-x-2.
export function escolherEndereco(nome, pedido, ocupado = () => false, limite = 1000) {
  const base = baseDoEndereco(nome, pedido)
  for (let n = 1; n <= limite; n += 1) {
    const c = candidato(base, n)
    if (!enderecoValido(c)) continue
    if (!ocupado(c)) return c
  }
  return null
}

// ---------- domínio base (variável de ambiente) ----------
// VITE_DOMINIO_BASE = "clawmarket.com.br" (sem https://, sem barra, sem www). Vazio = ainda não
// existe domínio próprio: todo mercado usa o endereço atual (#/<slug>).
export function normalizarDominioBase(valor) {
  const d = String(valor || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '').replace(/^\*\./, '').replace(/^www\./, '').replace(/\.$/, '')
  return /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d) ? d : ''
}

// Lê o host da requisição/navegador e diz o que ele é:
//  { tipo: 'mercado', subdominio }  -> <sub>.<base>, site de UM mercado
//  { tipo: 'app' }                  -> o próprio domínio base, www, app (o app de sempre)
//  { tipo: 'invalido' }             -> parece subdomínio da base, mas é reservado, tem 2 níveis
//                                      (a.b.base) ou formato errado: página de não encontrado
//  { tipo: 'outro' }                -> qualquer outro host (claw-marketv2.vercel.app, localhost,
//                                      prévia da Vercel) ou domínio base não configurado
export function classificarHost(host, dominioBase) {
  const base = normalizarDominioBase(dominioBase)
  const h = String(host || '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  if (!base || !h) return { tipo: 'outro' }
  if (h === base || h === `www.${base}` || h === `app.${base}`) return { tipo: 'app' }
  if (!h.endsWith(`.${base}`)) return { tipo: 'outro' }
  const sub = h.slice(0, -(base.length + 1))
  if (sub.includes('.') || !formatoValido(sub) || RESERVADOS_SUBDOMINIO.includes(sub)) return { tipo: 'invalido' }
  return { tipo: 'mercado', subdominio: sub }
}

// ---------- link público do mercado ----------
// Caminho do site do cliente dentro do app (endereço atual, que continua valendo sempre):
//  - o jornal de um mercado fica em #/<slug> e o WhatsApp em #/<slug>/whatsapp;
//  - o Bengala: jornal em #/bengala, WhatsApp em #/whatsapp (como antes);
//  - no subdomínio do mercado (travado), tudo é relativo a ele: #/ e #/whatsapp.
export function caminhoPublico(pagina, mercado, { noSubdominio = false } = {}) {
  const jornal = pagina === 'encarte' || pagina === 'folhear'
  if (noSubdominio) return jornal ? '#/' : `#/${pagina}`
  if (!mercado || mercado === MERCADO_PADRAO) return jornal ? `#/${MERCADO_PADRAO}` : `#/${pagina}`
  return jornal ? `#/${mercado}` : `#/${mercado}/${pagina}`
}

// Link que o painel mostra/copia/põe no QR. Prefere o domínio personalizado quando ele está
// ATIVO e o domínio base existe; senão o endereço atual (origem do app + #/<slug>).
export function linkPublicoDoMercado({ mercado, subdominio, status, dominioBase, origem, pagina = 'encarte' }) {
  const base = normalizarDominioBase(dominioBase)
  if (base && status === 'active' && formatoValido(subdominio)) {
    const jornal = pagina === 'encarte' || pagina === 'folhear'
    return `https://${subdominio}.${base}/${jornal ? '' : caminhoPublico(pagina, mercado, { noSubdominio: true })}`
  }
  return `${String(origem || '').replace(/\/+$/, '')}/${caminhoPublico(pagina, mercado)}`
}
