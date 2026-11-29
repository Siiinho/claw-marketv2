import { useEffect, useRef } from 'react'

// Telas dentro do celular dos vídeos e anúncios: fotos tiradas no próprio celular (390x844),
// então a tela aparece inteira, sem corte. O jornal digital é gravado de verdade, folheando
// (abas, produto, nota). Os nomes antigos (fotos do computador) caem na versão do celular.
const BASE = import.meta.env.BASE_URL
const CEL = new Set(['cadastro-endereco-exclusivo', 'cartazes', 'inicio', 'jornal-1-bipar', 'jornal-2-preco', 'jornal-3-campanha', 'jornal-4-publicar', 'meu-mercado', 'ofertas', 'pagina-whatsapp-ofertas', 'precificacao', 'produtos', 'relatorios', 'sustentabilidade', 'usuarios', 'validade', 'visitas'])
// de que segundo do vídeo do jornal cada cena começa
const NO_JORNAL = { 'jornal-digital': 2.5, 'fotos-corrigidas-limpeza': 2.5, 'jornal-previa': 2.5, 'folhear-previa-produto': 9.6, 'nota-com-logo': 11, 'folhear-circulado-na-nota': 11 }

export const VIDEO_JORNAL = `${BASE}manual/cel/jornal-digital.mp4`
export const CAPA_JORNAL = `${BASE}manual/cel/jornal-digital.webp`

export function midiaCelular(nome) {
  if (nome in NO_JORNAL) return { video: VIDEO_JORNAL, inicio: NO_JORNAL[nome], capa: CAPA_JORNAL }
  return { img: `${BASE}manual/${CEL.has(nome) ? 'cel/' : ''}${nome}.webp` }
}

// Uma tela: foto ou o vídeo do jornal (mudo, em loop, começando no ponto da cena).
export function TelaCelular({ nome, className = '', tocar = true }) {
  const m = midiaCelular(nome)
  const ref = useRef(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return undefined
    const ir = () => { try { v.currentTime = m.inicio } catch (_) { /* ainda sem metadados */ } if (tocar) v.play().catch(() => {}) }
    if (v.readyState >= 1) ir(); else v.addEventListener('loadedmetadata', ir, { once: true })
    if (!tocar) v.pause()
    return () => v.removeEventListener('loadedmetadata', ir)
  }, [m.inicio, tocar])
  if (m.video) return <video ref={ref} className={className} src={m.video} poster={m.capa} muted playsInline loop preload="auto" />
  return <img className={className} src={m.img} alt="" />
}

// para pré-carregar antes de gravar
export const TODAS_AS_TELAS = [...CEL].map((n) => `${BASE}manual/cel/${n}.webp`).concat(CAPA_JORNAL)
