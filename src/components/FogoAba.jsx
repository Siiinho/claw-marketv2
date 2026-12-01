import { useEffect, useRef } from 'react'

// Fogo de verdade em volta de uma aba: simulação de chamas (o "fogo do Doom") num canvas
// pequeno. As chamas nascem na borda de cima e nas laterais da aba e sobem tremulando; o miolo
// fica limpo para o texto. Pausa fora da tela e fica parado para quem prefere menos movimento.
const ESCALA = 2 // cada célula do fogo vira 2x2 pixels (mais leve e com cara de chama)
const ALTO = 30 // espaço acima da aba para as chamas subirem (px)
const LADO = 8 // espaço de cada lado (px)
const PALETA = (() => {
  const cores = [
    [0, 0, 0, 0], [40, 4, 0, 60], [90, 10, 0, 110], [150, 20, 0, 160], [200, 40, 0, 200], [230, 70, 0, 225],
    [245, 100, 0, 240], [255, 130, 10, 250], [255, 160, 20, 255], [255, 190, 40, 255], [255, 215, 80, 255],
    [255, 235, 140, 255], [255, 248, 200, 255],
  ]
  const p = []
  for (let i = 0; i < 37; i += 1) {
    const t = (i / 36) * (cores.length - 1)
    const a = cores[Math.floor(t)], b = cores[Math.min(cores.length - 1, Math.floor(t) + 1)], f = t - Math.floor(t)
    p.push(a.map((v, k) => Math.round(v + (b[k] - v) * f)))
  }
  return p
})()

export default function FogoAba() {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const aba = canvas?.parentElement
    if (!canvas || !aba) return undefined
    const parado = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, calor = null, img = null, ctx = null, quadro = 0, visivel = true, ultimo = 0, fase = 0
    const medir = () => {
      const r = aba.getBoundingClientRect()
      W = Math.max(8, Math.round((r.width + LADO * 2) / ESCALA))
      H = Math.max(8, Math.round((r.height + ALTO) / ESCALA))
      canvas.width = W
      canvas.height = H
      ctx = canvas.getContext('2d')
      img = ctx.createImageData(W, H)
      calor = new Uint8Array(W * H)
    }
    // borda da aba dentro do canvas (em células)
    const x0 = () => Math.round(LADO / ESCALA), x1 = () => W - 1 - Math.round(LADO / ESCALA), y0 = () => Math.round(ALTO / ESCALA)
    const passo = () => {
      const a = x0(), b = x1(), t = y0()
      // fontes de calor: beirada de cima e laterais, com um pouco de falha para tremular
      fase += 0.18
      for (let x = a; x <= b; x += 1) {
        const onda = Math.sin(x * 0.55 + fase) * 0.5 + Math.sin(x * 0.23 - fase * 1.7) * 0.5
        calor[t * W + x] = Math.max(0, Math.min(36, Math.round(26 + onda * 9 + (Math.random() * 6 - 3))))
      }
      for (let y = t; y < H; y += 1) { calor[y * W + a] = 22 + (Math.random() * 12 | 0); calor[y * W + b] = 22 + (Math.random() * 12 | 0) }
      // o calor sobe e esfria, puxado de leve para os lados
      for (let y = 1; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const v = calor[y * W + x]
          const r = Math.random() * 3 | 0
          const dx = Math.min(W - 1, Math.max(0, x - r + 1))
          const topo = y < t * 0.55 ? 1 : 0
          calor[(y - 1) * W + dx] = Math.max(0, v - 1 - (r & 1) - (Math.random() < 0.55 ? 1 : 0) - topo)
        }
      }
      // o miolo da aba fica limpo (o texto precisa ser lido)
      for (let y = t + 1; y < H; y += 1) for (let x = a + 1; x < b; x += 1) calor[y * W + x] = 0
      const d = img.data
      for (let i = 0; i < W * H; i += 1) {
        const c = PALETA[calor[i]]
        d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = c[3]
      }
      ctx.putImageData(img, 0, 0)
    }
    const rodar = (agora) => {
      quadro = requestAnimationFrame(rodar)
      if (!visivel || agora - ultimo < 33) return // ~30 quadros por segundo bastam
      ultimo = agora
      passo()
    }
    medir()
    if (parado) { for (let k = 0; k < 40; k += 1) passo() } else quadro = requestAnimationFrame(rodar)
    const ro = new ResizeObserver(medir)
    ro.observe(aba)
    const io = new IntersectionObserver(([e]) => { visivel = e.isIntersecting })
    io.observe(aba)
    const oculto = () => { visivel = !document.hidden }
    document.addEventListener('visibilitychange', oculto)
    return () => { cancelAnimationFrame(quadro); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', oculto) }
  }, [])
  return (
    <canvas ref={ref} aria-hidden="true"
      style={{ position: 'absolute', left: -LADO, right: -LADO, top: -ALTO, bottom: 0, width: `calc(100% + ${LADO * 2}px)`, height: `calc(100% + ${ALTO}px)`, pointerEvents: 'none', zIndex: -1, filter: 'blur(.9px) saturate(1.25)', mixBlendMode: 'screen', WebkitMaskImage: 'linear-gradient(to top, #000 62%, transparent 100%)', maskImage: 'linear-gradient(to top, #000 62%, transparent 100%)' }} />
  )
}
