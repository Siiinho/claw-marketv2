import { useRef, useState } from 'react'
import { useMarca, ehBengala } from '../lib/marca'
import { exportarPNG } from '../lib/exportar'
import { QrCode, linkJornal } from './cartazes/QrJornal'
import { Escalado } from './PaginaTemplate'
import { Botao, Icon, Secao } from './ui'
import logoBengala from '../assets/logo-bengala-transparente.png'
import marcaClawEscuro from '../assets/clawmarket-marca-escuro.png'
import marcaClawClaro from '../assets/clawmarket-marca-claro.png'

// Banners para divulgar o jornal de ofertas do mercado: logo do mercado, o endereço dele, o QR
// que abre o jornal e uma chamada para apontar a câmera. Três versões (Stories, Feed e cartaz
// para imprimir). No rodapé, a marca d'água do ClawMarket.
const FONTE = "'Arial Black', 'Arial', sans-serif"
const AMARELO = '#ffd21f'
const VERMELHO = '#e3141b'
const AZUL = '#082b4f'

const VERSOES = [
  { id: 'stories', nome: 'Stories e status', medida: '1080 x 1920', largura: 1080, altura: 1920 },
  { id: 'feed', nome: 'Feed (post quadrado)', medida: '1080 x 1080', largura: 1080, altura: 1080 },
  { id: 'cartaz', nome: 'Cartaz para imprimir (A4)', medida: 'A4 em pé', largura: 1240, altura: 1754 },
]

const enderecoCurto = (link) => link.replace(/^https?:\/\//, '').replace(/\/$/, '')

function Logo({ marca, altura, fundoClaro = true }) {
  const src = marca?.logo || (ehBengala(marca) ? logoBengala : null)
  if (src) return <img src={src} alt="" crossOrigin="anonymous" style={{ height: altura, maxWidth: altura * 3.2, objectFit: 'contain', display: 'block' }} />
  return <span style={{ fontFamily: FONTE, fontSize: altura * 0.42, color: fundoClaro ? AZUL : '#fff', textTransform: 'uppercase', lineHeight: 1 }}>{marca?.nome || 'Seu mercado'}</span>
}

// marca d'água: "feito com" + logo do ClawMarket, discreta
function MarcaDagua({ escuro = true, tamanho = 46 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: tamanho * 0.3, opacity: 0.78 }}>
      <span style={{ fontFamily: 'Arial, sans-serif', fontWeight: 700, fontSize: tamanho * 0.42, color: escuro ? 'rgba(255,255,255,.85)' : 'rgba(8,43,79,.75)' }}>Jornal digital feito com</span>
      <img src={escuro ? marcaClawEscuro : marcaClawClaro} alt="ClawMarket" style={{ height: tamanho, display: 'block' }} />
    </div>
  )
}

function Raios({ cor = 'rgba(255,255,255,.07)' }) {
  const fatias = Array.from({ length: 18 }, (_, i) => `${cor} ${i * 20}deg ${i * 20 + 10}deg, transparent ${i * 20 + 10}deg ${i * 20 + 20}deg`).join(',')
  return <div style={{ position: 'absolute', inset: '-40%', background: `conic-gradient(from 0deg at 50% 50%, ${fatias})` }} />
}

function CaixaQr({ link, tamanho, borda = 28 }) {
  return (
    <div style={{ background: '#fff', borderRadius: borda, padding: tamanho * 0.07, boxShadow: '0 18px 50px rgba(0,0,0,.35)', display: 'inline-block' }}>
      <QrCode texto={link} tamanho={tamanho} cor={AZUL} />
    </div>
  )
}

// ---------- 1. Stories (vertical) ----------
function BannerStories({ marca, link }) {
  const nome = marca?.nome || 'nosso mercado'
  return (
    <div style={{ width: 1080, height: 1920, position: 'relative', overflow: 'hidden', background: `linear-gradient(170deg, ${VERMELHO} 0%, #b90c12 55%, #7d070b 100%)`, fontFamily: FONTE, color: '#fff' }}>
      <Raios />
      <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '90px 80px 70px', textAlign: 'center' }}>
        <div style={{ background: '#fff', borderRadius: 40, padding: '28px 48px', boxShadow: '0 14px 40px rgba(0,0,0,.25)' }}><Logo marca={marca} altura={170} /></div>
        <div style={{ marginTop: 70, fontSize: 64, lineHeight: 1.05, textTransform: 'uppercase' }}>As ofertas do</div>
        <div style={{ fontSize: 96, lineHeight: 1.02, textTransform: 'uppercase', color: AMARELO, textShadow: '0 6px 0 rgba(0,0,0,.25)', marginTop: 8 }}>{nome}</div>
        <div style={{ fontSize: 64, lineHeight: 1.05, textTransform: 'uppercase', marginTop: 8 }}>no seu celular</div>
        <div style={{ marginTop: 70 }}><CaixaQr link={link} tamanho={520} borda={44} /></div>
        <div style={{ marginTop: 56, background: AMARELO, color: AZUL, borderRadius: 999, padding: '26px 56px', fontSize: 54, textTransform: 'uppercase', boxShadow: '0 10px 0 rgba(0,0,0,.2)' }}>Aponte a câmera aqui</div>
        <div style={{ marginTop: 34, fontFamily: 'Arial, sans-serif', fontWeight: 700, fontSize: 34, opacity: 0.95 }}>ou acesse<div style={{ fontSize: 31, whiteSpace: 'nowrap', marginTop: 6 }}>{enderecoCurto(link)}</div></div>
        <div style={{ marginTop: 'auto' }}><MarcaDagua escuro tamanho={66} /></div>
      </div>
    </div>
  )
}

// ---------- 2. Feed (quadrado) ----------
function BannerFeed({ marca, link }) {
  return (
    <div style={{ width: 1080, height: 1080, position: 'relative', overflow: 'hidden', background: AZUL, fontFamily: FONTE, color: '#fff' }}>
      <Raios cor="rgba(255,210,31,.06)" />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 210, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Logo marca={marca} altura={150} /></div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 210, height: 14, background: VERMELHO }} />
      <div style={{ position: 'absolute', left: 70, right: 70, top: 280, display: 'flex', alignItems: 'center', gap: 56 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'inline-block', background: VERMELHO, borderRadius: 14, padding: '10px 22px', fontSize: 34, textTransform: 'uppercase' }}>Novidade</div>
          <div style={{ marginTop: 26, fontSize: 70, lineHeight: 1.02, textTransform: 'uppercase' }}>Jornal de</div>
          <div style={{ fontSize: 70, lineHeight: 1.02, textTransform: 'uppercase', color: AMARELO }}>ofertas</div>
          <div style={{ fontSize: 70, lineHeight: 1.02, textTransform: 'uppercase' }}>online</div>
          <div style={{ marginTop: 26, fontFamily: 'Arial, sans-serif', fontWeight: 700, fontSize: 34, lineHeight: 1.25, color: 'rgba(255,255,255,.92)' }}>Atualizado na hora. Escaneie e confira antes de vir!</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <CaixaQr link={link} tamanho={380} borda={32} />
          <div style={{ marginTop: 22, color: AMARELO, fontSize: 36, textTransform: 'uppercase' }}>Escaneie aqui ↑</div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 70, right: 70, bottom: 120, background: AMARELO, color: AZUL, borderRadius: 22, padding: '20px 28px', fontFamily: 'Arial, sans-serif', fontWeight: 800, fontSize: 34, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{enderecoCurto(link)}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 34 }}><MarcaDagua escuro tamanho={50} /></div>
    </div>
  )
}

// ---------- 3. Cartaz A4 (imprimir e colar no caixa, na porta, na gôndola) ----------
function BannerCartaz({ marca, link }) {
  return (
    <div style={{ width: 1240, height: 1754, position: 'relative', overflow: 'hidden', background: '#fff', fontFamily: FONTE, color: AZUL }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 330, background: VERMELHO, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ background: '#fff', borderRadius: 36, padding: '24px 48px' }}><Logo marca={marca} altura={190} /></div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 330, height: 22, background: AMARELO }} />
      <div style={{ position: 'absolute', left: 80, right: 80, top: 400, textAlign: 'center' }}>
        <div style={{ fontSize: 92, lineHeight: 1.02, textTransform: 'uppercase' }}>Veja nossas</div>
        <div style={{ fontSize: 132, lineHeight: 1, textTransform: 'uppercase', color: VERMELHO }}>ofertas</div>
        <div style={{ fontSize: 66, lineHeight: 1.1, textTransform: 'uppercase', marginTop: 6 }}>no seu celular</div>
        <div style={{ marginTop: 44, display: 'flex', justifyContent: 'center' }}>
          <div style={{ border: `14px solid ${AZUL}`, borderRadius: 48, padding: 26 }}><QrCode texto={link} tamanho={470} cor={AZUL} /></div>
        </div>
        <div style={{ marginTop: 40, display: 'inline-block', background: AZUL, color: '#fff', borderRadius: 999, padding: '24px 60px', fontSize: 54, textTransform: 'uppercase' }}>📱 Aponte a câmera</div>
        <div style={{ marginTop: 26, fontFamily: 'Arial, sans-serif', fontWeight: 800, fontSize: 38, wordBreak: 'break-all' }}>{enderecoCurto(link)}</div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120, background: AZUL, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><MarcaDagua escuro tamanho={54} /></div>
    </div>
  )
}

const DESENHO = { stories: BannerStories, feed: BannerFeed, cartaz: BannerCartaz }

export default function BannerDivulgacao({ toast }) {
  const marca = useMarca()
  const link = linkJornal()
  const refs = useRef({})
  const [baixando, setBaixando] = useState(null)
  const slug = String(marca?.nome || 'mercado').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mercado'

  const baixar = async (v) => {
    setBaixando(v.id)
    try {
      await exportarPNG(refs.current[v.id], `divulgacao-${slug}-${v.id}`, { escala: 1 })
      toast?.('Banner baixado. Mande no WhatsApp, poste nas redes ou imprima.', 'sucesso')
    } catch (erro) {
      toast?.(erro.message || 'Não deu para gerar o banner. Tente de novo.', 'erro')
    } finally {
      setBaixando(null)
    }
  }

  return (
    <Secao titulo="Banners de divulgação" descricao="Com a logo do seu mercado, o endereço do seu jornal e o QR code. O cliente aponta a câmera e abre as ofertas.">
      <p className="mb-4 rounded-lg bg-cream px-3 py-2 text-sm text-ink">O QR abre <b className="break-all">{enderecoCurto(link)}</b>. Ele vale para sempre: cada jornal novo que você publica aparece no mesmo endereço.</p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {VERSOES.map((v) => {
          const Desenho = DESENHO[v.id]
          return (
            <div key={v.id} className="min-w-0 space-y-2">
              <div className="overflow-hidden rounded-xl shadow-[0_10px_30px_rgba(8,43,79,.14)] ring-1 ring-black/5">
                <Escalado largura={v.largura} altura={v.altura}>
                  <div ref={(el) => { refs.current[v.id] = el }}><Desenho marca={marca} link={link} /></div>
                </Escalado>
              </div>
              <p className="text-sm font-bold text-ink">{v.nome} <span className="font-normal text-ink-soft">· {v.medida}</span></p>
              <Botao onClick={() => baixar(v)} disabled={baixando !== null} className="min-h-12 w-full">
                <Icon name={baixando === v.id ? 'LoaderCircle' : 'Download'} size={17} className={baixando === v.id ? 'animate-spin' : ''} /> Baixar banner
              </Botao>
            </div>
          )
        })}
      </div>
    </Secao>
  )
}
