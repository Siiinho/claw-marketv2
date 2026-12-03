import { useEffect, useState } from 'react'

// Carrossel da tela de entrada: telas de verdade do app, num celular, passando sozinhas.
// Para quem ainda não assinou ver o que a ferramenta faz. As fotos ficam em public/login/
// (tiradas do app, com a logo do mercado desfocada).
const BASE = import.meta.env.BASE_URL
const TELAS = [
  { img: 'jornal-1-bipar', titulo: 'Bipe e o produto já aparece', texto: 'Nome, foto e preço da loja em menos de 1 segundo.' },
  { img: 'jornal-2-preco', titulo: 'Coloque o preço da oferta', texto: 'Selo, preço normal e preço de oferta num toque.' },
  { img: 'jornal-digital', titulo: 'Jornal digital no ar na hora', texto: 'O cliente folheia pelo celular, por setor.' },
  { img: 'validade', titulo: 'Validade sob controle', texto: 'Bipe na gôndola e saiba o que vence primeiro.' },
  { img: 'ofertas', titulo: 'Venda antes de vencer', texto: 'O que está perto do vencimento vira oferta sugerida.' },
  { img: 'cartazes', titulo: 'Cartazes em 1 clique', texto: 'Do A3 à etiqueta de gôndola, pronto para imprimir.' },
  { img: 'relatorios', titulo: 'Perdas e economia no relatório', texto: 'Veja quanto o mercado deixou de perder.' },
]
const TEMPO = 3800

export default function CarrosselLogin({ compacto = false }) {
  const [atual, setAtual] = useState(0)
  const [pausado, setPausado] = useState(false)
  useEffect(() => {
    if (pausado || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const t = setInterval(() => { if (!document.hidden) setAtual((i) => (i + 1) % TELAS.length) }, TEMPO)
    return () => clearInterval(t)
  }, [pausado])
  const largura = compacto ? 200 : 180

  return (
    <div className={compacto ? 'flex flex-col items-center gap-4 text-center' : 'flex items-center gap-5'} onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}
      role="region" aria-roledescription="carrossel" aria-label="O que o ClawMarket faz">
      <div className="relative shrink-0 rounded-[2rem] bg-[#0a1424] p-2 shadow-[0_20px_50px_rgba(0,0,0,.45)] ring-1 ring-white/15" style={{ width: largura }}>
        <div className="relative overflow-hidden rounded-[1.5rem] bg-white" style={{ aspectRatio: '390 / 844' }}>
          {TELAS.map((t, i) => (
            <img key={t.img} src={`${BASE}login/${t.img}.webp`} alt={i === atual ? t.titulo : ''} aria-hidden={i !== atual} loading={i < 2 ? 'eager' : 'lazy'} draggable={false}
              className="absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-out"
              style={{ opacity: i === atual ? 1 : 0, transform: i === atual ? 'translateX(0)' : i === (atual + TELAS.length - 1) % TELAS.length ? 'translateX(-6%)' : 'translateX(6%)' }} />
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1 self-stretch md:self-auto" aria-live={pausado ? 'polite' : 'off'}>
        <p className={`text-xs font-bold uppercase tracking-wider ${compacto ? 'text-bengala' : 'text-offer'}`}>{atual + 1} de {TELAS.length}</p>
        <p className={`mt-1 font-extrabold leading-tight ${compacto ? 'text-lg text-navy' : 'text-2xl text-cream'}`}>{TELAS[atual].titulo}</p>
        <p className={`mt-1 text-sm ${compacto ? 'text-ink-soft' : 'text-cream/75'}`}>{TELAS[atual].texto}</p>
        <div className={`mt-4 flex flex-wrap gap-1.5 ${compacto ? 'justify-center' : ''}`}>
          {TELAS.map((t, i) => (
            <button key={t.img} type="button" onClick={() => setAtual(i)} aria-label={`Ver: ${t.titulo}`} aria-current={i === atual}
              className="flex h-6 items-center">
              <span className={`block h-1.5 rounded-full transition-all duration-300 ${i === atual ? 'w-6 bg-offer' : `w-2.5 ${compacto ? 'bg-navy/25' : 'bg-white/35'}`}`} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
