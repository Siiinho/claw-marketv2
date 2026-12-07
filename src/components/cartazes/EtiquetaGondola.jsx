import { formatBRL, partesPreco, seloDoCartaz } from '../../lib/utils'
import { ehBengala, useMarca } from '../../lib/marca'
import { unidadeDe } from '../PaginaTemplate'
import { QrCode } from './QrJornal'
import { mercadoAtual, MERCADO_PADRAO } from '../../lib/nuvem'
import logoBengala from '../../assets/logo.png'

// Etiqueta de gôndola 100 x 50 mm (modelo aprovado em 07/12/2026), 8 por folha A4.
// Bloco escuro à esquerda com o selo da oferta e a foto, nome e preço gigante no meio,
// logo do mercado e QR do jornal de ofertas do próprio mercado à direita.
// Três variantes do mesmo desenho:
// - amarela: colorida completa (fundo dourado, preço azul-marinho);
// - branca: fundo branco, preço vermelho;
// - termica: só preto, para impressora térmica (ex.: Elgin L42 Pro).
// A validade do produto nunca aparece. A logo é a da conta, a mesma do Meu mercado e do
// cabeçalho do app (config.mercado.logo). O Bengala sem logo enviada usa a logo oficial dele,
// como no Meu mercado. Mercado sem logo nenhuma: selo genérico "SUA LOGO AQUI".

export const ETIQUETA_MM = { largura: 100, altura: 50 }
export const PX_POR_MM = 96 / 25.4 // a folha A4 do app é desenhada a 96 dpi

export const MODELOS_ETIQUETA = [
  { id: 'classica', nome: 'Clássica', desc: 'Pequena, 24 por folha A4' },
  { id: 'amarela', nome: '100x50 Amarela', desc: 'Colorida completa, 8 por folha A4' },
  { id: 'branca', nome: '100x50 Branca', desc: 'Fundo branco, preço vermelho, 8 por folha' },
  { id: 'termica', nome: '100x50 Térmica', desc: 'Só preto, para Elgin L42 Pro, 8 por folha' },
]
export const modeloEtiquetaValido = (id) => (MODELOS_ETIQUETA.some((m) => m.id === id) ? id : 'classica')

const NAVY = '#0f1b2d'
const VERMELHO = '#D81E29'
const DOURADO = '#F2B544'
const PRETO = '#000000'

const CORES = {
  amarela: { fundo: DOURADO, bloco: NAVY, texto: NAVY, preco: NAVY, de: NAVY, destaque: VERMELHO, qrCartao: '#ffffff', qr: NAVY, borda: DOURADO },
  branca: { fundo: '#ffffff', bloco: NAVY, texto: NAVY, preco: VERMELHO, de: NAVY, destaque: VERMELHO, qrCartao: null, qr: NAVY, borda: DOURADO },
  termica: { fundo: '#ffffff', bloco: PRETO, texto: PRETO, preco: PRETO, de: PRETO, destaque: PRETO, qrCartao: null, qr: PRETO, borda: PRETO },
}

function LogoEtiqueta({ m, cor }) {
  const marca = useMarca()
  const contaBengala = marca ? ehBengala(marca) : mercadoAtual() === MERCADO_PADRAO
  const logo = marca?.logo || (contaBengala ? logoBengala : null)
  const caixa = { position: 'absolute', left: m(76), top: m(2.2), width: m(22), height: m(11) }
  const caixaLogo = { ...caixa, top: m(1.4), height: m(13.6) }
  if (logo) {
    return (
      <div style={{ ...caixaLogo, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <img src={logo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', filter: cor.qr === PRETO ? 'grayscale(1) contrast(1.4)' : undefined }} />
      </div>
    )
  }
  return (
    <div style={{
      ...caixa, boxSizing: 'border-box', border: `${m(0.6)}px dashed ${cor.destaque}`, borderRadius: m(2), background: '#ffffff',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: m(2.9), lineHeight: 1.05, textTransform: 'uppercase',
    }}>
      <span style={{ color: cor.texto }}>Sua logo</span>
      <span style={{ color: cor.destaque }}>Aqui</span>
    </div>
  )
}

export function EtiquetaGondola({ produto, variante = 'amarela', w = ETIQUETA_MM.largura * PX_POR_MM }) {
  const cor = CORES[variante] || CORES.amarela
  const termica = variante === 'termica'
  const k = w / ETIQUETA_MM.largura
  const m = (mm) => mm * k
  const selo = seloDoCartaz(produto)
  const nome = String(produto.nome || '').toUpperCase()
  const fonteNome = nome.length <= 22 ? 3.7 : nome.length <= 34 ? 3.1 : 2.6
  const { reais, centavos } = partesPreco(produto.precoJornal)
  const desconto = Number(produto.precoNormal) > Number(produto.precoJornal) + 0.009
  // O número grande encolhe quando o preço tem mais dígitos (área do preço: 33 a 75 mm).
  const fonteReais = Math.min(22, 21.5 / (reais.length * 0.62))
  // Selos longos ("Queima de estoque", "Leve mais, pague menos") encolhem para caber inteiros.
  const textoSelo = String(selo.texto || '')
  const fonteSelo = Math.min(termica ? 2 : 2.3, (termica ? 36 : 22) / (Math.max(1, textoSelo.length) * 0.72))
  const foto = produto.imagem || null

  const seloOferta = !selo.nenhum && (
    <div style={{
      display: 'inline-block', background: termica ? PRETO : VERMELHO, color: '#ffffff', border: termica ? 'none' : `${m(0.35)}px solid ${DOURADO}`,
      borderRadius: m(1), padding: `${m(0.45)}px ${m(textoSelo.length > 10 ? 1 : 1.6)}px`, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: m(fonteSelo),
      lineHeight: 1, letterSpacing: textoSelo.length > 10 ? '0.01em' : '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', maxWidth: termica ? m(40) : m(26), overflow: 'hidden',
    }}>{textoSelo}</div>
  )

  return (
    <div style={{ position: 'relative', width: m(100), height: m(50), overflow: 'hidden', background: cor.fundo, fontFamily: 'var(--font-sans)', color: cor.texto }}>
      {/* bloco escuro com selo e foto */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: m(30), height: m(50), background: cor.bloco }}>
        {!termica && seloOferta && <div style={{ position: 'absolute', left: 0, right: 0, top: m(1.8), textAlign: 'center' }}>{seloOferta}</div>}
        <div style={{
          position: 'absolute', left: m(3), right: m(2.8), top: termica ? m(4) : m(7.7), bottom: termica ? m(4) : m(4.2), background: '#ffffff', borderRadius: m(2),
          display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: m(1.2), boxSizing: 'border-box',
        }}>
          {foto && <img src={foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', filter: termica ? 'grayscale(1) contrast(1.3)' : undefined }} />}
        </div>
      </div>

      {/* nome e gramagem */}
      <div style={{ position: 'absolute', left: m(33), top: termica ? m(2.2) : m(2.8), width: m(41) }}>
        {termica && seloOferta && <div style={{ marginBottom: m(0.9) }}>{seloOferta}</div>}
        <div style={{
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: m(fonteNome), lineHeight: 1.05, maxHeight: m(fonteNome * 1.05 * 2),
          overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', wordBreak: 'break-word',
        }}>{nome}</div>
        {produto.gramagem && <div style={{ fontWeight: 800, fontSize: m(2.2), lineHeight: 1.2, marginTop: m(0.5), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{String(produto.gramagem).toUpperCase()}</div>}
      </div>

      {/* preço */}
      {desconto && (
        <div style={{ position: 'absolute', left: m(33), top: m(23.2), fontWeight: 800, fontSize: m(2.3), lineHeight: 1, color: cor.de, whiteSpace: 'nowrap' }}>
          De <span style={{ textDecoration: 'line-through' }}>{formatBRL(produto.precoNormal)}</span> por
        </div>
      )}
      <div style={{
        position: 'absolute', left: m(33), right: m(25), bottom: m(3.4), display: 'flex', alignItems: 'flex-start',
        fontFamily: 'var(--font-display)', fontWeight: 800, lineHeight: 0.8, color: cor.preco, fontVariantNumeric: 'tabular-nums',
      }}>
        <span style={{ fontSize: m(5.6), marginTop: m(1.4), marginRight: m(0.8) }}>R$</span>
        <span style={{ fontSize: m(fonteReais), letterSpacing: '-0.04em' }}>{reais}</span>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <span style={{ fontSize: m(8.6), marginTop: m(0.3) }}>,{centavos}</span>
          <span style={{
            background: cor.destaque, color: '#ffffff', borderRadius: m(0.8), fontSize: m(3.4), lineHeight: 1,
            padding: `${m(0.35)}px ${m(1)}px`, marginTop: m(0.6), marginLeft: m(0.6),
          }}>{unidadeDe(produto)}</span>
        </span>
      </div>

      {/* logo, QR do jornal e chamada */}
      <LogoEtiqueta m={m} cor={cor} />
      <div style={{
        position: 'absolute', left: m(76.4), top: m(16.8), width: m(21), height: m(21), background: cor.qrCartao || 'transparent', borderRadius: m(1.8),
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <QrCode tamanho={m(cor.qrCartao ? 18.6 : 20.5)} cor={cor.qr} fundo={cor.qrCartao || cor.fundo} />
      </div>
      <div style={{ position: 'absolute', left: m(75), width: m(24), top: m(41.2), textAlign: 'center', fontWeight: 800, fontSize: m(1.75), lineHeight: 1.15, color: cor.texto }}>
        Confira o jornal de ofertas no celular
      </div>

      {/* faixa de baixo */}
      <div style={{ position: 'absolute', left: m(30), right: 0, bottom: 0, height: m(1.8), background: cor.destaque }} />
    </div>
  )
}
