// Jornal de DEMONSTRAÇÃO do ClawMarket: é o que abre em #/encarte, o link público que vai nos
// materiais de divulgação e para mercados em prospecção.
//
// Regras (pedido do dono do ClawMarket em 05/12/2026):
// - Sempre funciona, sem login e sem nuvem: tudo sai daqui, montado no próprio aparelho.
// - Produtos e preços são de EXEMPLO. Nada do catálogo nem dos preços de nenhum mercado cliente.
// - Marca genérica "SUA LOGO AQUI". Nunca o nome nem a logo de um mercado cliente.
// - Sem data de validade de produto (só o período da campanha, que é sempre "esta semana").
import { dataISOmaisDias } from '../lib/utils'
import logoDemo from '../assets/sua-logo-aqui.svg'

// Fotos que já vêm no app (src/assets/produtos), de marcas nacionais, só para ilustrar.
const fotos = import.meta.glob('../assets/produtos/*.jpg', { eager: true, query: '?url', import: 'default' })
const foto = (ean) => fotos[`../assets/produtos/${ean}.jpg`] || null

export const NOME_DEMO = 'SUA LOGO AQUI'
export const VERSAO_DEMO = 1

// [id, nome, gramagem, unidade, setor, foto (EAN), preço normal, preço do jornal, selo, estilo do preço, oferta de hoje]
const PRODUTOS = [
  ['arroz', 'Arroz Branco Tipo 1', '1kg', 'UN', 'mercearia', '7896006711117', 6.49, 4.99, 'super', 'oval', true],
  ['leite-po', 'Leite em Pó Integral', '380g', 'UN', 'mercearia', '7891000325858', 21.9, 17.98, 'imperdivel', 'oval', true],
  ['achocolatado', 'Achocolatado em Pó', '400g', 'UN', 'mercearia', '7891000412855', 10.99, 7.99, 'oferta', 'sombra', true],
  ['arroz-parb', 'Arroz Parboilizado Tipo 1', '1kg', 'UN', 'mercearia', '7896006716112', 6.29, 4.89, 'precobaixo', 'oval', false],
  ['ketchup', 'Ketchup Tradicional', '400g', 'UN', 'mercearia', '7896102502770', 8.49, 5.99, 'oferta', 'oval', false],
  ['espaguete', 'Espaguete Integral', '500g', 'UN', 'mercearia', '8076809529419', 11.9, 8.99, 'leve-mais', 'oval', false],
  ['chocolate', 'Chocolate Amargo Framboesa', '100g', 'UN', 'mercearia', '3046920010603', 19.9, 14.99, 'imperdivel', 'oval', false],
  ['margarina', 'Margarina com Creme de Leite', '500g', 'UN', 'laticinios', '7894904271528', 10.49, 7.49, 'super', 'oval', true],
  ['leite', 'Leite Integral UHT', '1L', 'UN', 'laticinios', '7898215151708', 5.99, 4.49, 'precobaixo', 'oval', false],
  ['chantilly', 'Chantilly Spray', '250g', 'UN', 'laticinios', '3155250349793', 24.9, 19.9, 'oferta', 'oval', false],
  ['pao', 'Pão de Forma Tradicional', '480g', 'UN', 'padaria', '7896002360326', 9.99, 7.49, 'oferta', 'oval', false],
  ['torrada', 'Torrada Tradicional', '160g', 'UN', 'padaria', '7891962052564', 6.99, 4.99, 'precobaixo', 'oval', false],
  ['energetico', 'Energético Zero Açúcar Lata', '473ml', 'UN', 'bebidas', '0070847022206', 10.99, 8.49, 'imperdivel', 'oval', false],
]

// Montado na hora, com as datas de hoje: o jornal nunca "vence" e nunca fica vazio.
export function jornalDemo() {
  const hoje = dataISOmaisDias(0)
  const itens = PRODUTOS.map(([id, nome, gramagem, unidade, setor, ean, normal, jornal, selo, estilo, deHoje]) => ({
    id: `demo-${id}`,
    nome,
    marca: '',
    gramagem,
    unidade,
    setor,
    imagem: foto(ean),
    precoNormal: normal,
    precoJornal: jornal,
    descontoJornal: Math.round((1 - jornal / normal) * 100),
    seloOferta: selo,
    estiloPreco: estilo,
    // as "ofertas de hoje" aparecem na aba própria (com fogo) e também na semana
    encarteMercadoDia: deHoje ? hoje : null,
  })).filter((i) => i.imagem)
  return {
    demo: true,
    versao: VERSAO_DEMO,
    publicadoEm: `${hoje}T08:00:00.000Z`,
    titulo: `Jornal de Ofertas · ${NOME_DEMO}`,
    mercado: NOME_DEMO,
    periodoDe: hoje,
    periodoAte: dataISOmaisDias(6),
    tema: 'ofertas-nota10',
    temasV: 2,
    layout: 'ancorado',
    layoutsSetor: {},
    temasSetor: {},
    periodosSetor: {},
    pausados: [],
    mostrarGeral: true,
    mostrarMercado: true,
    escalaLogo: 1,
    fundos: {},
    loja: { nome: 'Sua loja aqui', endereco: 'Rua do Seu Mercado, 100', cidade: 'Sua cidade', whatsapp: '' },
    marca: {
      nome: NOME_DEMO,
      logo: logoDemo,
      rodapeModo: 'modelo',
      whatsTitulo: 'WhatsApp de ofertas',
      whatsSubtitulo: 'Ofertas direto no celular!',
      // os QR do rodapé levam para a página do ClawMarket (nunca para o WhatsApp de um mercado cliente)
      whatsLink: 'https://claw-marketv2.vercel.app/vendas/',
      redesLink: 'https://claw-marketv2.vercel.app/vendas/',
      avisoValidade: 'Jornal de demonstração: produtos e preços de exemplo',
      avisoLimite: 'Exemplo de aviso: limite de 3 unidades de cada produto por cliente.',
      lojas: [
        { nome: 'Loja Centro', endereco: 'Rua do Seu Mercado, 100', cidade: 'Sua cidade', telefone: '(00) 0000-0000', estacionamento: true, horario: 'De segunda a sábado das 07h00 às 21h00' },
        { nome: 'Loja Bairro', endereco: 'Avenida Principal, 200', cidade: 'Sua cidade', telefone: '(00) 0000-0000', horario: 'Todos os dias das 08h00 às 20h00' },
      ],
      pagamentos: {
        credito: ['Visa', 'Mastercard', 'Elo'],
        alimentacao: ['Alelo', 'Ticket', 'VR'],
        outros: ['Pix'],
      },
    },
    itens,
  }
}
