// Dados de quem vende o ClawMarket. Aparecem nas políticas, no suporte e no rodapé.
// PREENCHER antes de vender: razão social, CNPJ (ou CPF), e-mail e WhatsApp do suporte.
export const EMPRESA = {
  nome: 'ClawMarket',
  razaoSocial: '', // ex.: Fulano Tecnologia LTDA
  documento: '', // CNPJ ou CPF
  email: '', // contato e privacidade (encarregado de dados)
  whatsapp: '', // suporte, só números com DDD: 11999998888
  cidade: 'São Paulo - SP',
}

// Mudou alguma política de forma importante? Suba a versão: quem aceitou a antiga aceita de novo.
export const VERSAO_TERMOS = '2026-11-29'
export const ATUALIZADO_EM = '29 de novembro de 2026'

export const quemSomos = () => {
  const r = EMPRESA.razaoSocial || 'o responsável pelo ClawMarket'
  return EMPRESA.documento ? `${r}, inscrito sob o nº ${EMPRESA.documento}` : r
}
export const contatoEmail = () => EMPRESA.email || 'o e-mail de suporte informado no app'
export const linkWhatsapp = (texto = 'Olá! Preciso de ajuda com o ClawMarket.') =>
  EMPRESA.whatsapp ? `https://wa.me/55${EMPRESA.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}` : ''

// Escolha de cookies e armazenamento do aparelho
const CHAVE_COOKIES = 'clawmarket:cookies'
export function escolhaCookies() {
  try { return JSON.parse(localStorage.getItem(CHAVE_COOKIES) || 'null') } catch (_) { return null }
}
export function salvarEscolhaCookies(estatisticas) {
  try { localStorage.setItem(CHAVE_COOKIES, JSON.stringify({ estatisticas: !!estatisticas, em: new Date().toISOString(), versao: VERSAO_TERMOS })) } catch (_) { /* sem memória */ }
}
// estatística anônima (contador de visitas do jornal) só com o sim da pessoa
export const podeContarVisita = () => escolhaCookies()?.estatisticas === true
