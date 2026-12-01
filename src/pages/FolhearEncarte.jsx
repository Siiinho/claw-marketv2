import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/ui'
import { SETORES, MERCADO_ENCARTE, formatBRL, noMercadoEncarte, dataISOmaisDias, plural, paraNumero } from '../lib/utils'
import { carregarEncartePublicado, assinarEncarte } from '../lib/encartePublico'
import { registrarVisita } from '../lib/nuvem'
import TelaAbertura, { guardarMarcaAbertura } from '../components/TelaAbertura'
import { temaCampanhaById, temasDoSetor } from '../lib/temasCampanha'
import { PaginaEncarte, paginarEncarte, tamanhoPagina } from '../components/JornalMercado'
import { ContextoEncarte } from '../components/ImagemProduto'
import { LOJAS } from '../data/seed'
import { MarcaContexto, useMarca, LogoOuNome } from '../lib/marca'
import logoPadrao from '../assets/logo.png'
import { useListaCompras } from './EncarteDigital'

// Protótipo: o encarte publicado para folhear como um jornal de verdade. As páginas são as mesmas do
// encarte (big idea, fundo da campanha e rodapé oficial), em qualquer layout. O cliente toca no produto,
// ele é circulado e entra na "nota" — uma nota de conferência que soma o total. Não é cupom fiscal
// nem leva a pagamento: é só para o cliente saber quanto vai gastar antes de chegar no caixa.

const LAYOUTS_VALIDOS = ['jornal', 'ancorado', 'grade', 'destaque']

// Som curto de papel virando (ruído filtrado), só depois de um toque.
let audio = null
let ruido = null // o ruído é gerado uma vez só e reaproveitado a cada virada
function somDePapel() {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    audio = audio || new (window.AudioContext || window.webkitAudioContext)()
    if (!ruido) {
      ruido = audio.createBuffer(1, Math.round(audio.sampleRate * 0.3), audio.sampleRate)
      const d = ruido.getChannelData(0)
      for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * (1 - t) ** 2 }
    }
    const src = audio.createBufferSource(); src.buffer = ruido
    const f = audio.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.7
    const g = audio.createGain(); g.gain.value = 0.16
    src.connect(f); f.connect(g); g.connect(audio.destination); src.start()
  } catch (_) { /* sem som */ }
}

// Página do encarte desenhada em tamanho real e reduzida para caber na folha.
function Folha({ children, k, largura, altura, lado = 'direita' }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-white">
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: largura, height: altura, transform: `scale(${k})` }}>{children}</div>
      {/* sombra da dobra do jornal */}
      <div className="pointer-events-none absolute inset-y-0 w-8" style={lado === 'esquerda' ? { right: 0, background: 'linear-gradient(to left, rgba(0,0,0,.28), transparent)' } : { left: 0, background: 'linear-gradient(to right, rgba(0,0,0,.28), transparent)' }} />
    </div>
  )
}

// A página pronta, guardada: virar a folha, anotar um produto ou abrir a prévia não redesenha o jornal.
const PaginaFolha = memo(function PaginaFolha({ k, largura, altura, lado, ...props }) {
  return <Folha k={k} largura={largura} altura={altura} lado={lado}><PaginaEncarte {...props} /></Folha>
})

// ---- a virada da folha: só transform e opacity, fora do React ----
// Curva cubic-bezier resolvida por bisseção, para amostrar a animação em quadros-chave.
function curvaBezier(x1, y1, x2, y2) {
  const b = (s, a, c) => 3 * a * s * (1 - s) ** 2 + 3 * c * s * s * (1 - s) + s ** 3
  return (t) => {
    let lo = 0, hi = 1, s = t
    for (let i = 0; i < 18; i++) { s = (lo + hi) / 2; if (b(s, x1, x2) < t) lo = s; else hi = s }
    return b(s, y1, y2)
  }
}
const EASE_FOLHA = curvaBezier(0.3, 0.7, 0.25, 1)
const DURACAO_FOLHA = 560
const luzDoAngulo = (ang) => Math.abs(Math.sin((ang / 180) * Math.PI))
// Pinta a folha num ângulo: gira a folha e acende as sombras (opacidade, sem repintar gradiente).
function pintarFolha(alvos, ang) {
  alvos.folha.style.transform = `rotateY(${ang}deg)`
  const luz = String(luzDoAngulo(ang))
  for (const el of alvos.luzes) el.style.opacity = luz
}
// Anima de um ângulo a outro. Com Web Animations a virada roda no compositor do celular e não trava
// quando o JavaScript está ocupado (carregando foto, por exemplo).
function animarFolha(alvos, de, para, aoFim) {
  const dur = Math.round(DURACAO_FOLHA * Math.max(0.35, Math.abs(para - de) / 180))
  if (!alvos.folha.animate) {
    let t0 = null, id = 0
    const passo = (t) => {
      t0 = t0 ?? t
      const x = Math.min(1, (t - t0) / dur)
      pintarFolha(alvos, de + (para - de) * EASE_FOLHA(x))
      if (x < 1) id = requestAnimationFrame(passo); else aoFim()
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }
  const N = 14
  const giro = [], luz = []
  for (let i = 0; i <= N; i++) {
    const ang = de + (para - de) * EASE_FOLHA(i / N)
    giro.push({ transform: `rotateY(${ang}deg)` })
    luz.push({ opacity: luzDoAngulo(ang) })
  }
  const opcoes = { duration: dur, fill: 'forwards' }
  const anims = [alvos.folha.animate(giro, opcoes), ...alvos.luzes.map((el) => el.animate(luz, opcoes))]
  let acabou = false
  anims[0].onfinish = () => {
    acabou = true
    pintarFolha(alvos, para)
    anims.forEach((a) => a.cancel())
    aoFim()
  }
  return () => { if (!acabou) anims.forEach((a) => a.cancel()) }
}

// ---------- setor desativado pela loja ----------
function AjustandoOfertas({ largura, altura, setor, outras, onEscolher, titulo = 'Ajustando ofertas' }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center rounded-b-xl bg-white px-6 text-center text-[#111]" style={{ width: largura, height: altura }}>
      <svg viewBox="-12 -22 144 124" className="cm-carrinho h-32 w-36" aria-hidden="true">
        <g transform="rotate(-20 60 80)">
          <path d="M14 22h14l12 44h48l10-32H34" fill="none" stroke="#1f2937" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="46" cy="80" r="7" fill="#1f2937" />
          <circle cx="82" cy="80" r="7" fill="#1f2937" />
        </g>
        <circle cx="96" cy="88" r="5" fill="#d81e29" className="cm-carrinho-item" />
        <rect x="104" y="80" width="9" height="12" rx="2" fill="#ffd23f" className="cm-carrinho-item" style={{ animationDelay: '.15s' }} />
        <line x1="6" y1="96" x2="116" y2="96" stroke="#d1d5db" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <p className="mt-4 text-[26px] font-black leading-tight">{titulo}</p>
      <p className="mt-2 max-w-[300px] text-[15px] leading-snug text-[#555]">
        {setor ? <>Estamos arrumando as ofertas de <strong className="text-[#111]">{setor.nome}</strong>.</> : 'Estamos arrumando as ofertas.'} Esta página muda sozinha quando elas voltarem.
      </p>
      {outras.length > 0 && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {outras.slice(0, 5).map((a) => (
            <button key={a.id} type="button" onClick={() => onEscolher(a.id)} className="min-h-11 rounded-full bg-[#f1f3f5] px-4 text-[14px] font-bold text-[#111] active:scale-[.97]">{a.nome}</button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- prévia do produto (antes de anotar) ----------
function PreviaProduto({ produto: p, naNota, onAnotar, onFechar }) {
  const preco = paraNumero(p.precoJornal) || paraNumero(p.precoNormal)
  const de = paraNumero(p.precoNormal)
  const temDe = de > preco + 0.009
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={p.nome}>
      <button type="button" aria-label="Fechar" onClick={onFechar} className="cm-previa-fundo absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="cm-previa relative w-full max-w-[400px] rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#111] shadow-2xl sm:rounded-3xl">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/5 text-[#333]"><Icon name="X" size={20} /></button>
        <div className="flex h-56 items-center justify-center rounded-2xl bg-white">
          {p.imagem ? <img src={p.imagem} alt={p.nome} className="max-h-full max-w-full object-contain" /> : <Icon name="Package" size={64} className="text-[#999]" />}
        </div>
        <p className="mt-3 text-[17px] font-extrabold uppercase leading-tight">{p.nome}</p>
        {p.gramagem && <p className="text-[14px] text-[#555]">{p.gramagem}</p>}
        <div className="mt-2 flex items-end gap-2">
          {temDe && <span className="pb-1 text-[15px] text-[#777] line-through">{formatBRL(de)}</span>}
          <span className="text-[34px] font-black leading-none text-[#d81e29]">{formatBRL(preco)}</span>
          {p.unidade && <span className="pb-1 text-[14px] text-[#555]">/{p.unidade}</span>}
        </div>
        <button type="button" onClick={onAnotar}
          className={`mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-[17px] font-bold ${naNota ? 'border-2 border-[#d81e29] text-[#d81e29]' : 'bg-[#1f2937] text-white'}`}>
          <Icon name={naNota ? 'X' : 'ReceiptText'} size={20} className={naNota ? '' : 'text-[#ffd23f]'} />
          {naNota ? 'Tirar da nota' : 'Anotar na nota'}
        </button>
      </div>
    </div>
  )
}

// ---------- a nota (lista de compras) ----------
function LogoNota() {
  const marca = useMarca()
  if (marca && !marca.logo && !/bengala/i.test(marca.nome || '')) return null
  return <div className="mb-1 flex justify-center"><LogoOuNome marca={marca} padrao={logoPadrao} className="block h-20 w-auto max-w-[75%] object-contain" style={{ filter: "grayscale(1) contrast(1.25)" }} /></div>
}
const linha = (n = 32) => '-'.repeat(n)
const semRS = (v) => formatBRL(v).replace('R$', '').trim()
function Nota({ compras, loja, aberta, setAberta, ultimo, largura, barraRef, pulo }) {
  const total = compras.lista.reduce((s, i) => s + (Number(i.preco) || 0) * (Number(i.qtd) || 1), 0)
  const unidades = compras.lista.reduce((s, i) => s + (Number(i.qtd) || 1), 0)
  const fonte = '"Courier New", ui-monospace, monospace'
  return (
    <>
      {aberta && <button type="button" aria-label="Fechar a nota" onClick={() => setAberta(false)} className="fixed inset-0 z-30 bg-black/40" />}
      <div className="relative z-40" style={{ width: largura }}>
        {/* a nota sai da "impressora" */}
        {aberta && (
          <div className="cm-nota-sai absolute bottom-full left-1/2 mb-[-4px] max-h-[70vh] w-[min(380px,calc(100vw-24px))] -translate-x-1/2 overflow-y-auto bg-[#fdfdf8] px-4 pb-7 pt-4 text-[#222] shadow-[0_10px_30px_rgba(0,0,0,.35)]"
            style={{ fontFamily: fonte, clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 8px), 95% 100%, 90% calc(100% - 8px), 85% 100%, 80% calc(100% - 8px), 75% 100%, 70% calc(100% - 8px), 65% 100%, 60% calc(100% - 8px), 55% 100%, 50% calc(100% - 8px), 45% 100%, 40% calc(100% - 8px), 35% 100%, 30% calc(100% - 8px), 25% 100%, 20% calc(100% - 8px), 15% 100%, 10% calc(100% - 8px), 5% 100%, 0 calc(100% - 8px))' }}>
            <LogoNota />
            <p className="text-center text-[15px] font-bold uppercase">{loja.nome}</p>
            {loja.endereco && <p className="text-center text-[12px] leading-tight">{loja.endereco}</p>}
            <p className="mt-1 text-center text-[12px]">{new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
            <p className="overflow-hidden whitespace-nowrap text-center text-[12px]">{linha()}</p>
            <p className="text-center text-[13px] font-bold">NOTA DE CONFERÊNCIA</p>
            <p className="text-center text-[11px]">NÃO É DOCUMENTO FISCAL</p>
            <p className="overflow-hidden whitespace-nowrap text-center text-[12px]">{linha()}</p>
            {compras.lista.length === 0 ? (
              <p className="py-4 text-center text-[13px] leading-snug">Toque nos produtos do jornal.<br />Cada um sai aqui, com o preço.</p>
            ) : (
              <ul className="text-[13px] leading-snug">
                {compras.lista.map((i, n) => (
                  <li key={i.id} className={`py-1.5 ${i.id === ultimo ? 'cm-nota-linha' : ''}`}>
                    <div className="flex gap-2"><span>{String(n + 1).padStart(3, '0')}</span><span className="min-w-0 flex-1 uppercase">{i.nome}</span></div>
                    <div className="flex items-center gap-1.5 pl-9">
                      <button type="button" onClick={() => (Number(i.qtd) > 1 ? compras.mudar(i.id, { qtd: Number(i.qtd) - 1 }) : compras.remover(i.id))} aria-label={`Menos ${i.nome}`} className="flex h-9 w-9 items-center justify-center border border-[#222]/40 text-lg">−</button>
                      <span className="w-6 text-center">{i.qtd || 1}</span>
                      <button type="button" onClick={() => compras.mudar(i.id, { qtd: (Number(i.qtd) || 1) + 1 })} aria-label={`Mais ${i.nome}`} className="flex h-9 w-9 items-center justify-center border border-[#222]/40 text-lg">+</button>
                      <span className="ml-1 whitespace-nowrap">x {semRS(i.preco)}</span>
                      <span className="ml-auto whitespace-nowrap font-bold">{semRS((Number(i.preco) || 0) * (Number(i.qtd) || 1))}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="overflow-hidden whitespace-nowrap text-center text-[12px]">{linha()}</p>
            <div className="flex justify-between text-[13px]"><span>QTD. ITENS</span><span>{unidades}</span></div>
            <div className="flex justify-between text-[20px] font-bold"><span>TOTAL R$</span><span>{semRS(total)}</span></div>
            <p className="overflow-hidden whitespace-nowrap text-center text-[12px]">{linha()}</p>
            <p className="text-center text-[11px] leading-snug">Preços do jornal de ofertas, válidos enquanto durarem os estoques. Confira no caixa.</p>
            {compras.lista.length > 0 && (
              <button type="button" onClick={() => { compras.limparTudo(); setAberta(false) }} className="mx-auto mt-3 block min-h-10 px-3 text-[13px] underline">Rasgar a nota e começar de novo</button>
            )}
          </div>
        )}
        {/* a "impressora": sempre à mão, com o total */}
        <button key={pulo} ref={barraRef} type="button" onClick={() => setAberta((v) => !v)} aria-expanded={aberta}
          className={`${pulo ? 'cm-nota-pula ' : ''}relative flex min-h-14 w-full items-center gap-3 rounded-b-2xl bg-[#1f2937] px-4 text-left text-white shadow-[0_8px_20px_rgba(0,0,0,.35)]`}>
          <span aria-hidden="true" className="absolute inset-x-6 top-1.5 h-1 rounded-full bg-black/70" />
          <Icon name="ReceiptText" size={24} className="shrink-0 text-[#ffd23f]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight">Minha nota</span>
            <span className="block text-[13px] leading-tight text-white/80">{compras.lista.length ? plural(unidades, 'item anotado', 'itens anotados') : 'Toque no produto para anotar'}</span>
          </span>
          <span className="num-tab shrink-0 text-xl font-black text-[#ffd23f]">{formatBRL(total)}</span>
        </button>
      </div>
    </>
  )
}

export default function FolhearEncarte() {
  const [encarte, setEncarte] = useState(null)
  const [atualizado, setAtualizado] = useState(false)
  // terminou de procurar e o mercado ainda não publicou nenhum jornal (sem isso a abertura ficava para sempre)
  const [semJornal, setSemJornal] = useState(false)
  useEffect(() => { if (encarte) guardarMarcaAbertura(encarte.marca || null) }, [encarte])
  useEffect(() => { if (encarte) document.title = `Ofertas · ${encarte.marca?.nome || 'Bengala Supermercado'}` }, [encarte])
  useEffect(() => { registrarVisita('jornal') }, [])
  const compras = useListaCompras()
  useEffect(() => {
    let ativo = true
    let versao = null
    const carregar = async () => {
      const novo = await carregarEncartePublicado().catch(() => null)
      if (!ativo) return
      if (!novo) { if (versao === null) setSemJornal(true); return }
      setSemJornal(false)
      if (novo.versao === versao) return
      if (versao !== null) { setAtualizado(true); setTimeout(() => ativo && setAtualizado(false), 5000) }
      versao = novo.versao
      setEncarte(novo)
    }
    carregar()
    const parar = assinarEncarte(carregar)
    return () => { ativo = false; parar() }
  }, [])

  // O layout é o que a loja escolheu no gerador. O cliente só escolhe o setor, e cada setor sai com a
  // campanha e o período dele, como no site do cliente.
  const loja = encarte?.loja || LOJAS[0]
  const hoje = dataISOmaisDias(0)
  const todos = useMemo(() => {
    if (!encarte) return []
    const pausados = new Set(encarte.pausados || [])
    // ofertas do dia viram uma faixa própria no jornal; a de um dia que já passou volta a ser da semana
    return (encarte.itens || [])
      .filter((p) => !pausados.has(p.setor) && (!p.soMercado || noMercadoEncarte(p, hoje)))
      .map((p) => (noMercadoEncarte(p, hoje) ? p : { ...p, encarteMercadoDia: null }))
  }, [encarte, hoje])
  const pausadosSet = useMemo(() => new Set(encarte?.pausados || []), [encarte])
  const doDia = useMemo(() => todos.filter((p) => p.encarteMercadoDia && encarte?.mostrarMercado !== false), [todos, encarte])
  const daSemana = useMemo(() => todos.filter((p) => !p.soMercado), [todos])
  const abas = [
    ...(doDia.length ? [{ id: MERCADO_ENCARTE.id, nome: 'Ofertas de hoje', n: doDia.length }] : []),
    ...(encarte?.mostrarGeral !== false && daSemana.length ? [{ id: 'todas', nome: 'Todas', n: daSemana.length }] : []),
    ...SETORES.map((s) => ({ id: s.id, nome: s.nome, n: daSemana.filter((p) => p.setor === s.id).length, ajuste: pausadosSet.has(s.id) && (encarte?.itens || []).some((p) => p.setor === s.id) })).filter((a) => a.n || a.ajuste),
  ]
  const [abaEscolhida, setAbaEstado] = useState(null)
  const direcao = useRef(1)
  const ordemAbas = useRef([])
  const aba = abas.some((a) => a.id === abaEscolhida) ? abaEscolhida : abas.find((a) => a.id === 'todas')?.id || abas[0]?.id
  const ehHoje = aba === MERCADO_ENCARTE.id
  ordemAbas.current = abas.map((a) => a.id)
  const setAba = (id) => {
    const de = ordemAbas.current.indexOf(aba), para = ordemAbas.current.indexOf(id)
    direcao.current = para >= de ? 1 : -1
    setAbaEstado(id)
  }
  const semOfertas = Boolean(encarte) && !abas.length
  const emAjuste = semOfertas || abas.find((a) => a.id === aba)?.ajuste || (!abas.some((a) => !a.ajuste) && pausadosSet.size > 0)
  const itens = useMemo(() => (ehHoje ? doDia : aba === 'todas' ? daSemana : daSemana.filter((p) => p.setor === aba)), [ehHoje, doDia, daSemana, aba])
  const layoutProprio = encarte?.layoutsSetor?.[aba]
  const layout = LAYOUTS_VALIDOS.includes(layoutProprio) ? layoutProprio : ehHoje ? 'jornal' : LAYOUTS_VALIDOS.includes(encarte?.layout) ? encarte.layout : 'grade'
  const temaGeral = temaCampanhaById(encarte?.tema)
  const tema = aba && aba !== 'todas'
    ? temaCampanhaById(encarte?.temasSetor?.[aba] || (encarte?.temasV === 2 ? encarte?.tema : temasDoSetor(aba)[0]?.id) || encarte?.tema)
    : temaGeral
  const periodoDaAba = useMemo(() => {
    if (ehHoje) { const dias = doDia.map((p) => p.encarteMercadoDia).sort(); return { periodoDe: dias[0], periodoAte: dias[dias.length - 1] } }
    const p = encarte?.periodosSetor?.[aba]
    return p?.de ? { periodoDe: p.de, periodoAte: p.ate || p.de } : { periodoDe: encarte?.periodoDe, periodoAte: encarte?.periodoAte }
  }, [ehHoje, doDia, encarte, aba])
  const paginas = useMemo(() => paginarEncarte(itens, layout), [itens, layout])
  const tamanho = tamanhoPagina(layout)
  const n = paginas.length


  // ---- nota ----
  const [notaAberta, setNotaAberta] = useState(false)
  const [ultimo, setUltimo] = useState(null)
  const marcados = useMemo(() => new Set(compras.lista.map((i) => i.id)), [compras.lista])
  const contexto = useMemo(() => ({ semFundo: false, marcados }), [marcados])
  // Tocar no produto abre a prévia; "Anotar" circula o produto na página e ele voa até a nota.
  const [previa, setPrevia] = useState(null)
  const [voo, setVoo] = useState(null)
  const [notaPulo, setNotaPulo] = useState(0)
  const toque = useRef({ x: 0, y: 0 })
  const notaRef = useRef(null)
  const tocarProduto = useCallback((p) => setPrevia({ produto: p, x: toque.current.x, y: toque.current.y }), [])
  const anotar = useCallback(() => {
    if (!previa) return
    const p = previa.produto
    const tinha = compras.tem(p.id)
    compras.alternar({ ...p, precoJornal: paraNumero(p.precoJornal) || paraNumero(p.precoNormal) })
    setPrevia(null)
    if (tinha) return
    setUltimo(String(p.id))
    try { navigator.vibrate?.(30) } catch (_) { /* sem vibrar */ }
    const alvo = notaRef.current?.getBoundingClientRect()
    const reduzido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!alvo || reduzido) { setNotaPulo((v) => v + 1); return }
    // primeiro a caneta circula (0,5 s), depois a foto voa para a nota
    const id = Date.now()
    setTimeout(() => setVoo({ id, img: p.imagem, de: { x: previa.x, y: previa.y }, para: { x: alvo.left + 34, y: alvo.top + alvo.height / 2 } }), 450)
    setTimeout(() => { setVoo((v) => (v?.id === id ? null : v)); setNotaPulo((v) => v + 1) }, 450 + 700)
  }, [previa, compras])

  // ---- tamanho: uma página no celular, duas abertas no PC ----
  const palcoRef = useRef(null)
  const [tela, setTela] = useState({ w: 360, h: 640 })
  useEffect(() => {
    const medir = () => setTela({ w: window.innerWidth, h: window.innerHeight })
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])
  const duplo = tela.w >= 900 && tela.w > tela.h
  const k = Math.min((tela.w - (duplo ? 24 : 0)) / (tamanho.largura * (duplo ? 2 : 1)), (tela.h - 40 - 56 - 12) / tamanho.altura)
  const W = Math.round(tamanho.largura * k)
  const H = Math.round(tamanho.altura * k)

  // ---- folhas: no celular cada página é uma folha; no PC, frente e verso ----
  const nFolhas = duplo ? Math.ceil(n / 2) : n
  const frente = (f) => (duplo ? 2 * f : f)
  const verso = (f) => (duplo ? 2 * f + 1 : null)
  const [virada, setVirada] = useState(0)
  useEffect(() => { setVirada(0) }, [aba])
  useEffect(() => { setVirada((v) => Math.min(v, Math.max(0, duplo ? nFolhas : nFolhas - 1))) }, [nFolhas, duplo])
  const ultimoDuplo = useRef(duplo)
  useEffect(() => {
    if (ultimoDuplo.current === duplo) return
    setVirada((v) => (duplo ? Math.ceil(v / 2) : Math.max(0, 2 * v - 1)))
    ultimoDuplo.current = duplo
  }, [duplo])

  const reduzido = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // giro: { folha, volta } enquanto o dedo arrasta; com { de, para } a folha anima até o fim.
  // O ângulo nunca passa pelo React: as folhas ficam montadas e só o transform muda.
  const [giro, setGiro] = useState(null)
  const arrasto = useRef(null)
  const folhasRef = useRef(new Map())
  const alvosDe = (f) => {
    const folha = folhasRef.current.get(f)
    if (!folha) return null
    const luzes = [...folha.querySelectorAll(':scope > div > [data-luz="folha"]')]
    const debaixo = folhasRef.current.get(f + 1)?.querySelector(':scope > div > [data-luz="base"]')
    if (debaixo) luzes.push(debaixo)
    return { folha, luzes }
  }
  // no PC dá para virar a última folha (o verso dela fica aberto à esquerda)
  const podeIr = duplo ? virada < nFolhas && frente(virada) + 1 < n : virada < nFolhas - 1
  const podeVoltar = virada > 0
  // no fim de um setor, virar a página leva para o próximo setor (e voltar, para o anterior)
  const abaVizinha = (passo) => ordemAbas.current[ordemAbas.current.indexOf(aba) + passo]
  const ir = useCallback(() => {
    if (giro) return
    if (!podeIr) { const prox = abaVizinha(1); if (prox) { somDePapel(); setAba(prox) } return }
    somDePapel()
    if (reduzido) { setVirada((v) => v + 1); return }
    setGiro({ folha: virada, de: 0, para: -180 })
  }, [podeIr, giro, virada, reduzido, aba]) // eslint-disable-line react-hooks/exhaustive-deps
  const voltar = useCallback(() => {
    if (giro) return
    if (!podeVoltar) { const ant = abaVizinha(-1); if (ant) { somDePapel(); setAba(ant) } return }
    somDePapel()
    if (reduzido) { setVirada((v) => v - 1); return }
    setGiro({ folha: virada - 1, volta: true, de: -180, para: 0 })
  }, [podeVoltar, giro, virada, reduzido, aba]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!giro || giro.para === undefined) return undefined
    const fim = () => { setVirada(giro.para === -180 ? giro.folha + 1 : giro.folha); setGiro(null) }
    const alvos = alvosDe(giro.folha)
    if (!alvos || reduzido) { if (alvos) pintarFolha(alvos, giro.para); fim(); return undefined }
    return animarFolha(alvos, giro.de, giro.para, fim)
  }, [giro]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'ArrowRight') ir(); else if (e.key === 'ArrowLeft') voltar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [ir, voltar])

  // arrastar: a folha segue o dedo (um transform por quadro); soltar depois de um terço termina a virada
  const aoTocar = (e) => {
    if (giro) return
    if (!vizinhas) setVizinhas(true)
    arrasto.current = { x0: e.clientX, caixa: palcoRef.current.getBoundingClientRect(), ativo: false, id: e.pointerId, quadro: 0 }
  }
  const aoMover = (e) => {
    const a = arrasto.current
    if (!a || a.id !== e.pointerId) return
    const dx = e.clientX - a.x0
    if (!a.ativo) {
      if (Math.abs(dx) < 12) return
      if (dx < 0 && podeIr) a.sentido = 'ir'
      else if (dx > 0 && podeVoltar) a.sentido = 'voltar'
      else {
        // arrastou além da última (ou da primeira) página: vira para o setor vizinho
        arrasto.current = null
        const vizinha = abaVizinha(dx < 0 ? 1 : -1)
        if (vizinha) { somDePapel(); setAba(vizinha) }
        return
      }
      a.folha = a.sentido === 'ir' ? virada : virada - 1
      a.alvos = alvosDe(a.folha)
      if (!a.alvos) { arrasto.current = null; return }
      a.ativo = true
      somDePapel()
      setGiro({ folha: a.folha, volta: a.sentido === 'voltar' })
      try { palcoRef.current.setPointerCapture(e.pointerId) } catch (_) { /* segue sem captura */ }
    }
    a.p = Math.max(0, Math.min(1, Math.abs(dx) / (W * (duplo ? 1.6 : 1.1))))
    a.ang = a.sentido === 'ir' ? -180 * a.p : -180 + 180 * a.p
    // vários eventos de toque no mesmo quadro viram uma pintura só
    if (!a.quadro) a.quadro = requestAnimationFrame(() => { a.quadro = 0; pintarFolha(a.alvos, a.ang) })
  }
  const aoSoltar = (e) => {
    const a = arrasto.current
    arrasto.current = null
    if (!a?.ativo) {
      // toque na beirada da página (fora de um produto) também vira
      if (a && !e.target.closest('button')) {
        const x = e.clientX - a.caixa.left
        if (x > a.caixa.width * 0.85) ir()
        else if (x < a.caixa.width * 0.15) voltar()
      }
      return
    }
    if (a.quadro) cancelAnimationFrame(a.quadro)
    // o fim do arrasto não pode virar um toque no produto
    const bloquear = (ev) => { ev.stopPropagation(); ev.preventDefault() }
    window.addEventListener('click', bloquear, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', bloquear, { capture: true }), 60)
    const passou = a.p > 0.33
    const para = a.sentido === 'ir' ? (passou ? -180 : 0) : (passou ? 0 : -180)
    setGiro({ folha: a.folha, volta: a.sentido === 'voltar', de: a.ang, para })
  }

  // As folhas vizinhas já ficam montadas embaixo, prontas para virar sem travar no começo.
  // Elas entram um instante depois da página aberta, para não pesar na troca de setor.
  const [vizinhas, setVizinhas] = useState(false)
  useEffect(() => {
    setVizinhas(false)
    const ocioso = window.requestIdleCallback || ((fn) => setTimeout(fn, 120))
    const cancelar = window.cancelIdleCallback || clearTimeout
    const id = ocioso(() => setVizinhas(true), { timeout: 400 })
    return () => cancelar(id)
  }, [aba, layout])

  const encarteDaPagina = encarte ? periodoDaAba : null
  const fundoDoTema = encarte?.fundos?.[tema.id] || (tema.id === encarte?.tema ? encarte?.fundo : null) || null
  const pagina = (i, lado) => (i === null || i === undefined || i < 0 || i >= n ? null : (
    <PaginaFolha k={k} largura={tamanho.largura} altura={tamanho.altura} lado={lado} tema={tema} pagina={paginas[i]} encarte={encarteDaPagina} loja={loja} layout={layout} numero={i + 1} total={n} onAbrir={tocarProduto} escalaLogo={encarte?.escalaLogo} fundo={fundoDoTema} />
  ))
  const paginaDireita = (f) => (f < nFolhas && frente(f) < n ? frente(f) : null)
  const paginaEsquerda = (f) => (duplo && f > 0 ? verso(f - 1) : null)
  const g = giro
  const baseDireita = g ? (g.volta ? paginaDireita(virada) : paginaDireita(virada + 1)) : paginaDireita(virada)
  const baseEsquerda = g ? (g.volta ? paginaEsquerda(virada - 1) : paginaEsquerda(virada)) : paginaEsquerda(virada)
  // folhas montadas: a aberta, a de baixo (para ir) e a(s) já virada(s) (para voltar)
  const janela = []
  const mostrarVizinhas = vizinhas || Boolean(g)
  for (let f = Math.max(0, virada - (duplo ? 2 : 1)); f <= Math.min(nFolhas - 1, virada + 1); f++) {
    if (mostrarVizinhas || f === virada || (duplo && f === virada - 1)) janela.push(f)
  }
  const LUZ = 'pointer-events-none absolute inset-0'
  const numeroAtual = duplo ? (virada === 0 ? 1 : Math.min(n, 2 * virada)) : virada + 1
  const doisAbertos = duplo && virada > 0 && numeroAtual < n
  // jornal fechado (só a capa) ou no fim (só a última): centraliza a página que está aberta
  const soDireita = duplo && !g && virada === 0
  const soEsquerda = duplo && !g && virada > 0 && baseDireita === null
  // abas e nota acompanham a largura do que está aberto (uma página ou as duas)
  const larguraAberta = duplo && !soDireita && !soEsquerda ? W * 2 : W
  const [dica, setDica] = useState(true)
  useEffect(() => { if (virada > 0) setDica(false) }, [virada])

  return (
    <MarcaContexto.Provider value={encarte?.marca || null}>
    <ContextoEncarte.Provider value={contexto}>
      <div className="fixed inset-0 select-none overflow-hidden text-white" style={{ background: tema.fundo }}>
        <style>{`
          .cm-nota-sai { animation: cm-nota-sai .35s cubic-bezier(.2,.8,.2,1) both; transform-origin: bottom }
          @keyframes cm-nota-sai { from { transform: translateY(40px) scaleY(.6); opacity: 0 } to { transform: none; opacity: 1 } }
          .cm-nota-linha { animation: cm-nota-linha .7s ease-out both }
          @keyframes cm-nota-linha { from { background: #fff3b0; clip-path: inset(0 0 100% 0) } to { background: transparent; clip-path: inset(0) } }
          .cm-carrinho g { transform-box: fill-box; transform-origin: 30% 90%; animation: cm-tomba 2.6s ease-in-out infinite }
          @keyframes cm-tomba { 0%, 100% { rotate: 0deg } 50% { rotate: -5deg } }
          .cm-carrinho-item { animation: cm-rola 2.6s ease-in-out infinite }
          @keyframes cm-rola { 0%, 100% { transform: translateX(0) } 50% { transform: translateX(3px) } }
          /* fogo contornando a aba "Ofertas de hoje": borda em brasa que pulsa + chamas na beirada de cima */
          .cm-aba-fogo { position: relative; isolation: isolate; overflow: visible }
          .cm-aba-fogo::before { content: ""; position: absolute; inset: -2px -2px 0; border-radius: 18px 18px 0 0; padding: 2.5px 2.5px 0; z-index: -1; pointer-events: none;
            background: linear-gradient(90deg, #ff3d00, #ffb300, #ff6d00, #ffd54f, #ff3d00) 0 0 / 300% 100%;
            -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;
            filter: drop-shadow(0 0 4px rgba(255,120,0,.9)); animation: cm-brasa 2.4s linear infinite, cm-brilha 1.1s ease-in-out infinite alternate }
          .cm-chamas { position: absolute; left: 4px; right: 4px; top: -15px; height: 18px; pointer-events: none; z-index: -1;
            background:
              radial-gradient(6px 13px at 6% 100%, #ffd54f 0 40%, #ff6d00 60%, transparent 75%),
              radial-gradient(7px 17px at 20% 100%, #ffe082 0 35%, #ff3d00 62%, transparent 76%),
              radial-gradient(6px 12px at 35% 100%, #ffd54f 0 40%, #ff6d00 60%, transparent 75%),
              radial-gradient(8px 18px at 50% 100%, #ffe082 0 35%, #ff3d00 62%, transparent 76%),
              radial-gradient(6px 13px at 65% 100%, #ffd54f 0 40%, #ff6d00 60%, transparent 75%),
              radial-gradient(7px 17px at 80% 100%, #ffe082 0 35%, #ff3d00 62%, transparent 76%),
              radial-gradient(6px 12px at 94% 100%, #ffd54f 0 40%, #ff6d00 60%, transparent 75%);
            transform-origin: bottom; filter: blur(.4px) drop-shadow(0 0 3px rgba(255,90,0,.8)); animation: cm-chama .55s ease-in-out infinite alternate; will-change: transform }
          @keyframes cm-brasa { to { background-position: 300% 0 } }
          @keyframes cm-brilha { from { filter: drop-shadow(0 0 3px rgba(255,110,0,.7)) } to { filter: drop-shadow(0 0 8px rgba(255,150,0,1)) } }
          @keyframes cm-chama { 0% { transform: scaleY(.85) skewX(-4deg); opacity: .85 } 50% { transform: scaleY(1.1) skewX(3deg); opacity: 1 } 100% { transform: scaleY(.95) skewX(-2deg) translateY(-1px); opacity: .9 } }
          @media (prefers-reduced-motion: reduce) { .cm-aba-fogo::before, .cm-chamas { animation: none } }
          .cm-troca-d { transform-origin: left center; animation: cm-troca-d .55s cubic-bezier(.2,.75,.25,1) both; will-change: transform }
          .cm-troca-e { transform-origin: right center; animation: cm-troca-e .55s cubic-bezier(.2,.75,.25,1) both; will-change: transform }
          @keyframes cm-troca-d { from { opacity: .35; transform: perspective(1600px) rotateY(-62deg) } 60% { opacity: 1 } }
          @keyframes cm-troca-e { from { opacity: .35; transform: perspective(1600px) rotateY(62deg) } 60% { opacity: 1 } }
          .cm-nota-pula { animation: cm-nota-pula .45s cubic-bezier(.3,1.6,.5,1) }
          @keyframes cm-nota-pula { 0% { transform: scale(1) } 35% { transform: scale(1.05) } 100% { transform: scale(1) } }
          .cm-previa-fundo { animation: cm-aparece .2s ease-out both }
          .cm-previa { animation: cm-previa .28s cubic-bezier(.2,.9,.25,1) both }
          @keyframes cm-aparece { from { opacity: 0 } }
          @keyframes cm-previa { from { opacity: 0; transform: translateY(24px) scale(.96) } }
          .cm-voo { position: fixed; z-index: 70; width: 84px; height: 84px; pointer-events: none; border-radius: 16px; background: #fff; padding: 6px; box-shadow: 0 10px 24px rgba(0,0,0,.35); offset-rotate: 0deg; animation: cm-voo .7s cubic-bezier(.55,0,.75,.4) forwards }
          @keyframes cm-voo { 0% { offset-distance: 0%; transform: scale(1) } 100% { offset-distance: 100%; transform: scale(.25); opacity: .6 } }
          @media (prefers-reduced-motion: reduce) { .cm-troca-d, .cm-troca-e { animation: cm-aparece .2s both } .cm-carrinho g, .cm-carrinho-item, .cm-nota-sai, .cm-nota-linha, .cm-nota-pula, .cm-previa, .cm-previa-fundo, .cm-voo { animation: none } }
        `}</style>
        {/* a campanha ao fundo, escurecida, para o jornal saltar */}
        <div className="pointer-events-none absolute inset-0 bg-black/55" />

        {!encarte && semJornal ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-8 text-center" role="status">
            <Icon name="Newspaper" className="h-12 w-12 text-amber-300" />
            <p className="text-xl font-extrabold">O jornal de ofertas ainda não saiu</p>
            <p className="max-w-xs text-base text-white/80">Assim que o mercado publicar, as ofertas aparecem aqui sozinhas. Pode deixar esta página aberta.</p>
          </div>
        ) : !encarte ? (
          <TelaAbertura />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
            {/* abas presas no topo do jornal: layout (protótipo) e a página */}
            <div className="flex h-14 items-end gap-1.5 overflow-x-auto px-0.5 transition-[width] duration-300 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ width: larguraAberta }}>
              {abas.map((a) => (
                <button key={a.id} type="button" onClick={(e) => { setAba(a.id); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }} aria-pressed={aba === a.id}
                  className={`${a.id === MERCADO_ENCARTE.id ? 'cm-aba-fogo ' : ''}shrink-0 whitespace-nowrap rounded-t-2xl border border-b-0 px-3.5 text-[13px] font-bold backdrop-blur-xl backdrop-saturate-150 transition-[background-color,height,color,transform] duration-200 ease-out active:scale-[.96] ${aba === a.id ? 'h-10 border-white/70 bg-white/80 text-[#111] shadow-[inset_0_1px_0_rgba(255,255,255,.9)]' : 'h-9 border-white/25 bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.35)] hover:bg-white/25'}`}>
                  {a.id === MERCADO_ENCARTE.id && <><span aria-hidden="true" className="cm-chamas" /><span aria-hidden="true" className="mr-1 text-[#d81e29]">★</span></>}{a.nome} {a.ajuste ? <Icon name="Wrench" size={13} className={`inline ${aba === a.id ? 'text-[#b3261e]' : 'text-white/80'}`} aria-label="ajustando" /> : <span className={aba === a.id ? 'text-[#555]' : 'text-white/75'}>{a.n}</span>}
                </button>
              ))}
            </div>
            <div key={aba} className={direcao.current > 0 ? 'cm-troca-d' : 'cm-troca-e'}>
            {emAjuste ? (
              <AjustandoOfertas largura={larguraAberta} altura={H} setor={semOfertas ? null : SETORES.find((s) => s.id === aba)} titulo={semOfertas ? 'Novas ofertas chegando' : 'Ajustando ofertas'} outras={abas.filter((a) => !a.ajuste)} onEscolher={setAba} />
            ) : (
            <div
              ref={palcoRef}
              key={duplo ? 'pc' : 'celular'}
              onPointerDownCapture={(e) => { toque.current = { x: e.clientX, y: e.clientY } }}
              onPointerDown={aoTocar}
              onPointerMove={aoMover}
              onPointerUp={aoSoltar}
              onPointerCancel={aoSoltar}
              className="relative touch-pan-y"
              style={{ width: duplo ? W * 2 : W, height: H, transform: soDireita ? `translateX(${-W / 2}px)` : soEsquerda ? `translateX(${W / 2}px)` : 'none', transition: 'transform .45s ease' }}
              aria-roledescription="jornal"
              aria-label={`Jornal de ofertas, página ${numeroAtual} de ${n}`}
            >
              {/* sombra do jornal na mesa: box-shadow parado embaixo das folhas (o drop-shadow repintava a cada quadro) */}
              {duplo && baseEsquerda !== null && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 shadow-[0_14px_26px_rgba(0,0,0,.5)]" style={{ width: W }} />}
              {baseDireita !== null && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 shadow-[0_14px_26px_rgba(0,0,0,.5)]" style={{ left: duplo ? W : 0, width: W }} />}
              {/* as folhas ficam numa camada própria, abaixo das setas e etiquetas */}
              <div className="absolute inset-0" style={{ zIndex: 0, perspective: `${W * 3}px` }}>
              {janela.map((f) => {
                const virou = f < virada
                const girando = g?.folha === f
                // no celular a folha já virada sai de cena (ela ficaria fora do jornal, à esquerda)
                const oculta = !duplo && virou && !girando
                const temVerso = duplo ? verso(f) < n : f >= virada - 1 && f <= virada
                return (
                  <div key={f} ref={(el) => { if (el) folhasRef.current.set(f, el); else folhasRef.current.delete(f) }} className="absolute inset-y-0"
                    style={{ left: duplo ? W : 0, width: W, transformStyle: 'preserve-3d', transformOrigin: 'left center', transform: `rotateY(${virou ? -180 : 0}deg)`, zIndex: girando && duplo ? 2000 : virou ? 500 + f : 500 - f, visibility: oculta ? 'hidden' : undefined, willChange: 'transform' }}>
                    <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                      {pagina(frente(f))}
                      <div data-luz="base" className={LUZ} style={{ opacity: 0, background: 'linear-gradient(to right, rgba(0,0,0,.4), transparent 60%)' }} />
                      <div data-luz="folha" className={LUZ} style={{ opacity: 0, background: 'linear-gradient(to left, rgba(255,255,255,.22), rgba(0,0,0,.32))' }} />
                    </div>
                    {temVerso && (
                      <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                        {duplo
                          ? pagina(verso(f), 'esquerda')
                          : <div className="absolute inset-0 bg-[#f4f1ea]"><div className="absolute inset-0 opacity-[.13]" style={{ transform: 'scaleX(-1)' }}>{pagina(frente(f))}</div></div>}
                        <div data-luz="folha" className={LUZ} style={{ opacity: 0, background: 'linear-gradient(to right, rgba(255,255,255,.2), rgba(0,0,0,.3))' }} />
                      </div>
                    )}
                  </div>
                )
              })}
              </div>
              {duplo && !soDireita && !soEsquerda && <div className="pointer-events-none absolute inset-y-0 z-10" style={{ left: W - 1, width: 2, background: 'rgba(0,0,0,.35)' }} />}
              {/* setas presas nas laterais do jornal */}
              {podeVoltar && <button type="button" onClick={voltar} aria-label="Página anterior" className="absolute left-1.5 top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-lg hover:bg-black/75"><Icon name="ChevronLeft" size={28} /></button>}
              {podeIr && <button type="button" onClick={ir} aria-label="Próxima página" className="absolute right-1.5 top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-lg hover:bg-black/75"><Icon name="ChevronRight" size={28} /></button>}
              {dica && podeIr && <span style={{ left: duplo ? (soDireita ? W * 1.5 : W) : W / 2 }} className="pointer-events-none absolute bottom-3 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-3 py-1.5 text-[13px] font-semibold text-white">Arraste para virar a página →</span>}
              {n > 1 && <span style={{ right: soDireita ? 8 : soEsquerda ? W + 8 : 8 }} className="pointer-events-none absolute bottom-2 z-20 rounded-full bg-black/60 px-2 py-0.5 text-[12px] font-bold text-white">{doisAbertos ? `${numeroAtual}–${numeroAtual + 1}` : numeroAtual} / {n}</span>}
              {atualizado && <span className="pointer-events-none absolute right-2 top-2 z-20 rounded-full bg-[#ffd23f] px-2.5 py-1 text-[12px] font-bold text-[#222]">Atualizado agora</span>}
            </div>
            )}
            </div>
            {/* a nota presa embaixo do jornal */}
            <Nota compras={compras} loja={loja} aberta={notaAberta} setAberta={setNotaAberta} ultimo={ultimo} largura={larguraAberta} barraRef={notaRef} pulo={notaPulo} />
          </div>
        )}
        {previa && <PreviaProduto produto={previa.produto} naNota={compras.tem(previa.produto.id)} onAnotar={anotar} onFechar={() => setPrevia(null)} />}
        {voo && (
          <img key={voo.id} src={voo.img} alt="" aria-hidden="true" className="cm-voo object-contain"
            style={{ left: 0, top: 0, offsetPath: `path("M ${voo.de.x} ${voo.de.y} Q ${(voo.de.x + voo.para.x) / 2} ${Math.min(voo.de.y, voo.para.y) - 120} ${voo.para.x} ${voo.para.y}")` }} />
        )}
      </div>
    </ContextoEncarte.Provider>
    </MarcaContexto.Provider>
  )
}
