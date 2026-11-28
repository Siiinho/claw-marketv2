import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/ui'

// Manual do usuário: o passo a passo de cada tela, com a foto de como ela é.
// Fica no menu de todos (admin, gerente e repositor) e em destaque na tela inicial.

const F = (nome) => `${import.meta.env.BASE_URL}manual/${nome}.webp`

export const CAPITULOS = [
  {
    id: 'comecar', icone: 'Rocket', titulo: 'Primeiros passos', resumo: 'Cadastre o mercado e coloque a sua marca',
    passos: [
      { titulo: 'Cadastre o seu mercado', texto: 'Na tela de entrada, toque em "Novo mercado". Escreva o nome do mercado, o seu usuário e uma senha. O endereço exclusivo do seu jornal aparece sozinho, e dá para trocar.', foto: 'cadastro-endereco-exclusivo' },
      { titulo: 'Coloque logo, lojas e pagamentos', texto: 'Em "Meu mercado", envie a logo (de preferência sem fundo), preencha cada loja com endereço, WhatsApp e horário, e marque as formas de pagamento. Toque em "Salvar cadastro".', foto: 'meu-mercado' },
      { titulo: 'Confira o rodapé do jornal', texto: 'Na aba "Rodapé do jornal" você vê a faixa que sai no pé de cada página, com as lojas, os QR Codes e os cartões. Ela muda na hora enquanto você digita.', foto: 'rodape-aba-editavel' },
      { titulo: 'Chame a sua equipe', texto: 'Em "Usuários" aparece o código do mercado. O funcionário entra em "Sou da equipe" com esse código, e você escolhe a função dele: Gerente ou Repositor.', foto: 'usuarios' },
    ],
  },
  {
    id: 'validade', icone: 'CalendarClock', titulo: 'Conferir validade', resumo: 'Bipe a gôndola e veja o que vai vencer',
    passos: [
      { titulo: 'Bipe o produto', texto: 'Toque em "Conferir validade" (o botão vermelho do menu). Bipe o código de barras com a câmera ou digite o nome, e confirme a data da embalagem.', foto: 'validade' },
      { titulo: 'Veja os avisos em Produtos', texto: 'Em "Produtos" ficam todos os itens, com o aviso do que vence em até 2 dias. De lá você pede a troca ao fornecedor ou coloca o produto em oferta.', foto: 'produtos' },
      { titulo: 'A tela inicial resume tudo', texto: 'O "Início" mostra quantos produtos vencem por dia na semana e os atalhos para montar o jornal e conferir a validade.', foto: 'inicio' },
    ],
  },
  {
    id: 'jornal', icone: 'Newspaper', titulo: 'Montar o jornal de ofertas', resumo: '4 passos: bipar, preço, campanha e publicar',
    passos: [
      { titulo: '1. Bipar', texto: 'Em "Jornal de Ofertas", bipe ou procure os produtos. Só os produtos desta lista entram no jornal. Toque em "Continuar".', foto: 'jornal-1-bipar' },
      { titulo: '2. Preço e selo', texto: 'Confira o preço normal e escreva o preço da oferta. Escolha um selo se quiser ("Imperdível", "Leve 3"...). O que estiver escrito aqui é o que sai no jornal.', foto: 'jornal-2-preco' },
      { titulo: '3. Campanha', texto: 'Escolha a arte da campanha (Ofertão da Semana, Black Friday, Açougue Nota 10...) e onde o jornal vai aparecer: geral, estrela (ofertas do dia) ou só um setor. Em "Layout do jornal" você escolhe a grade.', foto: 'jornal-3-campanha' },
      { titulo: '4. Publicar', texto: 'Confira o resumo, as datas e marque que os preços já estão no caixa. Os produtos que já estão no site continuam, a não ser que você toque em "Retirar". Toque em "Publicar" e o cliente já vê.', foto: 'jornal-4-publicar' },
      { titulo: 'Veja como vai ficar', texto: 'Logo abaixo aparece a página do jornal do jeito que o cliente vai ver. Toque num produto para ajustar foto, preço e selo.', foto: 'jornal-previa' },
      { titulo: 'Jornais salvos', texto: 'Todo jornal publicado fica em "Jornais salvos", com "No ar" ou "Fora do ar". Ali você pode Ver, Editar (volta ao gerador com os mesmos produtos), Desativar (o site mostra "Ajustando ofertas") ou apagar.' },
    ],
  },
  {
    id: 'cliente', icone: 'Smartphone', titulo: 'O que o cliente vê', resumo: 'Jornal para folhear, nota e WhatsApp',
    passos: [
      { titulo: 'Jornal para folhear', texto: 'Pelo QR Code, pela tag NFC ou pelo link, o cliente abre o jornal no celular e vira as páginas com o dedo. Cada setor tem a sua aba.', foto: 'fotos-corrigidas-limpeza' },
      { titulo: 'Toque no produto', texto: 'Ao tocar num produto, abre a foto grande com o preço. "Anotar na nota" circula o produto e ele vai para a nota de compras.', foto: 'folhear-previa-produto' },
      { titulo: 'Nota de conferência', texto: 'A nota soma o total do que o cliente pretende comprar. Não é documento fiscal: serve para ele saber quanto vai gastar.', foto: 'nota-com-logo' },
      { titulo: 'Página do WhatsApp', texto: 'O QR verde do rodapé abre a página onde o cliente escolhe a loja e entra no grupo de ofertas dela.', foto: 'pagina-whatsapp-ofertas' },
      { titulo: 'Setor em ajuste', texto: 'Quando você desativa um setor, o cliente vê "Ajustando ofertas" no lugar das páginas, até você ativar de novo.', foto: 'folhear-ajustando-ofertas' },
    ],
  },
  {
    id: 'ofertas', icone: 'Tag', titulo: 'Ofertas, preços e cartazes', resumo: 'Desconto pelo vencimento e cartaz pronto',
    passos: [
      { titulo: 'Ofertas', texto: 'Em "Ofertas" ficam as promoções ativas e as sugestões do dia: produtos perto de vencer que ainda não têm oferta. Toque no "+" para criar.', foto: 'ofertas' },
      { titulo: 'Precificação automática', texto: 'Defina as faixas: faltando até 2 dias, 50% de desconto; até 5 dias, 30%... Confira a prévia e toque em "Aplicar ofertas".', foto: 'precificacao' },
      { titulo: 'Cartazes e etiquetas', texto: 'Em "Cartazes" você escolhe o modelo (Oferta, Mega Oferta, Black Friday...) e o tamanho (A3 a A7), ou etiquetas de gôndola, e imprime.', foto: 'cartazes' },
    ],
  },
  {
    id: 'resultados', icone: 'BarChart3', titulo: 'Resultados', resumo: 'Visitas, perdas e sustentabilidade',
    passos: [
      { titulo: 'Visitas', texto: 'Em "Visitas" você vê quantas pessoas abriram o jornal e a página de WhatsApp hoje, ontem e nos últimos 14 dias.' },
      { titulo: 'Relatórios', texto: 'Valor em estoque, economia gerada, perdas e o que trocar ou dar baixa por setor.', foto: 'relatorios' },
      { titulo: 'Sustentabilidade', texto: 'Quanto a gestão de validade evitou de desperdício, em quilos, CO₂ e refeições. Dá para baixar o relatório em PDF.', foto: 'sustentabilidade' },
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

function Capitulo({ cap, aberto, alternar }) {
  return (
    <section id={cap.id} className="overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
      <button type="button" onClick={alternar} aria-expanded={aberto} className="flex w-full items-center gap-3 p-4 text-left">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy text-white"><Icon name={cap.icone} size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-extrabold text-navy">{cap.titulo}</span>
          <span className="block text-sm text-ink-soft">{cap.resumo}</span>
        </span>
        <Icon name={aberto ? 'ChevronUp' : 'ChevronDown'} size={22} className="shrink-0 text-navy" />
      </button>
      {aberto && (
        <ol className="space-y-5 border-t border-navy/10 p-4">
          {cap.passos.map((p, i) => (
            <li key={p.titulo} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-start">
              <div>
                <p className="flex items-center gap-2 text-base font-bold text-ink"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-offer text-sm font-black text-navy">{i + 1}</span>{p.titulo}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{p.texto}</p>
              </div>
              {p.foto && <img src={F(p.foto)} alt={`Tela: ${p.titulo}`} loading="lazy" className="w-full rounded-xl border border-navy/10 shadow-sm" />}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export default function Manual() {
  const [aberto, setAberto] = useState(() => (typeof window !== 'undefined' && window.location.hash.split('?c=')[1]) || 'comecar')
  const primeira = useRef(true)
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return }
    document.getElementById(aberto)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [aberto])
  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24">
      <div className="rounded-2xl bg-navy p-5 text-white">
        <p className="text-sm font-bold uppercase tracking-widest text-offer">Manual do usuário</p>
        <h2 className="mt-1 text-2xl font-black">Como usar o ClawMarket, tela por tela</h2>
        <p className="mt-1 text-white/80">Toque num assunto para abrir o passo a passo com a foto de cada tela.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {CAPITULOS.map((c) => (
            <button key={c.id} type="button" onClick={() => setAberto(c.id)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold ${aberto === c.id ? 'bg-offer text-navy' : 'bg-white/10 text-white hover:bg-white/20'}`}>
              <Icon name={c.icone} size={15} /> {c.titulo}
            </button>
          ))}
          <Link to="/conheca" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#d81e29] px-3 text-sm font-bold text-white"><Icon name="PlayCircle" size={15} /> Ver o vídeo do ClawMarket</Link>
        </div>
      </div>
      {CAPITULOS.map((c) => <Capitulo key={c.id} cap={c} aberto={aberto === c.id} alternar={() => setAberto(aberto === c.id ? '' : c.id)} />)}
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
