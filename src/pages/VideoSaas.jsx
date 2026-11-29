import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { SimboloClawMarket } from '../components/MarcaClawMarket'
import VIDEOS from '../data/videosSaas.json'

// Vídeos narrados do ClawMarket como SaaS: tipografia cinética que acompanha a voz,
// cartões de vidro e um celular/tela em 3D. A linha do tempo (início e fim de cada fala)
// vem de src/data/videosSaas.json, medida a partir da narração. Usado para gravar o MP4.

const F = (nome) => `${import.meta.env.BASE_URL}manual/${nome}.webp`
import { TelaCelular } from '../lib/midiaCelular'
const limpa = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '')

function Palavras({ fala, t }) {
  const palavras = fala.t.split(' ')
  const total = fala.t.length
  const dur = Math.max(1, fala.fim - fala.ini)
  const marcados = (fala.destaque || []).map(limpa)
  let antes = 0
  return (
    <p className="vs-texto">
      {palavras.map((p, i) => {
        const quando = fala.ini + (antes / total) * dur * 0.92
        antes += p.length + 1
        const visivel = t >= quando
        const lp = limpa(p)
        const forte = lp && marcados.some((m) => m.split(' ').includes(lp))
        return <span key={i} className={`vs-pal ${visivel ? 'on' : ''} ${forte ? 'forte' : ''}`}>{p} </span>
      })}
    </p>
  )
}

function Telinha({ foto, tipo }) {
  if (tipo === 'celular') {
    return (
      <div className="vs-3d"><div className="vs-cel"><div className="vs-cel-tela"><TelaCelular nome={foto} /></div><span className="vs-cel-ilha" /></div></div>
    )
  }
  return (
    <div className="vs-3d"><div className="vs-tela"><div className="vs-tela-barra"><i /><i /><i /></div><img src={F(foto)} alt="" /></div></div>
  )
}

function Visual({ fala, cena }) {
  switch (fala.cena) {
    case 'gancho':
    case 'dor':
    case 'dor-inversa':
      return (
        <div className="vs-chips">
          {(fala.destaque || []).map((d, i) => (
            <span key={d} className={`vs-vidro vs-chip ${fala.cena !== 'gancho' ? 'risco' : ''}`} style={{ animationDelay: `${0.2 + i * 0.35}s` }}>{fala.cena === 'gancho' ? '⚠️' : '✕'} {d}</span>
          ))}
        </div>
      )
    case 'logo':
    case 'cta':
      return (
        <div className="vs-marca">
          <div className="vs-anel" />
          <div className="vs-logo"><SimboloClawMarket tamanho={150} /></div>
          {fala.cena === 'cta' && <span className="vs-vidro vs-botao">Cadastre seu mercado →</span>}
          {fala.cena === 'cta' && <span className="vs-url">claw-marketv2.vercel.app</span>}
        </div>
      )
    case 'dispositivos':
      return (
        <div className="vs-duo">
          <div className="vs-3d vs-duo-pc"><div className="vs-tela"><div className="vs-tela-barra"><i /><i /><i /></div><img src={F('inicio')} alt="" /></div></div>
          <div className="vs-3d vs-duo-cel"><div className="vs-cel"><div className="vs-cel-tela"><TelaCelular nome="jornal-digital" /></div><span className="vs-cel-ilha" /></div></div>
        </div>
      )
    case 'sync':
      return (
        <div className="vs-lojas">
          {['Loja Centro', 'Loja Vila', 'Loja Bairro'].map((l, i) => (
            <div key={l} className="vs-vidro vs-loja" style={{ animationDelay: `${0.15 + i * 0.25}s` }}>
              <span className="vs-ping" style={{ animationDelay: `${i * 0.4}s` }} />
              <b>{l}</b><span>atualizado agora</span>
            </div>
          ))}
        </div>
      )
    case 'celular':
      return <Telinha foto={fala.foto} tipo="celular" />
    default:
      return fala.foto ? <Telinha foto={fala.foto} /> : null
  }
}

export default function VideoSaas() {
  const { id } = useParams()
  const v = VIDEOS[id]
  const [t, setT] = useState(0)
  const ini = useRef(null)
  useEffect(() => {
    let raf
    const passo = (agora) => { if (ini.current === null) { ini.current = agora; window.__vsComecou = true } setT(agora - ini.current); raf = requestAnimationFrame(passo) }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [id])
  if (!v) return <div className="p-6 text-white" style={{ background: '#050f20', minHeight: '100vh' }}>{Object.keys(VIDEOS).map((k) => <p key={k}><a href={`#/video/${k}`}>{k}</a></p>)}</div>
  const k = Math.max(0, v.falas.findIndex((f, i) => t >= f.ini && (i === v.falas.length - 1 || t < v.falas[i + 1].ini)))
  const fala = v.falas[t < v.falas[0].ini ? 0 : k]
  const quente = fala.cena === 'gancho' || fala.cena === 'dor' || fala.cena === 'dor-inversa'
  return (
    <div className="vs" style={{ '--tom': quente ? '#ff4d57' : '#ffc928' }}>
      <style>{CSS}</style>
      <div className={`vs-fundo ${quente ? 'quente' : ''}`}><i /><i /><i /></div>
      <div className="vs-topo"><SimboloClawMarket tamanho={34} /><span>ClawMarket</span><em>SaaS para supermercados</em></div>
      <div className="vs-barra"><i style={{ width: `${Math.min(100, (t / v.total) * 100)}%` }} /></div>
      <div key={`${id}-${k}`} className="vs-cena">
        <Palavras fala={fala} t={t} />
        <div className="vs-visual"><Visual fala={fala} /></div>
      </div>
    </div>
  )
}

const CSS = `
.vs { position: fixed; inset: 0; overflow: hidden; color: #fff; background: #050f20; font-family: inherit }
.vs-fundo { position: absolute; inset: -20%; background: radial-gradient(60% 40% at 50% 20%, #17406f 0%, #071a33 55%, #030812 100%); transition: background .8s }
.vs-fundo.quente { background: radial-gradient(60% 40% at 50% 20%, #5a1420 0%, #1a0710 55%, #07030a 100%) }
.vs-fundo i { position: absolute; width: 60vmax; height: 60vmax; border-radius: 50%; filter: blur(70px); opacity: .45; animation: vs-blob 14s ease-in-out infinite alternate }
.vs-fundo i:nth-child(1) { left: -10%; top: 5%; background: #1f6fd6 }
.vs-fundo i:nth-child(2) { right: -15%; top: 35%; background: var(--tom); opacity: .28; animation-duration: 18s }
.vs-fundo i:nth-child(3) { left: 20%; bottom: -20%; background: #6d38d6; opacity: .3; animation-duration: 22s }
@keyframes vs-blob { to { transform: translate(8%, -6%) scale(1.15) } }
.vs-topo { position: absolute; left: 6%; top: 3.2%; display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px; z-index: 3 }
.vs-topo em { font-style: normal; font-size: 13px; font-weight: 700; padding: 4px 10px; border-radius: 99px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.18); backdrop-filter: blur(10px) }
.vs-barra { position: absolute; left: 6%; right: 6%; top: 1.6%; height: 4px; border-radius: 4px; background: rgba(255,255,255,.15); z-index: 3 }
.vs-barra i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #ffc928, #ff4d57) }
.vs-cena { position: absolute; inset: 9% 6% 5%; display: flex; flex-direction: column; gap: 4% }
.vs-texto { min-height: 34%; display: flex; flex-wrap: wrap; align-content: flex-start; font-size: clamp(34px, 8.6vw, 54px); font-weight: 900; line-height: 1.08; letter-spacing: -.02em }
.vs-pal { opacity: 0; transform: translateY(26px) scale(.96); filter: blur(8px); transition: opacity .28s ease, transform .38s cubic-bezier(.2,1.4,.4,1), filter .3s ease; white-space: pre }
.vs-pal.on { opacity: 1; transform: none; filter: none }
.vs-pal.forte { color: var(--tom); text-shadow: 0 0 30px color-mix(in srgb, var(--tom) 55%, transparent) }
.vs-visual { flex: 1; display: flex; align-items: center; justify-content: center; perspective: 1400px }
.vs-vidro { background: linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,.05)); border: 1px solid rgba(255,255,255,.22); backdrop-filter: blur(18px) saturate(140%); box-shadow: 0 20px 50px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.35) }
.vs-chips { display: flex; flex-direction: column; gap: 18px; align-items: center }
.vs-chip { font-size: 30px; font-weight: 800; padding: 16px 28px; border-radius: 22px; animation: vs-entra .6s cubic-bezier(.2,1.3,.4,1) both }
.vs-chip.risco { color: #ffd0d3; text-decoration: line-through; text-decoration-color: #ff4d57; text-decoration-thickness: 3px }
@keyframes vs-entra { from { opacity: 0; transform: translateY(40px) rotateX(-30deg) scale(.9) } }
.vs-3d { animation: vs-gira 7s ease-in-out infinite alternate, vs-surge .8s cubic-bezier(.2,1.1,.3,1) both; transform-style: preserve-3d }
@keyframes vs-gira { from { transform: rotateY(-16deg) rotateX(8deg) } to { transform: rotateY(14deg) rotateX(4deg) } }
@keyframes vs-surge { from { opacity: 0; transform: translateY(80px) rotateY(-40deg) scale(.85) } }
.vs-cel { position: relative; width: 300px; aspect-ratio: 390 / 844; border-radius: 46px; padding: 12px; background: linear-gradient(145deg, #3a3f4b, #0d0f15 60%, #2a2e38); box-shadow: 0 40px 80px rgba(0,0,0,.6), inset 0 0 0 2px rgba(255,255,255,.18), 18px 0 0 -6px #1a1d24 }
.vs-cel-tela { width: 100%; height: 100%; border-radius: 36px; overflow: hidden; background: #0b1220 }
.vs-cel-tela img, .vs-cel-tela video { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top }
.vs-cel-ilha { position: absolute; left: 50%; top: 22px; width: 90px; height: 24px; margin-left: -45px; border-radius: 14px; background: #000 }
.vs-tela { width: 680px; max-width: 86vw; border-radius: 20px; overflow: hidden; background: #0d1422; border: 1px solid rgba(255,255,255,.2); box-shadow: 0 40px 90px rgba(0,0,0,.6) }
.vs-tela-barra { height: 28px; display: flex; gap: 8px; align-items: center; padding: 0 14px; background: rgba(255,255,255,.08) }
.vs-tela-barra i { width: 11px; height: 11px; border-radius: 50%; background: rgba(255,255,255,.35) }
.vs-tela img { display: block; width: 100% }
.vs-duo { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center }
.vs-duo-pc .vs-tela { width: 560px }
.vs-duo-cel { position: absolute; right: 4%; bottom: 4%; }
.vs-duo-cel .vs-cel { width: 190px }
.vs-marca { position: relative; display: flex; flex-direction: column; align-items: center; gap: 26px }
.vs-anel { position: absolute; top: -40px; width: 300px; height: 300px; border-radius: 50%; border: 2px solid rgba(255,201,40,.35); animation: vs-anel 2.4s ease-out infinite }
@keyframes vs-anel { from { transform: scale(.6); opacity: 1 } to { transform: scale(1.5); opacity: 0 } }
.vs-logo { filter: drop-shadow(0 30px 50px rgba(0,0,0,.6)) drop-shadow(0 0 40px rgba(255,201,40,.35)); animation: vs-logo 1s cubic-bezier(.2,1.5,.4,1) both }
@keyframes vs-logo { from { opacity: 0; transform: scale(.3) rotate(-30deg) } }
.vs-botao { font-size: 30px; font-weight: 900; padding: 20px 34px; border-radius: 24px; color: #1a0a00; background: linear-gradient(135deg, #ffe08a, #ffc928); border: 0; animation: vs-entra .6s .5s both, vs-pulsa 1.6s 1.2s ease-in-out infinite }
@keyframes vs-pulsa { 50% { transform: scale(1.05) } }
.vs-url { font-size: 22px; font-weight: 700; color: rgba(255,255,255,.75) }
.vs-lojas { display: flex; flex-direction: column; gap: 18px; width: 82% }
.vs-loja { position: relative; display: flex; align-items: center; gap: 16px; padding: 22px 26px; border-radius: 22px; font-size: 26px; animation: vs-entra .6s cubic-bezier(.2,1.3,.4,1) both }
.vs-loja span:last-child { margin-left: auto; font-size: 18px; color: #7CFFB2; font-weight: 700 }
.vs-ping { width: 14px; height: 14px; border-radius: 50%; background: #7CFFB2; box-shadow: 0 0 0 0 rgba(124,255,178,.7); animation: vs-ping 1.4s ease-out infinite }
@keyframes vs-ping { to { box-shadow: 0 0 0 18px rgba(124,255,178,0) } }
`
