import { lazy, Suspense, useEffect, useState } from 'react'
import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import { definirMercadoSite, dominioBase } from './lib/nuvem'
import { classificarHost } from './lib/dominio'
import SiteDoHost from './components/SiteDoHost'
import { useStore, podeVer } from './store/StoreContext'
import { MarcaContexto, marcaPublica } from './lib/marca'
import AberturaApp from './components/AberturaApp'
import TelaAbertura from './components/TelaAbertura'
import { Icon, Toasts } from './components/ui'
import Layout from './components/Layout'
import { GuiaProvider } from './components/Guia'
import { PlanoProvider } from './components/Plano'
import Login from './pages/Login'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Produtos = lazy(() => import('./pages/Produtos'))
const Ofertas = lazy(() => import('./pages/Ofertas'))
const Precificacao = lazy(() => import('./pages/Precificacao'))
const Cartazes = lazy(() => import('./pages/Cartazes'))
const Jornal = lazy(() => import('./pages/Jornal'))
const Relatorios = lazy(() => import('./pages/Relatorios'))
const Sustentabilidade = lazy(() => import('./pages/Sustentabilidade'))
const Scanner = lazy(() => import('./pages/Scanner'))
const Usuarios = lazy(() => import('./pages/Usuarios'))
const Config = lazy(() => import('./pages/Config'))
const EncarteDigital = lazy(() => import('./pages/EncarteDigital'))
const Mercado = lazy(() => import('./pages/Mercado'))
const Visitas = lazy(() => import('./pages/Visitas'))
const Manual = lazy(() => import('./pages/Manual'))
const Conheca = lazy(() => import('./pages/Conheca'))
const Legal = lazy(() => import('./pages/Legal'))
const MeuPlano = lazy(() => import('./pages/MeuPlano'))
import AvisoCookies from './components/AvisoCookies'
import NovaSenha from './components/NovaSenha'
const Anuncio = lazy(() => import('./pages/Anuncio'))
const VideoSaas = lazy(() => import('./pages/VideoSaas'))
const JornalPapel = lazy(() => import('./pages/FolhearEncarte'))
const WhatsappOfertas = lazy(() => import('./pages/WhatsappOfertas'))

function Carregando() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 py-10" role="status" aria-label="Carregando">
      <span className="flex items-center gap-2 text-sm font-bold text-bengala">
        <Icon name="LoaderCircle" size={20} className="animate-spin" /> Carregando…
      </span>
      <div className="w-full max-w-md space-y-3" aria-hidden="true">
        <div className="h-12 animate-pulse rounded-xl bg-navy/10" />
        <div className="h-40 animate-pulse rounded-xl bg-navy/10" />
        <div className="h-24 animate-pulse rounded-xl bg-navy/10" />
      </div>
    </div>
  )
}

// Abre direto no jornal (sem a abertura do app): #/encarte, #/whatsapp, #/m/x/... e #/<endereço do mercado>
const TELAS_DO_APP = new Set(['', 'login', 'manual', 'conheca', 'anuncio', 'video', 'produtos', 'ofertas', 'precificacao', 'cartazes', 'jornal', 'relatorios', 'sustentabilidade', 'scanner', 'usuarios', 'config', 'mercado', 'visitas', 'encarte-lista', 'termos', 'privacidade', 'cookies', 'assinatura', 'suporte', 'planos', 'vendas', 'plano'])
function ehSiteDoCliente(hash) {
  const primeiro = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0]
  return !TELAS_DO_APP.has(primeiro)
}

// Site do cliente de um mercado: #/<mercado> ou #/m/<mercado>/encarte (o Bengala em #/bengala; #/encarte é a demonstração).
function DoMercado({ children }) {
  const { mercado } = useParams()
  definirMercadoSite(mercado)
  useEffect(() => () => definirMercadoSite(null), [])
  return <div key={mercado} className="contents">{children}</div>
}

function Protegida({ chave, children }) {
  const { usuario, carregandoSessao } = useStore()
  const location = useLocation()
  if (carregandoSessao) return <Carregando />
  if (!usuario) return <Navigate to="/login" replace state={{ from: location }} />
  // Login marcado para trocar a senha (ex.: o master): troca antes de liberar o resto.
  if (usuario.trocarSenha) return <TrocarSenhaObrigatoria />
  if (chave && !podeVer(usuario.papel, chave)) return <Navigate to="/" replace />
  return children
}

function TrocarSenhaObrigatoria() {
  const { trocarSenha, logout, toast } = useStore()
  const [nova, setNova] = useState('')
  const [repetir, setRepetir] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviar = async (e) => {
    e.preventDefault()
    if (nova !== repetir) return setErro('As duas senhas não são iguais.')
    setEnviando(true)
    const r = await trocarSenha(nova)
    setEnviando(false)
    if (!r.ok) return setErro(r.erro)
    toast('Senha do administrador trocada.')
  }
  const cls = 'w-full rounded-lg border border-ink-soft/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-bengala focus:ring-2 focus:ring-bengala/20'
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream p-4">
      <form onSubmit={enviar} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-lg">
        <h1 className="text-xl font-black text-ink">Crie a senha do administrador</h1>
        <p className="text-sm text-ink-soft">Por segurança, crie uma senha nova só sua antes de continuar: pelo menos 8 caracteres, com letras e números.</p>
        <label className="block text-sm font-medium" htmlFor="nova-senha">Senha nova</label>
        <input id="nova-senha" type="password" autoComplete="new-password" className={cls} value={nova} onChange={(e) => setNova(e.target.value)} />
        <label className="block text-sm font-medium" htmlFor="repetir-senha">Repita a senha nova</label>
        <input id="repetir-senha" type="password" autoComplete="new-password" className={cls} value={repetir} onChange={(e) => setRepetir(e.target.value)} />
        {erro && <p className="text-sm font-bold text-critical" role="alert">{erro}</p>}
        <button type="submit" disabled={enviando} className="w-full rounded-lg bg-bengala py-2.5 text-sm font-black text-white disabled:opacity-60">{enviando ? 'Salvando…' : 'Salvar senha e entrar'}</button>
        <button type="button" onClick={logout} className="w-full text-sm font-bold text-ink-soft">Sair</button>
      </form>
    </div>
  )
}

// Aberto pelo domínio personalizado de um mercado (<mercado>.<VITE_DOMINIO_BASE>)? Sem domínio base
// configurado, ou em claw-marketv2.vercel.app / localhost, é sempre { tipo: 'outro' }: o app de sempre.
const HOST = typeof window === 'undefined' ? { tipo: 'outro' } : classificarHost(window.location.hostname, dominioBase())

export default function App() {
  const { usuario, carregandoSessao, config } = useStore()
  // abertura animada só ao entrar no app (o site do cliente abre direto no jornal)
  const [comAbertura] = useState(() => typeof window === 'undefined' || !ehSiteDoCliente(window.location.hash))
  // Subdomínio de mercado: só o site daquele mercado, sem painel, login nem rotas de outros mercados.
  if (HOST.tipo === 'mercado' || HOST.tipo === 'invalido') {
    return (
      <MarcaContexto.Provider value={marcaPublica(config?.mercado)}>
        <Suspense fallback={null}>
          <SiteDoHost subdominio={HOST.subdominio} invalido={HOST.tipo === 'invalido'} />
        </Suspense>
      </MarcaContexto.Provider>
    )
  }
  return (
    <MarcaContexto.Provider value={marcaPublica(config?.mercado)}>
      {comAbertura && <AberturaApp pronto={!carregandoSessao} />}
      <Suspense fallback={<Carregando />}>
        <Routes>
          {/* público: jornal de DEMONSTRAÇÃO (marca "SUA LOGO AQUI", produtos e preços de exemplo), sem login
              e sem nuvem. É o link dos materiais de divulgação. O jornal real do Bengala fica em #/bengala. */}
          <Route path="/encarte" element={<Suspense fallback={<TelaAbertura demo />}><JornalPapel demo /></Suspense>} />
          {/* a versão em lista, para comparar */}
          <Route path="/encarte-lista" element={<EncarteDigital />} />
          {/* protótipo: o mesmo encarte com cara de jornal impresso */}
          <Route path="/folhear" element={<Suspense fallback={<TelaAbertura />}><JornalPapel /></Suspense>} />
          {/* público: o QR verde do rodapé abre aqui (escolher a loja e entrar no grupo de ofertas) */}
          <Route path="/whatsapp" element={<WhatsappOfertas />} />
          <Route path="/m/:mercado/encarte" element={<DoMercado><Suspense fallback={<TelaAbertura />}><JornalPapel /></Suspense></DoMercado>} />
          <Route path="/m/:mercado/folhear" element={<DoMercado><Suspense fallback={<TelaAbertura />}><JornalPapel /></Suspense></DoMercado>} />
          <Route path="/m/:mercado/whatsapp" element={<DoMercado><WhatsappOfertas /></DoMercado>} />
          {/* público: vídeo para quem ainda não conhece o ClawMarket */}
          <Route path="/conheca" element={<Conheca />} />
          <Route path="/termos" element={<Legal pagina="termos" />} />
          <Route path="/privacidade" element={<Legal pagina="privacidade" />} />
          <Route path="/cookies" element={<Legal pagina="cookies" />} />
          <Route path="/assinatura" element={<Legal pagina="assinatura" />} />
          <Route path="/suporte" element={<Legal pagina="suporte" />} />
          <Route path="/anuncio" element={<Anuncio />} />
          <Route path="/anuncio/:angulo" element={<Anuncio />} />
          <Route path="/video/:id" element={<VideoSaas />} />
          <Route path="/login" element={carregandoSessao ? <Carregando /> : usuario ? <Navigate to="/" replace /> : <Login />} />
          <Route element={<Protegida><PlanoProvider><GuiaProvider><Layout /></GuiaProvider></PlanoProvider></Protegida>}>
            <Route index element={<Dashboard />} />
            <Route path="produtos" element={<Protegida chave="produtos"><Produtos /></Protegida>} />
            <Route path="ofertas" element={<Protegida chave="ofertas"><Ofertas /></Protegida>} />
            <Route path="precificacao" element={<Protegida chave="precificacao"><Precificacao /></Protegida>} />
            <Route path="cartazes" element={<Protegida chave="cartazes"><Cartazes /></Protegida>} />
            <Route path="jornal" element={<Protegida chave="jornal"><Jornal /></Protegida>} />
            <Route path="relatorios" element={<Protegida chave="relatorios"><Relatorios /></Protegida>} />
            <Route path="sustentabilidade" element={<Protegida chave="esg"><Sustentabilidade /></Protegida>} />
            <Route path="scanner" element={<Protegida chave="scanner"><Scanner /></Protegida>} />
            <Route path="usuarios" element={<Protegida chave="usuarios"><Usuarios /></Protegida>} />
            <Route path="config" element={<Protegida chave="config"><Config /></Protegida>} />
            <Route path="mercado" element={<Protegida chave="mercado"><Mercado /></Protegida>} />
            <Route path="visitas" element={<Protegida chave="visitas"><Visitas /></Protegida>} />
            <Route path="manual" element={<Protegida chave="manual"><Manual /></Protegida>} />
            <Route path="plano" element={<Protegida chave="plano"><MeuPlano /></Protegida>} />
          </Route>
          {/* endereço exclusivo de cada mercado: #/bom-preco e #/bom-preco/whatsapp */}
          <Route path="/:mercado" element={<DoMercado><Suspense fallback={<TelaAbertura />}><JornalPapel /></Suspense></DoMercado>} />
          <Route path="/:mercado/whatsapp" element={<DoMercado><WhatsappOfertas /></DoMercado>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toasts />
      <AvisoCookies />
      <NovaSenha />
    </MarcaContexto.Provider>
  )
}
