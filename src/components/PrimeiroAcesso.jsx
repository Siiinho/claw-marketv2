// Primeiros passos do mercado novo, no início: a lista do guia (components/Guia.jsx) com o
// passo atual aberto. Enquanto não termina, as outras telas ficam com cadeado.
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { Icon } from './ui'
import { linkJornal } from './cartazes/QrJornal'
import { useGuia, ehDonoDeMercadoNovo } from './Guia'

// aparece para o dono de um mercado novo enquanto o guia não terminou (não dá para esconder:
// é ele que leva a pessoa pelos passos) e, no fim, até ele fechar o "Tudo pronto"
export function mostraPrimeiroAcesso(usuario, config) {
  if (!ehDonoDeMercadoNovo(usuario)) return false
  return !config?.guiaConcluido || !config?.guiaEscondido
}

export default function PrimeiroAcesso({ compacto = false }) {
  const { usuario, config, salvarConfig, toast } = useStore()
  const guia = useGuia()
  const navigate = useNavigate()
  const link = linkJornal()
  const copiar = (texto, aviso, k) => {
    navigator.clipboard?.writeText(texto).then(() => toast(aviso), () => toast('Não deu para copiar. Segure no texto e copie.', 'erro'))
    guia.marcar(k)
  }
  const nomeMercado = guia.nomeMercado || ''
  const concluido = !!config.guiaConcluido

  const acoes = {
    marca: <>
      <Botao onClick={() => navigate('/mercado')}><Icon name="Upload" size={16} /> Colocar a logo</Botao>
      <Botao claro onClick={() => guia.marcar('semLogo')}>Ainda não tenho logo</Botao>
    </>,
    loja: <Botao onClick={() => navigate('/mercado')}><Icon name="Store" size={16} /> Cadastrar a loja</Botao>,
    equipe: <>
      {usuario.convite && <Botao onClick={() => copiar(usuario.convite, 'Código copiado!', 'equipe')}><Icon name="Copy" size={16} /> Copiar código {usuario.convite}</Botao>}
      <Botao claro onClick={() => guia.marcar('equipe')}>Vou fazer sozinho</Botao>
    </>,
    publicou: <Botao onClick={() => navigate('/jornal')}><Icon name="Newspaper" size={16} /> Montar o jornal</Botao>,
    validade: <>
      <Botao onClick={() => navigate('/scanner')}><Icon name="CalendarSearch" size={16} /> Conferir validade</Botao>
      <Botao claro onClick={() => guia.marcar('validade')}>Faço depois</Botao>
    </>,
    divulgou: <>
      <Botao data-guia="divulgar" onClick={() => copiar(link, 'Link copiado! Mande no WhatsApp dos clientes.', 'divulgou')}><Icon name="Copy" size={16} /> Copiar link</Botao>
      <Botao claro href={link} onClick={() => guia.marcar('divulgou')}><Icon name="ExternalLink" size={16} /> Ver como o cliente</Botao>
      <Botao claro onClick={() => navigate('/cartazes')}><Icon name="QrCode" size={16} /> Cartaz com QR</Botao>
    </>,
  }
  const textos = {
    equipe: usuario.convite
      ? <>Quem trabalha no mercado entra em <b>Sou da equipe</b> com o código <b className="num-tab tracking-[0.2em] text-navy">{usuario.convite}</b>.</>
      : null,
    divulgou: <>O link do seu jornal é <span className="break-all font-semibold text-navy">{link.replace(/^https?:\/\//, '')}</span>. Ele atualiza sozinho a cada jornal novo.</>,
  }

  const passos = guia.passos
  const total = passos.length || 1
  const feitos = concluido ? total : guia.feitos
  const proximo = concluido ? null : guia.atual

  return (
    <section className="card-bengala overflow-hidden p-0" aria-labelledby="guia-titulo">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-navy px-4 py-4 text-white md:px-6">
        <div className="min-w-0 flex-1">
          <h2 id="guia-titulo" className="display-bengala text-[26px] leading-none md:text-[30px]">
            {concluido ? 'Tudo pronto!' : `Primeiros passos${nomeMercado ? ` do ${nomeMercado}` : ''}`}
          </h2>
          <p className="mt-1 text-sm text-white/85">
            {concluido ? 'Seu jornal está no ar e o ClawMarket inteiro está liberado.' : `${feitos} de ${total} feitos. Siga na ordem: as outras telas abrem quando você terminar.`}
          </p>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20 sm:w-40" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitos} aria-label="Passos feitos">
          <span className="block h-full rounded-full bg-offer transition-[width] duration-500" style={{ width: `${(feitos / total) * 100}%` }} />
        </div>
        {concluido && (
          <button type="button" onClick={() => salvarConfig({ guiaEscondido: true })} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-white/85 hover:bg-white/10 hover:text-white">
            <Icon name="Check" size={16} /> Fechar
          </button>
        )}
      </div>

      {!concluido && (
        <ol className="divide-y divide-ink-soft/10">
          {passos.map((p, i) => {
            const atual = p === proximo
            if (compacto && !atual && !p.feito) return null
            return (
              <li key={p.k} className={`flex gap-3 px-4 py-3.5 md:gap-4 md:px-6 ${atual ? 'bg-cream' : ''}`}>
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ${p.feito ? 'bg-success text-white' : atual ? 'bg-bengala text-white' : 'bg-ink-soft/15 text-ink-soft'}`} aria-hidden="true">
                  {p.feito ? <Icon name="Check" size={18} strokeWidth={3} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`font-bold ${p.feito ? 'text-ink-soft line-through decoration-2' : 'text-ink'}`}>
                    {p.titulo}
                    {p.opcional && !p.feito && <span className="ml-2 text-xs font-semibold text-ink-soft">(dá para pular)</span>}
                    <span className="sr-only">{p.feito ? ' (feito)' : atual ? ' (passo atual)' : ' (ainda não)'}</span>
                  </p>
                  {atual && <p className="mt-0.5 text-sm text-ink">{textos[p.k] || p.texto}</p>}
                  {atual && <div className="mt-2.5 flex flex-wrap gap-2">{acoes[p.k]}</div>}
                </div>
                {!p.feito && !atual && <Icon name="Lock" size={16} className="mt-2 shrink-0 text-ink-soft/60" aria-hidden="true" />}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function Botao({ claro, href, children, ...props }) {
  const cls = `inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-bold ${claro ? 'border-2 border-navy/30 bg-white text-navy hover:border-navy' : 'bg-bengala text-white hover:bg-bengala-dark'}`
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={cls} {...props}>{children}</a>
  return <button type="button" className={cls} {...props}>{children}</button>
}
