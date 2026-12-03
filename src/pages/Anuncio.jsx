import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { SimboloClawMarket } from '../components/MarcaClawMarket'
import { Celular, CSS as CSS_BASE } from './Conheca'
import TEMPO from '../data/anunciosTempo.json'

// Anúncios curtos (story 9:16) para lead frio, um por funcionalidade (ângulo):
// gancho do chefe bravo → a dor → "apresento a solução" → a funcionalidade funcionando →
// "e tem mais" (intercalando as outras) → CTA "Não perca tempo. Não jogue dinheiro no lixo."
// #/anuncio/<angulo> roda uma vez e para no CTA (?gravar=1 esconde a dica, para gravar o vídeo).

const MAIS = {
  validade: ['Avisa o que vence antes de virar perda', 'validade', 'produtos'],
  jornal: ['Jornal de ofertas pronto em 4 passos', 'jornal-1-bipar', 'jornal-previa'],
  cliente: ['Cliente folheia e anota no celular', 'folhear-previa-produto'],
  whats: ['QR, tag NFC e grupo de WhatsApp por loja', 'pagina-whatsapp-ofertas'],
  cartaz: ['Cartaz e etiqueta prontos para imprimir', 'cartazes', 'precificacao'],
  resultado: ['Visitas, perdas e relatório na mão', 'visitas', 'relatorios', 'sustentabilidade'],
}

export const ANGULOS = {
  validade: {
    nome: 'Validade e perdas',
    gancho: ['"Quem deixou', 'vencer tudo', 'isso de novo?!"'], emoji: '😡',
    dor: ['Todo mês é a mesma bronca:', 'produto vencido na gôndola,', 'dinheiro indo pro lixo.'], valor: 'R$ 3.200', valorTxt: 'jogados fora no mês (exemplo)',
    funcao: ['Bipou a gôndola,', 'o sistema avisa', 'o que vai vencer.'], fotos: ['validade', 'produtos', 'precificacao'],
    mais: ['jornal', 'cartaz', 'resultado'],
  },
  jornal: {
    nome: 'Jornal de ofertas',
    gancho: ['"Cadê o', 'encarte?! A oferta', 'começa amanhã!"'], emoji: '🤬',
    dor: ['Gráfica atrasada,', 'papel caro e preço errado', 'impresso em mil folhetos.'], valor: '3 dias', valorTxt: 'esperando o encarte ficar pronto',
    funcao: ['Bipou, pôs o preço,', 'escolheu a campanha:', 'publicado.'], fotos: ['jornal-1-bipar', 'jornal-2-preco', 'jornal-3-campanha', 'jornal-previa'],
    mais: ['cliente', 'whats', 'validade'],
  },
  cliente: {
    nome: 'Cliente no celular',
    gancho: ['"Ninguém lê', 'esse panfleto!', 'Tá tudo no chão!"'], emoji: '😤',
    dor: ['O folheto vai pra porta,', 'pro chão e pro lixo.', 'O cliente nem viu a oferta.'], valor: '9 de 10', valorTxt: 'folhetos jogados fora sem ler (exemplo)',
    funcao: ['O cliente folheia', 'no celular, toca no', 'produto e anota.'], fotos: ['fotos-corrigidas-limpeza', 'folhear-previa-produto', 'nota-com-logo'],
    mais: ['whats', 'jornal', 'resultado'],
  },
  whats: {
    nome: 'WhatsApp, QR e NFC',
    gancho: ['"De novo mandando', 'foto do encarte', 'um por um?!"'], emoji: '😠',
    dor: ['Print torto no grupo,', 'oferta que já acabou,', 'cliente perguntando preço.'], valor: '2 horas', valorTxt: 'por dia respondendo no WhatsApp (exemplo)',
    funcao: ['Um link por loja:', 'QR no caixa, tag na', 'gôndola, grupo no Zap.'], fotos: ['pagina-whatsapp-ofertas', 'fotos-corrigidas-limpeza'],
    mais: ['cliente', 'jornal', 'cartaz'],
  },
  cartaz: {
    nome: 'Cartazes e preços',
    gancho: ['"Até agora', 'fazendo cartaz', 'na mão?!"'], emoji: '😡',
    dor: ['Canetão, cartaz torto,', 'preço trocado,', 'e a oferta já começou.'], valor: '1 hora', valorTxt: 'por cartaz feito na mão (exemplo)',
    funcao: ['Escolhe o modelo,', 'o tamanho', 'e imprime.'], fotos: ['cartazes', 'precificacao', 'ofertas'],
    mais: ['validade', 'jornal', 'resultado'],
  },
  resultado: {
    nome: 'Relatórios',
    gancho: ['"Quanto a gente', 'perdeu esse mês?', 'Ninguém sabe?!"'], emoji: '🤬',
    dor: ['Sem número, sem controle:', 'a perda só aparece', 'no fim do mês.'], valor: '0', valorTxt: 'números para mostrar ao dono',
    funcao: ['Perdas, economia,', 'visitas e impacto', 'na mesma tela.'], fotos: ['relatorios', 'visitas', 'sustentabilidade', 'inicio'],
    mais: ['validade', 'cliente', 'whats'],
  },
}

const F = (nome) => `${import.meta.env.BASE_URL}manual/${nome}.webp`
const CENAS = [
  { id: 'gancho', ms: 3200, fundo: 'radial-gradient(120% 90% at 50% 30%,#7a0a12,#1a0306)' },
  { id: 'dor', ms: 3600, fundo: 'linear-gradient(160deg,#1b1f2b,#4a0b12)' },
  { id: 'solucao', ms: 4400, fundo: 'radial-gradient(120% 90% at 50% 25%,#17406f,#050f20)' },
  { id: 'funcao', ms: 5200, fundo: 'linear-gradient(160deg,#0b2445,#17406f)' },
  { id: 'trunfo', ms: 6200, fundo: 'radial-gradient(120% 90% at 50% 20%,#d81e29,#3a0509 70%)' },
  { id: 'mais0', ms: 2400, fundo: 'linear-gradient(160deg,#08331b,#0b2445)' },
  { id: 'mais1', ms: 2400, fundo: 'linear-gradient(160deg,#3b2400,#0b2445)' },
  { id: 'mais2', ms: 2400, fundo: 'linear-gradient(160deg,#0a5c22,#0b2445)' },
  { id: 'cta', ms: 4800, fundo: 'radial-gradient(120% 90% at 50% 30%,#d81e29,#5a0a10)' },
]
export const DURACAO_ANUNCIO = CENAS.reduce((s, c) => s + c.ms, 0)

const S = ({ children, d = 0, cls = '', style }) => <span className={`cmv-sobe ${cls}`} style={{ animationDelay: `${d}s`, ...style }}>{children}</span>

function Cena({ id, a }) {
  if (id === 'gancho') return (
    <div className="cmv-centro">
      <span className="cma-emoji" aria-hidden="true">{a.emoji}</span>
      <p className="cmv-g cma-treme">{a.gancho.map((l, k) => <S key={l} d={0.15 + k * 0.18} style={{ color: k === 1 ? '#ffd23f' : undefined }}>{l}</S>)}</p>
      <span className="cma-alerta" aria-hidden="true" />
    </div>
  )
  if (id === 'dor') return (
    <div className="cmv-centro">
      <p className="cmv-sub">{a.dor.map((l, k) => <S key={l} d={0.1 + k * 0.2}>{l}</S>)}</p>
      <p className="cmv-num"><S d={0.8}>{a.valor}</S></p>
      <p className="cmv-sub"><S d={1.1}>{a.valorTxt}</S></p>
      <div className="cma-lixo" aria-hidden="true">{['💸', '💸', '💸'].map((e, k) => <i key={k} style={{ animationDelay: `${1.2 + k * 0.3}s`, left: `${30 + k * 20}%` }}>{e}</i>)}<b>🗑️</b></div>
    </div>
  )
  if (id === 'solucao') return (
    <div className="cmv-centro">
      {/* copy do dono */}
      <p className="cmv-sub cma-copy"><S>Sem a ferramenta correta, alimentos acabam descartados</S><S d={0.35}>por falta da direção certa para evitar grandes perdas.</S></p>
      <div className="cmv-logo" style={{ animationDelay: '1.1s' }}><SimboloClawMarket tamanho={96} /></div>
      <p className="cmv-g"><S d={1.5}>Apresento o</S><S d={1.7} cls="cmv-tom">ClawMarket</S></p>
    </div>
  )
  if (id === 'funcao') return (
    <div className="cmv-bloco">
      <p className="cmv-g cmv-g-menor">{a.funcao.map((l, k) => <S key={l} d={0.1 + k * 0.2} style={{ color: k === a.funcao.length - 1 ? '#ffc928' : undefined }}>{l}</S>)}</p>
      <div className="cmv-entra"><Celular fotos={a.fotos} ativo duracao={5200} /></div>
    </div>
  )
  // o trunfo: o jornal digital de verdade, folheado no celular
  if (id === 'trunfo') return (
    <div className="cmv-bloco">
      <p className="cma-tag"><S>O trunfo</S></p>
      <p className="cmv-g cmv-g-menor"><S d={0.15}>Jornal digital</S><S d={0.35} cls="cmv-tom">do seu mercado</S></p>
      <div className="cmv-entra"><Celular fotos={['jornal-digital']} ativo duracao={6200} /></div>
      <p className="cmv-sub"><S d={0.8}>O cliente folheia, toca e anota na nota.</S></p>
    </div>
  )
  if (id.startsWith('mais')) {
    const k = Number(id.slice(4))
    const [txt, ...fotos] = MAIS[a.mais[k]]
    return (
      <div className="cmv-bloco">
        <p className="cma-tag"><S>E tem mais</S></p>
        <p className="cmv-g cmv-g-menor"><S d={0.15} cls="cmv-tom">{txt}</S></p>
        <div className="cmv-entra"><Celular fotos={fotos} ativo duracao={2400} /></div>
      </div>
    )
  }
  return (
    <div className="cmv-centro">
      <p className="cmv-g"><S d={0.1}>Não perca tempo.</S><S d={0.45} cls="cmv-tom">Não jogue dinheiro</S><S d={0.65} cls="cmv-tom">no lixo.</S></p>
      <div className="cmv-logo" style={{ animationDelay: '.9s' }}><SimboloClawMarket tamanho={72} /></div>
      <a href="#/login?novo=1" className="cmv-botao" style={{ animationDelay: '1.2s' }}>Cadastre seu mercado</a>
      <p className="cmv-sub"><S d={1.5}>claw-marketv2.vercel.app</S></p>
    </div>
  )
}

export default function Anuncio() {
  const { angulo } = useParams()
  const a = ANGULOS[angulo]
  const gravar = typeof window !== 'undefined' && /[?&]gravar=1/.test(window.location.hash)
  const [i, setI] = useState(0)
  useEffect(() => { document.title = a ? `ClawMarket · ${a.nome}` : 'ClawMarket'; if (a) window.__anComecou = true }, [a])
  useEffect(() => {
    if (!a || i >= CENAS.length - 1) return undefined
    const t = setTimeout(() => setI((v) => v + 1), ms(CENAS[i]))
    return () => clearTimeout(t)
  }, [i, a])
  if (!a) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-navy p-6 text-white">
        <p className="text-xl font-black">Anúncios do ClawMarket</p>
        {Object.entries(ANGULOS).map(([id, x]) => <Link key={id} to={`/anuncio/${id}`} className="w-full max-w-xs rounded-xl bg-white/10 px-4 py-3 text-center font-bold hover:bg-white/20">{x.nome}</Link>)}
      </div>
    )
  }
  const cena = CENAS[i]
  // com narração, cada cena dura o tempo da fala (src/data/anunciosTempo.json)
  function ms(c) { return TEMPO[angulo]?.[c.id] || c.ms }
  return (
    <div className="cmv" style={{ background: '#05070d' }}>
      <style>{CSS_BASE + CSS}</style>
      <div className="cmv-palco" style={{ background: cena.fundo }} onClick={() => setI((v) => Math.min(CENAS.length - 1, v + 1))}>
        <div className="cmv-barras" aria-hidden="true">
          {CENAS.map((c, k) => <span key={c.id}><i style={{ width: k < i ? '100%' : k > i ? '0%' : undefined, animation: k === i ? `cmv-barra ${ms(c)}ms linear forwards` : undefined }} /></span>)}
        </div>
        <div className="cmv-topo"><SimboloClawMarket tamanho={26} /><span>ClawMarket</span></div>
        <div key={cena.id} className="cmv-cena"><Cena id={cena.id} a={a} /></div>
        {!gravar && <p className="cmv-dica" aria-hidden="true">Toque para avançar</p>}
      </div>
    </div>
  )
}

const CSS = `
.cma-emoji { font-size: 96px; line-height: 1; filter: drop-shadow(0 10px 20px rgba(0,0,0,.5)); animation: cmv-logo .5s cubic-bezier(.2,1.6,.4,1) both, cma-bravo .35s .5s ease-in-out 4 }
@keyframes cma-bravo { 25% { transform: rotate(-8deg) scale(1.05) } 75% { transform: rotate(8deg) scale(1.05) } }
.cma-treme { animation: cma-treme .12s .9s linear 6 }
@keyframes cma-treme { 50% { transform: translateX(-3px) } }
.cma-alerta { position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 0 rgba(255,40,40,.0); animation: cma-alerta 1s ease-in-out infinite }
@keyframes cma-alerta { 50% { box-shadow: inset 0 0 90px 10px rgba(255,40,40,.45) } }
.cma-lixo { position: relative; width: 220px; height: 120px }
.cma-lixo b { position: absolute; left: 50%; bottom: 0; margin-left: -34px; font-size: 64px; line-height: 1 }
.cma-lixo i { position: absolute; top: 0; font-size: 34px; font-style: normal; opacity: 0; animation: cma-cai 1s ease-in forwards }
@keyframes cma-cai { 0% { opacity: 1; transform: translateY(-20px) rotate(0) } 100% { opacity: 0; transform: translateY(70px) rotate(40deg) scale(.6) } }
.cma-copy { font-size: clamp(17px, 4.8vw, 21px); font-weight: 800; color: #fff }
.cma-tag { font-size: 14px; font-weight: 900; letter-spacing: .2em; text-transform: uppercase; color: #fff; background: rgba(255,255,255,.14); padding: 6px 14px; border-radius: 99px }
`
