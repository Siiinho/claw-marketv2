import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/ui'
import { useStore, NAV, podeVer } from '../store/StoreContext'
import { useGuia } from '../components/Guia'
import PrimeiroAcesso from '../components/PrimeiroAcesso'
import { caminhoDoMercado } from '../lib/nuvem'

// Guia passo a passo: em vez de fotos, cada passo leva a pessoa até a tela certa e mostra
// onde tocar (a faixa do guia no alto da tela + o destaque no botão). As fotos das telas
// ficam só para os vídeos e anúncios (public/manual).
// rota: a tela do passo. alvos: data-guia dos lugares onde tocar. externo: abre o site do cliente.
export const CAPITULOS = [
  {
    id: 'comecar', icone: 'Rocket', titulo: 'Primeiros passos', resumo: 'Marca, lojas e equipe',
    passos: [
      { titulo: 'Coloque logo, lojas e pagamentos', texto: 'Em "Meu mercado", envie a logo (de preferência sem fundo), preencha cada loja com endereço, WhatsApp e horário, marque as formas de pagamento e toque em "Salvar cadastro".', rota: '/mercado', alvos: ['marca', 'loja', 'salvar'] },
      { titulo: 'Confira o rodapé do jornal', texto: 'Ainda em "Meu mercado", toque na aba "Rodapé do jornal": é a faixa do pé de cada página, com as lojas, os QR Codes e os cartões. Ela muda na hora enquanto você digita.', rota: '/mercado' },
      { titulo: 'Chame a sua equipe', texto: 'Em "Usuários" aparece o código do mercado. O funcionário entra em "Sou da equipe" com esse código, e você escolhe a função dele: Gerente ou Repositor.', rota: '/usuarios', alvos: ['convite'] },
    ],
  },
  {
    id: 'validade', icone: 'CalendarClock', titulo: 'Conferir validade', resumo: 'Bipe a gôndola e veja o que vai vencer',
    passos: [
      { titulo: 'Bipe o produto', texto: 'Bipe o código de barras com a câmera ou digite o nome, escreva a data da embalagem e toque em "Confirmar validade".', rota: '/scanner', alvos: ['validade-confirmar', 'validade-bipar'] },
      { titulo: 'Veja os avisos em Produtos', texto: 'Em "Produtos" ficam todos os itens, com o aviso do que vence em até 2 dias. De lá você pede a troca ao fornecedor ou coloca o produto em oferta.', rota: '/produtos' },
      { titulo: 'A tela inicial resume tudo', texto: 'O "Início" mostra quantos produtos vencem em cada dia da semana e os atalhos para montar o jornal e conferir a validade.', rota: '/' },
    ],
  },
  {
    id: 'jornal', icone: 'Newspaper', titulo: 'Montar o jornal de ofertas', resumo: '4 passos: bipar, preço, campanha e publicar',
    passos: [
      { titulo: '1. Bipar', texto: 'Bipe ou procure os produtos. Só os produtos desta lista entram no jornal. Depois toque em "Continuar".', rota: '/jornal', alvos: ['jornal-continuar', 'jornal-bipar'] },
      { titulo: '2. Preço e selo', texto: 'Confira o preço normal e escreva o preço da oferta. Escolha um selo se quiser ("Imperdível", "Leve 3"...). O que estiver escrito é o que sai no jornal.', rota: '/jornal', alvos: ['jornal-continuar'] },
      { titulo: '3. Campanha', texto: 'Escolha a arte (Ofertão da Semana, Black Friday, Açougue Nota 10...) e onde o jornal aparece: geral, estrela (ofertas do dia) ou um setor. Em "Layout do jornal" você escolhe a grade.', rota: '/jornal', alvos: ['jornal-continuar'] },
      { titulo: '4. Publicar', texto: 'Confira o resumo e as datas, marque que os preços já estão no caixa e toque em "Publicar". O que já está no site continua, a não ser que você toque em "Retirar".', rota: '/jornal', alvos: ['jornal-publicar', 'jornal-continuar'] },
      { titulo: 'Jornais salvos', texto: 'Todo jornal publicado fica em "Jornais salvos", com "No ar" ou "Fora do ar". Ali você pode Ver, Editar, Desativar (o site mostra "Ajustando ofertas") ou apagar.', rota: '/jornal', alvos: ['jornal-salvos'] },
    ],
  },
  {
    id: 'cliente', icone: 'Smartphone', titulo: 'O que o cliente vê', resumo: 'Jornal para folhear, nota e WhatsApp',
    passos: [
      { titulo: 'Jornal para folhear', texto: 'Pelo QR Code, pela tag NFC ou pelo link, o cliente abre o jornal no celular e vira as páginas com o dedo. Cada setor tem a sua aba.', externo: 'encarte' },
      { titulo: 'Toque no produto e anote', texto: 'Ao tocar num produto abre a foto grande com o preço. "Anotar na nota" circula o produto e ele vai para a nota, que soma quanto o cliente vai gastar (não é documento fiscal).', externo: 'encarte' },
      { titulo: 'Página do WhatsApp', texto: 'O QR verde do rodapé abre a página onde o cliente escolhe a loja e entra no grupo de ofertas dela.', externo: 'whatsapp' },
    ],
  },
  {
    id: 'ofertas', icone: 'Tag', titulo: 'Ofertas, preços e cartazes', resumo: 'Desconto pelo vencimento e cartaz pronto',
    passos: [
      { titulo: 'Ofertas', texto: 'Em "Ofertas" ficam as promoções ativas e as sugestões do dia: produtos perto de vencer que ainda não têm oferta. Toque no "+" para criar.', rota: '/ofertas' },
      { titulo: 'Precificação automática', texto: 'Defina as faixas: faltando até 2 dias, 50% de desconto; até 5 dias, 30%... Confira a prévia e toque em "Aplicar ofertas".', rota: '/precificacao' },
      { titulo: 'Cartazes e etiquetas', texto: 'Escolha o modelo (Oferta, Mega Oferta, Black Friday...) e o tamanho (A3 a A7), ou etiquetas de gôndola, e imprima.', rota: '/cartazes' },
    ],
  },
  {
    id: 'resultados', icone: 'BarChart3', titulo: 'Resultados', resumo: 'Visitas, perdas e sustentabilidade',
    passos: [
      { titulo: 'Visitas', texto: 'Quantas pessoas abriram o jornal e a página de WhatsApp hoje, ontem e nos últimos 14 dias.', rota: '/visitas' },
      { titulo: 'Relatórios', texto: 'Valor em estoque, economia gerada, perdas e o que trocar ou dar baixa por setor.', rota: '/relatorios' },
      { titulo: 'Sustentabilidade', texto: 'Quanto a gestão de validade evitou de desperdício, em quilos, CO₂ e refeições. Dá para baixar o relatório em PDF.', rota: '/sustentabilidade' },
    ],
  },
]

const DUVIDAS = [
  ['O ClawMarket muda o preço do caixa?', 'Não. Ele monta o jornal e o site. O preço do caixa você muda no sistema do mercado, antes de publicar.'],
  ['O cliente precisa baixar aplicativo?', 'Não. Ele abre o jornal no navegador do celular pelo QR Code, pela tag NFC ou pelo link.'],
  ['Publiquei e não apareceu no celular.', 'Feche a página e abra de novo. O jornal também se atualiza sozinho em alguns segundos.'],
  ['Um funcionário pode ver os dados de outro mercado?', 'Não. Cada mercado só vê os próprios produtos, jornais e visitas.'],
  ['A foto do produto não apareceu.', 'Produtos com código de barras pegam a foto do banco de imagens. Sem código, toque no produto e envie a foto.'],
]

const chaveDaRota = (rota) => (rota === '/' ? 'dashboard' : NAV.find((n) => n.path === rota)?.key)

function Capitulo({ cap, aberto, alternar, irPara, travada }) {
  return (
    <section id={cap.id} className="scroll-mt-4 overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
      <button type="button" onClick={alternar} aria-expanded={aberto} className="flex w-full items-center gap-3 p-4 text-left">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy text-white"><Icon name={cap.icone} size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-extrabold text-navy">{cap.titulo}</span>
          <span className="block text-sm text-ink-soft">{cap.resumo}</span>
        </span>
        <Icon name={aberto ? 'ChevronUp' : 'ChevronDown'} size={22} className="shrink-0 text-navy" />
      </button>
      {aberto && (
        <ol className="divide-y divide-navy/10 border-t border-navy/10">
          {cap.passos.map((p, i) => {
            const trava = p.rota && travada(p.rota)
            return (
              <li key={p.titulo} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-base font-bold text-ink"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-offer text-sm font-black text-navy">{i + 1}</span>{p.titulo}</p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{p.texto}</p>
                </div>
                {p.externo ? (
                  <a href={caminhoDoMercado(p.externo)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border-2 border-navy/30 bg-white px-4 text-sm font-bold text-navy hover:border-navy">
                    <Icon name="ExternalLink" size={16} /> Abrir como o cliente
                  </a>
                ) : p.rota && (trava ? (
                  <span className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-cream px-4 text-sm font-semibold text-ink-soft">
                    <Icon name="Lock" size={15} /> Libera no fim dos primeiros passos
                  </span>
                ) : (
                  <button type="button" onClick={() => irPara(p, cap.id)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-bengala px-4 text-sm font-bold text-white hover:bg-bengala-dark">
                    <Icon name="Hand" size={16} /> Me mostre na tela
                  </button>
                ))}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

export default function Manual() {
  const { usuario } = useStore()
  const guia = useGuia()
  const location = useLocation()
  const navigate = useNavigate()
  // só os passos das telas que esta pessoa pode abrir
  const capitulos = CAPITULOS
    .map((c) => ({ ...c, passos: c.passos.filter((p) => !p.rota || podeVer(usuario.papel, chaveDaRota(p.rota))) }))
    .filter((c) => c.passos.length)
  const pedido = location.state?.capitulo || (typeof window !== 'undefined' && window.location.hash.split('?c=')[1])
  const [aberto, setAberto] = useState(() => (capitulos.some((c) => c.id === pedido) ? pedido : capitulos[0]?.id || ''))
  const primeira = useRef(!location.state?.capitulo)
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return }
    document.getElementById(aberto)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [aberto])

  const irPara = (p, capitulo) => navigate(p.rota, { state: { dica: { titulo: p.titulo, texto: p.texto, alvos: p.alvos || null, capitulo } } })

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24">
      <div className="rounded-2xl bg-navy p-5 text-white">
        <p className="text-sm font-bold uppercase tracking-widest text-offer">Guia passo a passo</p>
        <h2 className="mt-1 text-2xl font-black">O que você quer fazer agora?</h2>
        <p className="mt-1 text-white/85">Escolha um assunto e toque em "Me mostre na tela": o guia abre a tela certa e destaca onde tocar.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {capitulos.map((c) => (
            <button key={c.id} type="button" onClick={() => setAberto(c.id)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold ${aberto === c.id ? 'bg-offer text-navy' : 'bg-white/10 text-white hover:bg-white/20'}`}>
              <Icon name={c.icone} size={15} /> {c.titulo}
            </button>
          ))}
          <Link to="/conheca" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#d81e29] px-3 text-sm font-bold text-white"><Icon name="PlayCircle" size={15} /> Ver o vídeo do ClawMarket</Link>
        </div>
      </div>
      {guia.aplica && <PrimeiroAcesso />}
      {capitulos.map((c) => <Capitulo key={c.id} cap={c} aberto={aberto === c.id} alternar={() => setAberto(aberto === c.id ? '' : c.id)} irPara={irPara} travada={(r) => !guia.liberada(r)} />)}
      <section className="rounded-2xl border border-navy/10 bg-white p-4 shadow-sm">
        <h3 className="text-lg font-extrabold text-navy">Dúvidas frequentes</h3>
        <dl className="mt-3 divide-y divide-navy/10">
          {DUVIDAS.map(([q, r]) => (
            <div key={q} className="py-3"><dt className="font-bold text-ink">{q}</dt><dd className="mt-1 text-ink-soft">{r}</dd></div>
          ))}
        </dl>
      </section>
    </div>
  )
}
