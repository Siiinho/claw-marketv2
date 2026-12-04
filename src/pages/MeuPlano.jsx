import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { Icon } from '../components/ui'
import { usePlano, PLANOS, PRECO_VIP } from '../components/Plano'
import { criarAssinaturaNuvem, conferirAssinaturaNuvem } from '../lib/nuvem'

const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })
const data = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '')

export default function MeuPlano() {
  const { usuario, toast } = useStore()
  const plano = usePlano()
  const [ciclo, setCiclo] = useState('mensal')
  const [vip, setVip] = useState(true)
  const [abrindo, setAbrindo] = useState('')
  const dono = usuario?.papel === 'admin'
  // Voltou do Mercado Pago: o endereço traz o pagamento (ou a assinatura). Confere na hora.
  const [conferindo, setConferindo] = useState(false)
  useEffect(() => {
    const href = window.location.href
    const pagamento = (href.match(/[?&](?:payment_id|collection_id)=(\d+)/) || [])[1]
    const assinatura = (href.match(/[?&]preapproval_id=([\w-]+)/) || [])[1]
    if (!pagamento && !assinatura) return
    window.history.replaceState(null, '', href.replace(/\?.*$/, '')) // tira os dados do endereço
    setConferindo(true)
    conferirAssinaturaNuvem({ pagamento, assinatura })
      .then((r) => {
        plano.recarregar?.()
        if (r?.status === 'ativa') toast('Pagamento confirmado! Seu plano já está liberado.', 'sucesso')
        else if (r?.ignorado === 'pending' || r?.ignorado === 'in_process') toast('Pagamento em análise. Assim que o Mercado Pago aprovar, o plano libera sozinho.', 'info')
      })
      .finally(() => setConferindo(false))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const a = plano.assinatura

  const assinar = async (id) => {
    setAbrindo(id)
    const r = await criarAssinaturaNuvem({ plano: id, ciclo, vip: ciclo === 'anual' && vip })
    setAbrindo('')
    if (!r.ok) return toast(r.erro, 'erro')
    window.location.href = r.link // checkout do Mercado Pago; ele volta para #/plano
  }

  let situacao
  if (plano.livre) situacao = { cor: 'bg-[#e8f8ec] text-[#15803d]', txt: 'Cortesia: todas as ferramentas liberadas.' }
  else if (!plano.carregado) situacao = { cor: 'bg-cream text-ink', txt: 'Conferindo a assinatura…' }
  else if (a?.status === 'teste' && plano.emDia) situacao = { cor: 'bg-[#fff8db] text-ink', txt: `Teste grátis: falta${plano.diasTeste === 1 ? '' : 'm'} ${plano.diasTeste} dia${plano.diasTeste === 1 ? '' : 's'}, com tudo liberado.` }
  else if (a?.status === 'ativa') situacao = { cor: 'bg-[#e8f8ec] text-[#15803d]', txt: `Plano ${PLANOS[a.plano]?.nome} ${a.ciclo === 'anual' ? 'anual' : 'mensal'} em dia, até ${data(a.atual_ate)}.` }
  else if (plano.emDia) situacao = { cor: 'bg-[#fff8db] text-ink', txt: `Plano ${PLANOS[a.plano]?.nome}: ${a.status === 'cancelada' ? 'cancelado' : 'pagamento pendente'}, liberado até ${data(a.atual_ate)}.` }
  else situacao = { cor: 'bg-critical/10 text-critical', txt: a?.status === 'teste' ? 'O teste grátis acabou. Escolha um plano para continuar usando.' : 'A assinatura não está em dia. Escolha um plano para liberar de novo.' }

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-24">
      <p className={`rounded-2xl px-4 py-3 font-semibold ${situacao.cor}`}>{conferindo ? 'Conferindo o seu pagamento no Mercado Pago…' : situacao.txt}</p>
      {!plano.livre && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-cream-200 p-1" role="radiogroup" aria-label="Forma de pagamento">
              {[['mensal', 'Mensal'], ['anual', 'Anual (2 meses grátis)']].map(([id, t]) => (
                <button key={id} type="button" role="radio" aria-checked={ciclo === id} onClick={() => setCiclo(id)}
                  className={`min-h-11 rounded-lg px-4 text-sm font-bold ${ciclo === id ? 'bg-white text-navy shadow-sm' : 'text-ink-soft'}`}>{t}</button>
              ))}
            </div>
            {ciclo === 'anual' && (
              <label className="flex items-center gap-2 rounded-xl border-2 border-offer bg-[#fff8db] px-3 py-2 text-sm font-semibold text-ink">
                <input type="checkbox" checked={vip} onChange={(e) => setVip(e.target.checked)} className="h-5 w-5 accent-[var(--color-navy)]" />
                Kit Implantação VIP por {brl(PRECO_VIP)}: nós montamos o seu primeiro jornal
              </label>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(PLANOS).map(([id, p]) => {
              const atual = a?.status === 'ativa' && a?.plano === id
              return (
                <section key={id} className={`relative flex flex-col rounded-2xl border-2 bg-white p-5 ${p.destaque ? 'border-bengala shadow-[0_10px_30px_rgba(216,30,41,.15)]' : 'border-navy/15'}`}>
                  {p.destaque && <span className="absolute -top-3 left-5 rounded-full bg-bengala px-3 py-1 text-xs font-black uppercase tracking-wider text-white">Mais escolhido</span>}
                  <h2 className="text-xl font-extrabold text-navy">{p.nome}</h2>
                  <p className="mt-1 text-sm text-ink-soft">{p.resumo}</p>
                  <p className="mt-4"><span className="text-3xl font-black text-ink">{brl(ciclo === 'anual' ? p.anual : p.mensal)}</span><span className="text-sm text-ink-soft">{ciclo === 'anual' ? ' por ano' : ' por mês'}</span></p>
                  {ciclo === 'anual' && <p className="text-xs text-[#15803d]">Sai {brl(Math.round(p.anual / 12))} por mês</p>}
                  <div className="mt-auto pt-5">
                    {atual
                      ? <p className="flex min-h-12 items-center justify-center gap-1 rounded-xl bg-[#e8f8ec] font-bold text-[#15803d]"><Icon name="Check" size={18} /> Seu plano</p>
                      : dono
                        ? <button type="button" disabled={!!abrindo} onClick={() => assinar(id)} className={`min-h-12 w-full rounded-xl font-bold disabled:opacity-60 ${p.destaque ? 'bg-bengala text-white' : 'bg-navy text-white'}`}>{abrindo === id ? 'Abrindo o pagamento…' : `Assinar ${p.nome}`}</button>
                        : <p className="text-center text-sm text-ink-soft">Só o dono do mercado assina.</p>}
                  </div>
                </section>
              )
            })}
          </div>
          <p className="text-center text-sm text-ink-soft">
            Pagamento seguro pelo Mercado Pago. Garantia de 7 dias: não gostou, devolvemos tudo. Cancele quando quiser.{' '}
            <Link to="/assinatura" className="font-semibold text-bengala underline">Regras da assinatura</Link>
          </p>
          <p className="text-center text-xs text-ink-soft">Pagou e ainda não liberou? A confirmação do Mercado Pago leva alguns minutos; esta tela confere sozinha.</p>
        </>
      )}
    </div>
  )
}
