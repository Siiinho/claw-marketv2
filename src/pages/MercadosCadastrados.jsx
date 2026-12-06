// Mercados cadastrados no ClawMarket: só o admin master (login "admin") vê esta tela.
// Os dados vêm de /api/admin-mercados, que confere no servidor se o login é o master;
// nenhum mercado comum consegue ler esta lista, mesmo abrindo o endereço na mão.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store/StoreContext'
import { Icon, Secao, Indicador, Abas, Botao, Campo, inputCls, EmptyState, Pill } from '../components/ui'
import { adminMercados } from '../lib/nuvem'

const FUSO = 'America/Sao_Paulo'
const diaSP = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: FUSO }) // AAAA-MM-DD
const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')

const STATUS = {
  em_teste: { l: 'Em teste', c: '#7a5a00', bg: '#fff3c4' },
  teste_vencido: { l: 'Teste vencido', c: '#a61f1f', bg: '#fde4e4' },
  ativo: { l: 'Ativo', c: '#15803d', bg: '#e2f3ea' },
  vencido: { l: 'Vencido', c: '#a61f1f', bg: '#fde4e4' },
  atrasado: { l: 'Atrasado', c: '#a61f1f', bg: '#fde4e4' },
  pendente: { l: 'Aguardando pagamento', c: '#7a5a00', bg: '#fff3c4' },
  cancelado: { l: 'Cancelado', c: '#3b4656', bg: '#e8edf3' },
  cortesia: { l: 'Cortesia', c: '#2e6fb0', bg: '#e6f1fb' },
  sem_assinatura: { l: 'Sem assinatura', c: '#3b4656', bg: '#e8edf3' },
}
const FILTROS = [
  { id: 'hoje', rotulo: 'Hoje' },
  { id: '7dias', rotulo: 'Últimos 7 dias', rotuloCurto: '7 dias' },
  { id: 'todos', rotulo: 'Todos' },
]
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function StatusWebhook({ w }) {
  if (!w) return <span className="text-xs text-ink-soft">Não enviado</span>
  return w.ok
    ? <Pill cor="#15803d" bg="#e2f3ea"><Icon name="CircleCheck" size={13} /> Enviado {dataHora(w.enviadoEm)}</Pill>
    : <Pill cor="#a61f1f" bg="#fde4e4"><Icon name="CircleAlert" size={13} /> Falhou{w.erro ? `: ${w.erro}` : ''}</Pill>
}

export default function MercadosCadastrados() {
  const { usuario, toast } = useStore()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [filtro, setFiltro] = useState('todos')
  const [busca, setBusca] = useState('')
  const [url, setUrl] = useState('')
  const [ocupado, setOcupado] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const j = await adminMercados('lista')
      setDados(j)
      // o campo já vem com a URL em uso (tela, variável da Vercel ou o padrão do servidor)
      setUrl(j.webhook?.url || j.webhook?.efetiva || '')
    } catch (e) {
      setErro(e.status === 403 ? 'Só o login admin master, conectado à nuvem, vê os mercados cadastrados.' : e.message)
    } finally {
      setCarregando(false)
    }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const mercados = dados?.mercados || []
  const hoje = diaSP(new Date().toISOString())
  const seteDias = Date.now() - 7 * 864e5
  const contadores = useMemo(() => ({
    hoje: mercados.filter((m) => diaSP(m.criadoEm) === hoje).length,
    emTeste: mercados.filter((m) => m.status === 'em_teste').length,
    total: mercados.length,
  }), [mercados, hoje])
  const lista = useMemo(() => {
    const q = semAcento(busca.trim())
    return mercados
      .filter((m) => (filtro === 'hoje' ? diaSP(m.criadoEm) === hoje : filtro === '7dias' ? new Date(m.criadoEm).getTime() >= seteDias : true))
      .filter((m) => !q || semAcento(`${m.nome} ${m.dono}`).includes(q))
      .sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm))
  }, [mercados, filtro, busca, hoje, seteDias])

  const acao = async (nome, corpo, sucesso) => {
    setOcupado(nome)
    try {
      const r = await adminMercados(nome, corpo)
      if (r.enviado === false) toast('Sem URL do webhook: nada foi enviado.', 'info')
      else if (r.ok === false) toast(`O webhook não respondeu certo (${r.erro || 'erro'}).`, 'erro')
      else toast(sucesso, 'sucesso')
      if (nome !== 'testar') carregar()
    } catch (e) {
      toast(e.message, 'erro')
    } finally {
      setOcupado('')
    }
  }

  if (!usuario?.master) return null

  return (
    <div className="space-y-5 pb-24">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Indicador rotulo="Cadastros hoje" valor={dados ? contadores.hoje : '—'} icone="CalendarPlus" detalhe={new Date().toLocaleDateString('pt-BR', { timeZone: FUSO })} />
        <Indicador rotulo="Em teste grátis" valor={dados ? contadores.emTeste : '—'} icone="Hourglass" cor="#b7791f" />
        <Indicador rotulo="Total de mercados" valor={dados ? contadores.total : '—'} icone="Building2" />
      </div>

      <Secao titulo="Mercados cadastrados" descricao="Do mais recente para o mais antigo. Só o login admin master vê esta lista."
        acao={<Botao variante="contorno" onClick={carregar} disabled={carregando}><Icon name="RefreshCw" size={16} className={carregando ? 'animate-spin' : ''} /> Atualizar</Botao>}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <Abas itens={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Período do cadastro" className="md:w-[26rem]" />
          <label className="relative block flex-1">
            <span className="sr-only">Buscar por mercado ou dono</span>
            <Icon name="Search" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input className={`${inputCls} min-h-11 pl-9`} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome do mercado ou do dono" />
          </label>
        </div>

        {erro && <p className="mt-4 rounded-xl bg-critical/10 px-4 py-3 text-sm font-semibold text-critical" role="alert">{erro}</p>}
        {carregando && !dados && <p className="mt-4 text-sm text-ink-soft">Carregando os mercados…</p>}
        {dados && lista.length === 0 && (
          <div className="mt-4"><EmptyState icon="Building2" titulo={filtro === 'hoje' && !busca ? 'Nenhum cadastro novo hoje' : 'Nenhum mercado encontrado'} descricao={busca ? 'Tente outro nome.' : 'Troque o período para ver os outros.'} /></div>
        )}

        {lista.length > 0 && (
          <>
            {/* computador: tabela */}
            <div className="-mx-4 mt-4 hidden overflow-x-auto md:-mx-5 lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-ink-soft/10 bg-cream/60 text-left text-xs text-ink-soft">
                    {['Mercado', 'Dono / responsável', 'Contato', 'Cadastro', 'Plano', 'Lojas', 'Webhook'].map((t, i) => (
                      <th key={t} className={`py-2.5 font-semibold ${i === 0 ? 'px-4 md:px-5' : 'px-3'}`}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-soft/8">
                  {lista.map((m) => {
                    const s = STATUS[m.status] || STATUS.sem_assinatura
                    return (
                      <tr key={m.id} className="align-top hover:bg-cream-200/50">
                        <td className="px-4 py-3 md:px-5">
                          <div className="font-bold text-ink">{m.nome}</div>
                          <div className="text-xs text-ink-soft">#/{m.id}</div>
                        </td>
                        <td className="px-3 py-3 text-ink">{m.dono || '—'}</td>
                        <td className="px-3 py-3">
                          <div className="break-all text-ink">{m.email || '—'}</div>
                          <div className="text-xs text-ink-soft">{m.whatsapp || '—'}</div>
                        </td>
                        <td className="num-tab whitespace-nowrap px-3 py-3 text-ink">{dataHora(m.criadoEm)}</td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-ink">{m.plano}</div>
                          <Pill cor={s.c} bg={s.bg} className="mt-1">{s.l}</Pill>
                        </td>
                        <td className="num-tab px-3 py-3 text-center text-ink">{m.lojas ?? '—'}</td>
                        <td className="px-3 py-3">
                          <StatusWebhook w={m.webhook} />
                          <button type="button" className="mt-1 block text-xs font-bold text-navy underline disabled:opacity-50" disabled={!!ocupado}
                            onClick={() => acao('reenviar', { mercado: m.id }, `Cadastro do ${m.nome} enviado ao webhook.`)}>
                            {ocupado === 'reenviar' ? 'Enviando…' : m.webhook ? 'Reenviar' : 'Enviar agora'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {/* celular e tablet: cartões */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:hidden">
              {lista.map((m) => {
                const s = STATUS[m.status] || STATUS.sem_assinatura
                return (
                  <div key={m.id} className="card-bengala min-w-0 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-ink">{m.nome}</p>
                        <p className="text-xs text-ink-soft">#/{m.id} · {dataHora(m.criadoEm)}</p>
                      </div>
                      <Pill cor={s.c} bg={s.bg} className="shrink-0">{s.l}</Pill>
                    </div>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                      <dt className="text-ink-soft">Dono</dt><dd className="min-w-0 truncate text-ink">{m.dono || '—'}</dd>
                      <dt className="text-ink-soft">E-mail</dt><dd className="min-w-0 break-all text-ink">{m.email || '—'}</dd>
                      <dt className="text-ink-soft">WhatsApp</dt><dd className="text-ink">{m.whatsapp || '—'}</dd>
                      <dt className="text-ink-soft">Plano</dt><dd className="text-ink">{m.plano}</dd>
                      <dt className="text-ink-soft">Lojas</dt><dd className="num-tab text-ink">{m.lojas ?? '—'}</dd>
                    </dl>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-soft/10 pt-3">
                      <StatusWebhook w={m.webhook} />
                      <button type="button" className="min-h-10 text-sm font-bold text-navy underline disabled:opacity-50" disabled={!!ocupado}
                        onClick={() => acao('reenviar', { mercado: m.id }, `Cadastro do ${m.nome} enviado ao webhook.`)}>
                        {m.webhook ? 'Reenviar' : 'Enviar agora'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </Secao>

      <Secao titulo="Webhook de cadastro novo" descricao="Quando um mercado se cadastra, o servidor envia na hora um POST com nome do mercado, dono, e-mail, WhatsApp, plano e data. Campo vazio usa a variável WEBHOOK_CADASTRO_URL da Vercel ou a URL padrão. Se o envio falhar, o cadastro segue normal.">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex-1">
            <Campo label="URL do webhook (https://)">
              <input className={inputCls} inputMode="url" value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://exemplo.com/webhook/cadastro" disabled={!dados} />
            </Campo>
          </div>
          <div className="flex flex-wrap gap-2">
            <Botao onClick={() => acao('config', { url }, url ? 'URL do webhook salva.' : 'URL do webhook apagada.')} disabled={!dados || !!ocupado}>
              <Icon name={ocupado === 'config' ? 'Loader2' : 'Save'} size={16} className={ocupado === 'config' ? 'animate-spin' : ''} /> Salvar
            </Botao>
            <Botao variante="contorno" onClick={() => acao('testar', {}, 'Evento de teste enviado com sucesso.')} disabled={!dados || !!ocupado || (url !== (dados?.webhook?.url || dados?.webhook?.efetiva || ''))}>
              <Icon name={ocupado === 'testar' ? 'Loader2' : 'Send'} size={16} className={ocupado === 'testar' ? 'animate-spin' : ''} /> Testar webhook
            </Botao>
          </div>
        </div>
        <ul className="mt-3 space-y-1 text-sm text-ink-soft">
          {dados?.webhook?.origem === 'variavel' && <li>Usando a URL da variável WEBHOOK_CADASTRO_URL da Vercel (o campo acima, se preenchido, tem prioridade).</li>}
          {url !== (dados?.webhook?.url || dados?.webhook?.efetiva || '') && <li>Salve a URL antes de testar.</li>}
          {dados?.webhook?.origem === 'padrao' && <li>Usando a URL padrão do sistema (caixa de teste do webhook.site). Para trocar, cole outra e salve.</li>}
          <li>Nunca vão no envio: senha, token, código da equipe, documento ou dados de pagamento.</li>
          {dados?.webhook?.assinado && <li>Cada envio leva a assinatura x-clawmarket-assinatura (HMAC SHA-256).</li>}
        </ul>
      </Secao>
    </div>
  )
}
