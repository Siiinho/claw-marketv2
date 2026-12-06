// Site do cliente aberto pelo domínio personalizado do mercado (ex.: https://bengala.clawmarket.com.br/).
//
// Isolamento: este componente substitui TODAS as rotas do app. O subdomínio vira um mercado só
// (cm_mercado_do_subdominio, que responde apenas para subdomínio ATIVO) e o mercado fica travado
// (travarMercadoSite): #/<outro-mercado>, #/m/<outro>/encarte, #/login, telas do painel... nada
// disso abre aqui; qualquer caminho volta para o jornal deste mercado. Subdomínio que não existe,
// reservado ou pendente mostra "não encontrado" e nunca cai no site de outro mercado.
// O middleware da Vercel (middleware.js) já devolve 404 antes do app carregar; esta é a
// segunda trava, para quando o app é servido sem o middleware (ex.: teste local).
import { lazy, Suspense, useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { mercadoDoSubdominio, travarMercadoSite } from '../lib/nuvem'
import TelaAbertura from './TelaAbertura'

const JornalPapel = lazy(() => import('../pages/FolhearEncarte'))
const WhatsappOfertas = lazy(() => import('../pages/WhatsappOfertas'))

// Carregando sem logo nenhuma: antes de saber o mercado, não mostra a marca de ninguém.
function Neutro() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream" role="status" aria-live="polite">
      <span className="text-sm font-semibold text-ink-soft">Abrindo as ofertas…</span>
    </div>
  )
}

export function NaoEncontrado({ instavel = false }) {
  useEffect(() => { document.title = instavel ? 'Tente de novo · ClawMarket' : 'Endereço não encontrado · ClawMarket' }, [instavel])
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream p-6">
      <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-lg">
        <h1 className="text-xl font-black text-ink">{instavel ? 'Não deu para abrir agora' : 'Endereço não encontrado'}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {instavel ? 'Confira a internet e tente de novo em instantes.' : 'Este jornal de ofertas não existe ou ainda não está no ar. Confira o endereço com o mercado.'}
        </p>
        {instavel && <button type="button" onClick={() => window.location.reload()} className="mt-4 min-h-11 rounded-lg bg-bengala px-4 text-sm font-black text-white">Tentar de novo</button>}
      </div>
    </main>
  )
}

export default function SiteDoHost({ subdominio, invalido = false }) {
  // undefined = conferindo; null = não existe/inativo; 'erro' = sem resposta; { id } = achou
  const [mercado, setMercado] = useState(invalido ? null : undefined)
  useEffect(() => {
    if (invalido) return undefined
    let ativo = true
    mercadoDoSubdominio(subdominio).then((m) => {
      if (!ativo) return
      if (m === undefined) return setMercado('erro')
      if (m) travarMercadoSite(m.id)
      setMercado(m)
    })
    return () => { ativo = false }
  }, [subdominio, invalido])

  if (mercado === undefined) return <Neutro />
  if (mercado === 'erro') return <NaoEncontrado instavel />
  if (!mercado) return <NaoEncontrado />
  const jornal = <Suspense fallback={<TelaAbertura />}><JornalPapel /></Suspense>
  return (
    <Routes>
      <Route path="/" element={jornal} />
      <Route path="/encarte" element={jornal} />
      <Route path="/folhear" element={jornal} />
      <Route path="/whatsapp" element={<Suspense fallback={<Neutro />}><WhatsappOfertas /></Suspense>} />
      {/* qualquer outro caminho (inclusive #/<outro-mercado>) volta para o jornal DESTE mercado */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
