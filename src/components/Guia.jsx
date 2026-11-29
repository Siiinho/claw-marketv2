// Guia da conta nova: o dono de um mercado novo segue os primeiros passos na ordem e só abre
// as telas do passo em que está (e as dos passos já feitos). O resto do menu fica com cadeado
// até o fim; aí tudo libera de vez (guiaConcluido) e não trava mais, mesmo que algo mude depois.
// Cada passo se marca sozinho quando acontece de verdade (logo salva, loja cadastrada, jornal
// no ar, validade conferida); os que não dá para conferir se marcam pelo botão do próprio passo.
// Também mostra "onde tocar": o elemento da tela com data-guia="<alvo>" ganha um destaque.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { Icon } from './ui'
import { lerEncarteNuvem, nuvemAtiva, MERCADO_PADRAO } from '../lib/nuvem'
import { linkJornal } from './cartazes/QrJornal'

const temOfertas = (e) => Array.isArray(e?.itens) && e.itens.length > 0
export const lojaCompleta = (lojas) => (lojas || []).some((l) => (l?.endereco || '').trim() && ((l?.whatsapp || '').trim() || (l?.telefone || '').trim()))

// Telas que nunca travam: o início (onde fica o guia) e a página do guia.
const SEMPRE_LIVRES = ['/', '/manual', '/plano']

// libera: telas que o passo precisa. alvos: onde tocar, na ordem (vale o primeiro que estiver na tela).
export const PASSOS_GUIA = [
  { k: 'marca', icone: 'Image', rota: '/mercado', libera: ['/mercado'], alvos: ['marca', 'salvar'],
    titulo: 'Coloque a logo do mercado',
    texto: 'A logo aparece no jornal, nos cartazes e na abertura do site do cliente.',
    dica: 'Toque em "Enviar logo", escolha a imagem e depois toque em "Salvar cadastro".' },
  { k: 'loja', icone: 'Store', rota: '/mercado', libera: ['/mercado'], alvos: ['loja', 'salvar'],
    titulo: 'Cadastre a loja: endereço e WhatsApp',
    texto: 'Vai no rodapé do jornal para o cliente saber onde comprar.',
    dica: 'Em "Lojas", escreva o endereço e o WhatsApp (ou telefone) e toque em "Salvar cadastro".' },
  { k: 'equipe', icone: 'Users', rota: '/usuarios', libera: ['/usuarios'], alvos: ['convite'], opcional: true,
    titulo: 'Chame a equipe',
    texto: 'Quem trabalha no mercado entra em "Sou da equipe" com o código do mercado.',
    dica: 'Copie o código e mande para a equipe. Se for fazer tudo sozinho, toque em "Vou fazer sozinho".' },
  { k: 'publicou', icone: 'Newspaper', rota: '/jornal', libera: ['/jornal'], alvos: ['jornal-publicar', 'jornal-continuar', 'jornal-bipar'],
    titulo: 'Monte e publique o primeiro jornal',
    texto: 'Bipe os produtos, ponha preço e selo, escolha a campanha e publique.',
    dica: 'Siga os 4 passos do jornal: Bipar, Preço e selo, Campanha e Publicar.' },
  { k: 'validade', icone: 'CalendarSearch', rota: '/scanner', libera: ['/scanner'], alvos: ['validade-confirmar', 'validade-bipar'], opcional: true,
    titulo: 'Confira a validade de um produto',
    texto: 'Bipe um produto da gôndola e confirme a data. O ClawMarket avisa antes de vencer.',
    dica: 'Bipe ou procure um produto, escreva a data de validade da embalagem e confirme.' },
  { k: 'divulgou', icone: 'Share2', rota: '/', libera: ['/cartazes'], alvos: ['divulgar'],
    titulo: 'Mande o link para os clientes',
    texto: 'O link do jornal atualiza sozinho a cada jornal novo.',
    dica: 'Copie o link e mande no WhatsApp, ou imprima o cartaz com QR Code.' },
]

// Só o dono (admin) de um mercado que não é o Bengala.
export function ehDonoDeMercadoNovo(usuario) {
  if (!usuario || usuario.papel !== 'admin' || usuario.master) return false
  return (usuario.mercadoId || MERCADO_PADRAO) !== MERCADO_PADRAO
}

const SEM_GUIA = { aplica: false, ativo: false, passos: [], atual: null, indice: -1, feitos: 0, liberada: () => true, avisarTrava: () => {}, marcar: () => {}, noAr: false }
const GuiaCtx = createContext(SEM_GUIA)
export const useGuia = () => useContext(GuiaCtx)

export function GuiaProvider({ children }) {
  const { usuario, config, lotes, jornais, salvarConfig, nuvemStatus, toast } = useStore()
  const location = useLocation()
  // contas de antes do guia travado: quem escondeu o guia antigo já usa o sistema, não trava
  const aplica = ehDonoDeMercadoNovo(usuario) && !config.guiaConcluido && !config.guiaEscondido
  // só trava com os dados em dia: com a nuvem, depois que ela chegou (antes o cadastro pode
  // estar vazio; com erro de conexão ninguém fica preso por um dado que não carregou); sem
  // nuvem nenhuma, os dados deste aparelho já são os certos
  // Depois que a nuvem chegou uma vez, um erro de gravação no meio do caminho não destrava.
  const [carregou, setCarregou] = useState(false)
  useEffect(() => { if (nuvemStatus === 'online') setCarregou(true) }, [nuvemStatus])
  const pronta = carregou || nuvemStatus === 'online' || nuvemStatus === 'desligada'

  // o jornal está no ar? (o mesmo que o cliente vê; confere de novo ao voltar para o início)
  const [noAr, setNoAr] = useState(false)
  const noInicio = location.pathname === '/'
  useEffect(() => {
    if (!aplica || !nuvemAtiva()) return undefined
    let vivo = true
    const conferir = () => lerEncarteNuvem().then((e) => { if (vivo && e !== undefined) setNoAr(temOfertas(e)) }).catch(() => {})
    conferir()
    window.addEventListener('focus', conferir)
    return () => { vivo = false; window.removeEventListener('focus', conferir) }
  }, [aplica, noInicio])

  const chave = (k) => `guia${k[0].toUpperCase()}${k.slice(1)}`
  // só grava as marcas do guia para quem está nele (o Bengala e as contas antigas ficam como estão)
  const marcar = useCallback((k) => { if (aplica && !config[chave(k)]) salvarConfig({ [chave(k)]: true }) }, [aplica, config, salvarConfig])
  useEffect(() => { if (aplica && noAr && !config.guiaPublicou) salvarConfig({ guiaPublicou: true }) }, [aplica, noAr, config.guiaPublicou, salvarConfig])

  const m = config.mercado || {}
  const nomeMercado = (m.nome || usuario?.mercadoNome || '').trim()
  const feito = {
    marca: !!nomeMercado && (!!m.logo || !!config.guiaSemLogo),
    loja: lojaCompleta(m.lojas),
    equipe: !!config.guiaEquipe,
    publicou: noAr || !!config.guiaPublicou || (jornais || []).length > 0,
    validade: !!config.guiaValidade || (lotes || []).length > 0,
    divulgou: !!config.guiaDivulgou,
  }
  const passos = PASSOS_GUIA.map((p) => ({ ...p, feito: !!feito[p.k] }))
  const indice = passos.findIndex((p) => !p.feito)
  const atual = indice >= 0 ? passos[indice] : null
  const feitos = passos.filter((p) => p.feito).length
  const ativo = aplica && pronta && !!atual
  const chaveFeitos = passos.map((p) => (p.feito ? 1 : 0)).join('')

  // terminou: libera tudo de vez
  useEffect(() => {
    if (!aplica || !pronta || atual) return
    salvarConfig({ guiaConcluido: true })
    toast('Pronto! Agora o ClawMarket inteiro está liberado.')
  }, [aplica, pronta, !!atual]) // eslint-disable-line react-hooks/exhaustive-deps

  const livres = useMemo(() => {
    const s = new Set(SEMPRE_LIVRES)
    passos.slice(0, indice + 1).forEach((p) => p.libera.forEach((r) => s.add(r)))
    return s
  }, [chaveFeitos]) // eslint-disable-line react-hooks/exhaustive-deps
  const liberada = useCallback((path) => !ativo || livres.has(path), [ativo, livres])

  const ultimoAviso = useRef(0)
  const avisarTrava = useCallback(() => {
    if (Date.now() - ultimoAviso.current < 1500) return
    ultimoAviso.current = Date.now()
    toast(atual ? `Primeiro: ${atual.titulo.toLowerCase()}. O resto libera no fim do guia.` : 'Termine o guia para liberar.', 'erro')
  }, [atual, toast])

  const valor = useMemo(() => ({ aplica, ativo, passos, atual, indice, feitos, liberada, avisarTrava, marcar, noAr, nomeMercado }),
    [aplica, ativo, chaveFeitos, indice, feitos, liberada, avisarTrava, marcar, noAr, nomeMercado]) // eslint-disable-line react-hooks/exhaustive-deps
  return <GuiaCtx.Provider value={valor}>{children}</GuiaCtx.Provider>
}

// Destaque no elemento onde tocar. Procura o primeiro alvo da lista que estiver na tela e
// acompanha a tela mudando (o alvo muda conforme a pessoa avança). Rola até ele na chegada.
export function useHolofote(alvos, ligado) {
  const lista = (alvos || []).join('|')
  const [achou, setAchou] = useState(false)
  const rolou = useRef('')
  useEffect(() => {
    if (!ligado || !lista) { setAchou(false); return undefined }
    let marcado = null
    let quadro = 0
    const procurar = () => {
      quadro = 0
      let el = null
      for (const a of lista.split('|')) {
        el = [...document.querySelectorAll(`[data-guia="${a}"]`)].find((x) => x.getClientRects().length)
        if (el) break
      }
      if (el === marcado) return
      marcado?.classList.remove('guia-alvo')
      marcado = el
      setAchou(!!el)
      if (!el) return
      el.classList.add('guia-alvo')
      // rola só na chegada do passo: mudar de alvo enquanto a pessoa digita não pula a tela
      const chaveAlvo = lista
      if (rolou.current !== chaveAlvo) {
        rolou.current = chaveAlvo
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
    }
    const agendar = () => { if (!quadro) quadro = requestAnimationFrame(procurar) }
    procurar()
    const obs = new MutationObserver(agendar)
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-guia', 'class', 'hidden'] })
    return () => { obs.disconnect(); if (quadro) cancelAnimationFrame(quadro); marcado?.classList.remove('guia-alvo') }
  }, [lista, ligado])
  const mostrar = useCallback(() => {
    for (const a of lista.split('|')) {
      const el = [...document.querySelectorAll(`[data-guia="${a}"]`)].find((x) => x.getClientRects().length)
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        el.classList.remove('guia-pisca'); void el.offsetWidth; el.classList.add('guia-pisca')
        return
      }
    }
  }, [lista])
  return { achou, mostrar }
}

// Faixa no alto das telas: o passo do guia em que a pessoa está, ou a dica aberta pelo
// Guia passo a passo (location.state.dica). No início não aparece: lá fica o guia inteiro.
export function BarraGuia() {
  const guia = useGuia()
  const { usuario } = useStore()
  const location = useLocation()
  const navigate = useNavigate()
  const dica = location.state?.dica
  const path = location.pathname
  const noPasso = !!(guia.ativo && guia.atual && (guia.atual.rota === path || guia.atual.libera.includes(path)))
  const mostrarPasso = guia.ativo && path !== '/' && path !== '/manual'
  const alvos = noPasso ? guia.atual.alvos : (!mostrarPasso && dica?.alvos) || null
  const { achou, mostrar } = useHolofote(alvos, !!alvos)

  if (mostrarPasso) {
    const p = guia.atual
    return (
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b-2 border-offer bg-[#fff8db] px-4 py-3 shadow-[0_6px_18px_rgba(8,43,79,.10)] md:mx-0 md:rounded-2xl md:border-2" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bengala text-base font-black text-white">{guia.indice + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-bengala">
              Passo {guia.indice + 1} de {guia.passos.length}
              <button type="button" onClick={() => navigate('/')} className="-my-2 inline-flex min-h-9 items-center gap-1 rounded-md px-1.5 text-xs font-bold normal-case tracking-normal text-navy underline-offset-2 hover:underline">
                <Icon name="ListChecks" size={14} /> Ver todos os passos
              </button>
            </p>
            <p className="font-extrabold leading-snug text-navy">{p.titulo}</p>
            <p className="mt-0.5 text-sm leading-snug text-ink">{noPasso ? p.dica : 'Esta tela faz parte de um passo que você já fez.'}</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {noPasso && achou && <BotaoGuia onClick={mostrar}><Icon name="Hand" size={16} /> Mostrar onde</BotaoGuia>}
            {!noPasso && <BotaoGuia onClick={() => navigate(p.rota)}><Icon name="ArrowRight" size={16} /> Ir para o passo {guia.indice + 1}</BotaoGuia>}
            {noPasso && p.k === 'marca' && <BotaoGuia claro onClick={() => guia.marcar('semLogo')}>Ainda não tenho logo</BotaoGuia>}
            {noPasso && p.k === 'equipe' && usuario?.convite && <BotaoGuia onClick={() => { navigator.clipboard?.writeText(usuario.convite).catch(() => {}); guia.marcar('equipe') }}><Icon name="Copy" size={16} /> Copiar código</BotaoGuia>}
            {noPasso && p.k === 'equipe' && <BotaoGuia claro onClick={() => guia.marcar('equipe')}>Vou fazer sozinho</BotaoGuia>}
            {noPasso && p.k === 'validade' && <BotaoGuia claro onClick={() => guia.marcar('validade')}>Faço depois</BotaoGuia>}
            {noPasso && p.k === 'divulgou' && <BotaoGuia onClick={() => { navigator.clipboard?.writeText(linkJornal()).catch(() => {}); guia.marcar('divulgou') }}><Icon name="Copy" size={16} /> Copiar o link do jornal</BotaoGuia>}
          </div>
        </div>
      </div>
    )
  }

  if (dica && path !== '/manual') {
    const fechar = () => navigate(path, { replace: true, state: null })
    return (
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b-2 border-offer bg-[#fff8db] px-4 py-3 shadow-[0_6px_18px_rgba(8,43,79,.10)] md:mx-0 md:rounded-2xl md:border-2" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-white"><Icon name="Compass" size={20} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-bengala">Guia passo a passo</p>
            <p className="font-extrabold leading-snug text-navy">{dica.titulo}</p>
            <p className="mt-0.5 text-sm leading-snug text-ink">{dica.texto}</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {achou && <BotaoGuia onClick={mostrar}><Icon name="Hand" size={16} /> Mostrar onde</BotaoGuia>}
            <BotaoGuia claro onClick={() => navigate('/manual', { state: { capitulo: dica.capitulo } })}><Icon name="ArrowLeft" size={16} /> Voltar ao guia</BotaoGuia>
            <button type="button" onClick={fechar} aria-label="Fechar a dica" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-soft hover:bg-black/5"><Icon name="X" size={18} /></button>
          </div>
        </div>
      </div>
    )
  }
  return null
}

export function BotaoGuia({ claro, children, ...props }) {
  return (
    <button type="button" {...props}
      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-bold sm:flex-none ${claro ? 'border-2 border-navy/30 bg-white text-navy hover:border-navy' : 'bg-bengala text-white hover:bg-bengala-dark'}`}>
      {children}
    </button>
  )
}
