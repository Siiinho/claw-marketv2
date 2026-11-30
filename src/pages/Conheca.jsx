import { useCallback, useEffect, useRef, useState } from 'react'
import { SimboloClawMarket } from '../components/MarcaClawMarket'

// "Conheça o ClawMarket": vídeo animado e interativo para quem nunca ouviu falar do produto.
// Cenas curtas em tela de celular (como um story): passa sozinho, toque à direita avança,
// à esquerda volta, segure para pausar. Termina com o botão para cadastrar o mercado.

import { TelaCelular } from '../lib/midiaCelular'
const DURACAO = 5200

const CENAS = [
  { id: 'gancho', fundo: 'linear-gradient(160deg,#3a0d12,#0b0f1d)', tom: '#ffd23f' },
  { id: 'perda', fundo: 'linear-gradient(160deg,#1b1f2b,#3a0d12)', tom: '#ff5a5f' },
  { id: 'marca', fundo: 'radial-gradient(120% 90% at 50% 25%,#17406f,#050f20)', tom: '#ffc928' },
  { id: 'monta', fundo: 'linear-gradient(160deg,#0b2445,#17406f)', tom: '#ffc928', fotos: ['jornal-1-bipar', 'jornal-2-preco', 'jornal-3-campanha', 'jornal-4-publicar'] },
  { id: 'folheia', fundo: 'linear-gradient(160deg,#08331b,#0b2445)', tom: '#7CFFB2', fotos: ['fotos-corrigidas-limpeza', 'folhear-previa-produto', 'nota-com-logo'] },
  { id: 'validade', fundo: 'linear-gradient(160deg,#3b2400,#0b2445)', tom: '#ffd23f', fotos: ['validade', 'produtos'] },
  { id: 'whats', fundo: 'linear-gradient(160deg,#0a5c22,#063212)', tom: '#ffffff', fotos: ['pagina-whatsapp-ofertas'] },
  { id: 'resultado', fundo: 'linear-gradient(160deg,#0b2445,#08331b)', tom: '#7CFFB2', fotos: ['sustentabilidade', 'relatorios'] },
  { id: 'cta', fundo: 'radial-gradient(120% 90% at 50% 30%,#d81e29,#5a0a10)', tom: '#ffd23f' },
]

export function Celular({ fotos, ativo, duracao = DURACAO }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    setI(0)
    if (!ativo || fotos.length < 2) return undefined
    const t = setInterval(() => setI((v) => (v + 1) % fotos.length), duracao / fotos.length)
    return () => clearInterval(t)
  }, [ativo, fotos, duracao])
  return (
    <div className="cmv-cel" aria-hidden="true">
      <div className="cmv-cel-tela">
        {fotos.map((f, k) => <TelaCelular key={f} nome={f} tocar={k === i} className={`cmv-cel-foto ${k === i ? 'on' : ''}`} />)}
      </div>
      <span className="cmv-cel-notch" />
    </div>
  )
}

function Cena({ cena, ativo }) {
  const t = (txt, atraso = 0, cls = '') => <span className={`cmv-sobe ${cls}`} style={{ animationDelay: `${atraso}s` }}>{txt}</span>
  switch (cena.id) {
    case 'gancho':
      return (
        <div className="cmv-centro">
          <div className="cmv-papeis" aria-hidden="true">{[0, 1, 2, 3, 4].map((k) => <i key={k} style={{ left: `${10 + k * 18}%`, animationDelay: `${k * 0.25}s` }} />)}</div>
          <p className="cmv-g">{t('Seu encarte', 0.1)}{t('ainda vai', 0.35)}{t('pro lixo?', 0.6, 'cmv-tom')}</p>
          <p className="cmv-sub">{t('O cliente pega na porta, olha uma vez e joga fora.', 1)}</p>
        </div>
      )
    case 'perda':
      return (
        <div className="cmv-centro">
          <p className="cmv-sub">{t('E enquanto isso, na gôndola…', 0.1)}</p>
          <p className="cmv-num cmv-sobe" style={{ animationDelay: '.4s' }}>R$ <Contador ativo={ativo} ate={4870} /></p>
          <p className="cmv-sub">{t('em produtos vencendo todo mês.*', 0.9)}</p>
          <p className="cmv-nota">{t('*exemplo de um mercado médio', 1.4)}</p>
        </div>
      )
    case 'marca':
      return (
        <div className="cmv-centro">
          <div className="cmv-logo"><SimboloClawMarket tamanho={110} /></div>
          <p className="cmv-g cmv-sobe" style={{ animationDelay: '.6s' }}>Claw<b style={{ color: cena.tom }}>Market</b></p>
          <p className="cmv-sub">{t('O jornal de ofertas digital que se monta sozinho.', 1)}</p>
        </div>
      )
    case 'monta':
      return <Bloco cena={cena} ativo={ativo} titulo={['Bipou,', 'pôs o preço,', 'publicou.']} sub="Em 4 passos o jornal sai pronto, com a arte da campanha e a sua logo." />
    case 'folheia':
      return <Bloco cena={cena} ativo={ativo} titulo={['O cliente', 'folheia', 'no celular.']} sub="Sem aplicativo. Ele toca no produto, anota e já sabe quanto vai gastar." />
    case 'validade':
      return <Bloco cena={cena} ativo={ativo} titulo={['Avisa antes', 'de vencer.']} sub="Bipe a gôndola: o que vence vira oferta no jornal, antes de virar perda." />
    case 'whats':
      return <Bloco cena={cena} ativo={ativo} titulo={['QR, tag NFC', 'e WhatsApp.']} sub="Cada loja com o seu grupo de ofertas. O jornal muda na hora, sem imprimir de novo." />
    case 'resultado':
      return <Bloco cena={cena} ativo={ativo} titulo={['Veja quem', 'abriu e quanto', 'você salvou.']} sub="Visitas por dia, perdas evitadas e relatório de sustentabilidade." />
    case 'cta':
    default:
      return (
        <div className="cmv-centro">
          <div className="cmv-logo"><SimboloClawMarket tamanho={84} /></div>
          <p className="cmv-g">{t('Seu mercado', 0.1)}{t('com jornal digital', 0.35)}{t('hoje.', 0.6, 'cmv-tom')}</p>
          <a href={`${import.meta.env.BASE_URL}vendas/`} className="cmv-botao cmv-sobe" style={{ animationDelay: '1s', position: 'relative', zIndex: 5 }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>Conhecer o ClawMarket</a>
          <p className="cmv-sub">{t('Cadastro em 5 minutos. Funciona no celular e no PC.', 1.3)}</p>
        </div>
      )
  }
}

function Bloco({ cena, ativo, titulo, sub }) {
  return (
    <div className="cmv-bloco">
      <p className="cmv-g cmv-g-menor">
        {titulo.map((l, k) => <span key={l} className={`cmv-sobe ${k === titulo.length - 1 ? 'cmv-tom' : ''}`} style={{ animationDelay: `${0.1 + k * 0.22}s`, color: k === titulo.length - 1 ? cena.tom : undefined }}>{l}</span>)}
      </p>
      <div className="cmv-entra"><Celular fotos={cena.fotos} ativo={ativo} /></div>
      <p className="cmv-sub cmv-sobe" style={{ animationDelay: '.8s' }}>{sub}</p>
    </div>
  )
}

function Contador({ ativo, ate }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!ativo) { setV(0); return undefined }
    let raf; const ini = performance.now()
    const passo = (t) => { const k = Math.min(1, (t - ini - 400) / 1400); setV(Math.max(0, Math.round(ate * (1 - (1 - k) ** 3)))); if (k < 1) raf = requestAnimationFrame(passo) }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [ativo, ate])
  return v.toLocaleString('pt-BR')
}

export default function Conheca() {
  const [i, setI] = useState(0)
  const [pausado, setPausado] = useState(false)
  const [rodada, setRodada] = useState(0)
  const segurou = useRef(null)
  const ultima = i === CENAS.length - 1
  const ir = useCallback((n) => { setI((v) => Math.max(0, Math.min(CENAS.length - 1, v + n))); setRodada((r) => r + 1) }, [])
  useEffect(() => { document.title = 'Conheça o ClawMarket' }, [])
  useEffect(() => {
    if (pausado || ultima) return undefined
    const t = setTimeout(() => ir(1), DURACAO)
    return () => clearTimeout(t)
  }, [i, pausado, ultima, ir, rodada])
  useEffect(() => {
    const k = (e) => { if (e.key === 'ArrowRight' || e.key === ' ') ir(1); if (e.key === 'ArrowLeft') ir(-1) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [ir])
  const cena = CENAS[i]
  return (
    <div className="cmv" style={{ background: '#05070d' }}>
      <style>{CSS}</style>
      <div className="cmv-palco" style={{ background: cena.fundo }}
        onPointerDown={() => { segurou.current = setTimeout(() => setPausado(true), 220) }}
        onPointerUp={(e) => {
          clearTimeout(segurou.current)
          if (pausado) { setPausado(false); return }
          const r = e.currentTarget.getBoundingClientRect()
          ir(e.clientX - r.left < r.width * 0.33 ? -1 : 1)
        }}
        role="region" aria-roledescription="vídeo" aria-label={`Conheça o ClawMarket, cena ${i + 1} de ${CENAS.length}`}>
        <div className="cmv-barras" aria-hidden="true">
          {CENAS.map((c, k) => (
            <span key={c.id}><i style={{ width: k < i ? '100%' : k > i ? '0%' : undefined, animation: k === i && !ultima ? `cmv-barra ${DURACAO}ms linear forwards` : undefined, animationPlayState: pausado ? 'paused' : 'running' }} key={`${k}-${rodada}`} /></span>
          ))}
        </div>
        <div className="cmv-topo"><SimboloClawMarket tamanho={26} /><span>ClawMarket</span>{pausado && <em>pausado</em>}</div>
        <div key={`${cena.id}-${rodada}`} className="cmv-cena"><Cena cena={cena} ativo={!pausado} /></div>
        <p className="cmv-dica" aria-hidden="true">{ultima ? 'Toque na esquerda para voltar' : 'Toque para avançar · segure para pausar'}</p>
      </div>
    </div>
  )
}

export const CSS = `
.cmv { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; color: #fff; font-family: inherit; overflow: hidden }
.cmv-palco { position: relative; width: min(100vw, calc(100dvh * 9 / 16)); height: min(100dvh, calc(100vw * 16 / 9)); overflow: hidden; user-select: none; touch-action: manipulation; transition: background .6s ease; box-shadow: 0 30px 80px rgba(0,0,0,.6) }
@media (min-width: 640px) { .cmv-palco { border-radius: 28px; height: min(92dvh, calc(100vw * 16 / 9)); width: min(100vw, calc(92dvh * 9 / 16)) } }
.cmv-barras { position: absolute; left: 12px; right: 12px; top: 12px; display: flex; gap: 4px; z-index: 5 }
.cmv-barras span { flex: 1; height: 3px; border-radius: 3px; background: rgba(255,255,255,.28); overflow: hidden }
.cmv-barras i { display: block; height: 100%; width: 0; background: #fff }
@keyframes cmv-barra { to { width: 100% } }
.cmv-topo { position: absolute; left: 14px; top: 24px; display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 14px; z-index: 5 }
.cmv-topo em { margin-left: 6px; font-style: normal; font-size: 11px; padding: 2px 8px; border-radius: 99px; background: rgba(255,255,255,.2) }
.cmv-cena { position: absolute; inset: 56px 0 44px; display: flex }
.cmv-centro, .cmv-bloco { margin: auto; width: 100%; padding: 0 26px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px }
.cmv-bloco { gap: 12px }
.cmv-g { font-size: clamp(34px, 10vw, 48px); font-weight: 900; line-height: 1.02; letter-spacing: -.02em; display: flex; flex-direction: column; text-shadow: 0 6px 24px rgba(0,0,0,.35) }
.cmv-g-menor { font-size: clamp(28px, 8.4vw, 40px) }
.cmv-tom { color: #ffd23f }
.cmv-sub { font-size: clamp(15px, 4.2vw, 18px); font-weight: 600; line-height: 1.35; color: rgba(255,255,255,.88); max-width: 320px }
.cmv-nota { font-size: 11px; color: rgba(255,255,255,.5) }
.cmv-num { font-size: clamp(52px, 15vw, 72px); font-weight: 900; color: #ff5a5f; letter-spacing: -.03em; text-shadow: 0 0 40px rgba(255,90,95,.45) }
.cmv-sobe { display: block; animation: cmv-sobe .55s cubic-bezier(.2,.9,.25,1) both }
@keyframes cmv-sobe { from { opacity: 0; transform: translateY(18px); filter: blur(4px) } }
.cmv-logo { filter: drop-shadow(0 16px 30px rgba(0,0,0,.5)); animation: cmv-logo .8s cubic-bezier(.2,1.5,.4,1) both }
@keyframes cmv-logo { from { opacity: 0; transform: scale(.3) rotate(-25deg) } }
.cmv-entra { width: 100%; display: flex; justify-content: center; animation: cmv-entra .7s .25s cubic-bezier(.2,.9,.25,1) both }
@keyframes cmv-entra { from { opacity: 0; transform: translateY(40px) rotate(-4deg) scale(.92) } }
.cmv-cel { position: relative; height: min(58vh, 660px); max-width: 88%; aspect-ratio: 390 / 844; border-radius: 34px; padding: 9px; background: linear-gradient(145deg,#2b2f3a,#0d0f15); box-shadow: 0 24px 50px rgba(0,0,0,.55), inset 0 0 0 1.5px rgba(255,255,255,.15); animation: cmv-boia 4s ease-in-out infinite }
@keyframes cmv-boia { 50% { transform: translateY(-6px) rotate(1deg) } }
.cmv-cel-tela { position: relative; width: 100%; height: 100%; border-radius: 26px; overflow: hidden; background: #e9eef5 }
.cmv-cel-foto { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; opacity: 0; transform: scale(1.06); transition: opacity .5s ease, transform 1.6s ease }
.cmv-cel-foto.on { opacity: 1; transform: scale(1) }
.cmv-cel-notch { position: absolute; left: 50%; top: 15px; width: 64px; height: 18px; margin-left: -32px; border-radius: 10px; background: #000 }
.cmv-papeis i { position: absolute; top: -60px; width: 54px; height: 72px; border-radius: 4px; background: linear-gradient(#fff 0 18%, #d81e29 18% 30%, #f3efe6 30%); box-shadow: 0 8px 18px rgba(0,0,0,.4); animation: cmv-cai 3.2s ease-in infinite; opacity: .75 }
@keyframes cmv-cai { 0% { transform: translateY(0) rotate(0) } 100% { transform: translateY(115vh) rotate(260deg) } }
.cmv-botao { margin-top: 8px; display: inline-flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 26px; border-radius: 18px; background: #ffd23f; color: #3a0d12; font-size: 19px; font-weight: 900; box-shadow: 0 12px 30px rgba(0,0,0,.35); animation: cmv-sobe .55s 1s both, cmv-pulsa 1.6s 1.8s ease-in-out infinite }
@keyframes cmv-pulsa { 50% { transform: scale(1.05) } }
.cmv-dica { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; font-size: 12px; color: rgba(255,255,255,.6) }
@media (prefers-reduced-motion: reduce) { .cmv *, .cmv-palco { animation-duration: .01s !important; animation-iteration-count: 1 !important; transition: none !important } .cmv-papeis { display: none } }
`
