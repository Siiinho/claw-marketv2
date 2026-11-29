import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { escolhaCookies, salvarEscolhaCookies } from '../lib/empresa'

// Aviso de cookies (site do cliente e app), uma vez por aparelho. Só existem cookies
// essenciais e a estatística anônima de visitas, que fica desligada até a pessoa aceitar.
export default function AvisoCookies() {
  const [escolha, setEscolha] = useState(() => escolhaCookies())
  const { pathname, search } = useLocation()
  const gravando = /gravar=1/.test(search) || /gravar=1/.test(typeof window !== 'undefined' ? window.location.hash : '')
  if (escolha || gravando || /^\/(anuncio|video|cookies)/.test(pathname)) return null
  const decidir = (sim) => { salvarEscolhaCookies(sim); setEscolha(escolhaCookies()) }
  return (
    <div role="dialog" aria-label="Aviso de cookies" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-xl rounded-2xl border border-navy/15 bg-white p-4 text-ink shadow-[0_12px_40px_rgba(8,43,79,.25)] md:bottom-4">
      <p className="text-sm leading-snug">
        Usamos só o essencial para o site funcionar e, se você permitir, uma contagem anônima de visitas. Nada de anúncios.{' '}
        <Link to="/cookies" className="font-semibold text-bengala underline">Saiba mais</Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => decidir(true)} className="min-h-11 flex-1 rounded-lg bg-navy px-3 text-sm font-bold text-white">Aceitar</button>
        <button type="button" onClick={() => decidir(false)} className="min-h-11 flex-1 rounded-lg border-2 border-navy/30 px-3 text-sm font-bold text-navy">Só o essencial</button>
      </div>
    </div>
  )
}
