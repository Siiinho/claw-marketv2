// Plano do mercado: o que a assinatura libera. Lê cm_assinaturas (o servidor grava quando o
// Mercado Pago confirma o pagamento). Teste grátis de 7 dias com tudo; depois, cada plano abre as
// suas telas. O Bengala (piloto) é cortesia. Sem nuvem (teste no PC), nada trava.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store/StoreContext'
import { lerAssinaturaNuvem, nuvemAtiva, MERCADO_PADRAO } from '../lib/nuvem'

export const PLANOS = {
  essencial: { nome: 'Essencial', mensal: 97, anual: 970, nivel: 1, resumo: 'Jornal digital, cartazes e WhatsApp para 1 loja' },
  profissional: { nome: 'Profissional', mensal: 167, anual: 1670, nivel: 2, resumo: 'Tudo do Essencial + validade, preço automático e relatórios, até 3 lojas', destaque: true },
  rede: { nome: 'Rede', mensal: 297, anual: 2970, nivel: 3, resumo: 'Tudo do Profissional + visitas e sustentabilidade, até 10 lojas' },
}
export const PRECO_VIP = 97
// plano mínimo de cada tela (o resto do app é de todos os planos)
const MINIMO = {
  '/produtos': 'profissional', '/ofertas': 'profissional', '/precificacao': 'profissional', '/scanner': 'profissional', '/relatorios': 'profissional',
  '/visitas': 'rede', '/sustentabilidade': 'rede',
}
// sem plano em dia, só abrem estas
const SEMPRE = ['/', '/manual', '/plano', '/mercado', '/usuarios']

const SEM_PLANO = { carregado: true, livre: true, libera: () => true, motivo: () => '', assinatura: null, diasTeste: null, emDia: true, planoAtual: null }
const PlanoCtx = createContext(SEM_PLANO)
export const usePlano = () => useContext(PlanoCtx)

export function PlanoProvider({ children }) {
  const { usuario, nuvemStatus } = useStore()
  const mercado = usuario?.mercadoId || MERCADO_PADRAO
  const livre = !nuvemAtiva() || !usuario || mercado === MERCADO_PADRAO
  const [assinatura, setAssinatura] = useState(undefined) // undefined = carregando; null = sem linha
  const ler = useCallback(() => {
    if (livre) return
    lerAssinaturaNuvem().then((a) => setAssinatura(a ?? null)).catch(() => setAssinatura((v) => (v === undefined ? null : v)))
  }, [livre])
  useEffect(() => {
    if (livre || nuvemStatus !== 'online') return undefined
    ler()
    // volta do checkout do Mercado Pago, ou o aviso chegou com o app aberto
    window.addEventListener('focus', ler)
    const t = setInterval(ler, 60000)
    return () => { window.removeEventListener('focus', ler); clearInterval(t) }
  }, [livre, nuvemStatus, ler])

  const valor = useMemo(() => {
    if (livre) return SEM_PLANO
    // enquanto carrega (ou sem conexão para conferir), não trava ninguém: quem decide é a nuvem
    if (assinatura === undefined) return { ...SEM_PLANO, carregado: false }
    const a = assinatura
    const agora = Date.now()
    const ate = a?.atual_ate ? new Date(a.atual_ate).getTime() : 0
    const cortesia = a?.status === 'cortesia'
    const emDia = cortesia || (a && ['teste', 'ativa', 'atrasada', 'cancelada', 'pendente'].includes(a.status) && ate > agora)
    const planoAtual = emDia ? (a.status === 'teste' || cortesia ? 'rede' : a.plano) : null
    const diasTeste = a?.status === 'teste' ? Math.max(0, Math.ceil((ate - agora) / 864e5)) : null
    const libera = (path) => {
      if (SEMPRE.includes(path)) return true
      if (!planoAtual) return false
      const min = MINIMO[path]
      return !min || PLANOS[planoAtual].nivel >= PLANOS[min].nivel
    }
    const motivo = (path) => {
      if (!planoAtual) return a?.status === 'teste' ? 'O teste grátis acabou. Escolha um plano para continuar.' : 'A assinatura não está em dia. Veja em Meu plano.'
      const min = MINIMO[path]
      return min ? `Essa tela é do plano ${PLANOS[min].nome}. Veja em Meu plano.` : ''
    }
    return { carregado: true, livre: false, libera, motivo, assinatura: a, diasTeste, emDia: !!emDia, planoAtual, recarregar: ler }
  }, [livre, assinatura, ler])
  return <PlanoCtx.Provider value={valor}>{children}</PlanoCtx.Provider>
}
