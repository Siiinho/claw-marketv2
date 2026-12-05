import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tratarFotoNoServidor } from '../lib/fotoProduto'
import { urlBuscaGoogleImagens } from '../lib/produtoApi'
import { Botao, Campo, Icon, Modal, inputCls } from './ui'

const imagemDoTransfer = (dados) => {
  const item = [...(dados?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'))
  return item?.getAsFile() || [...(dados?.files || [])].find((f) => f.type.startsWith('image/')) || null
}
const linkDoTexto = (texto) => {
  const t = String(texto || '').trim()
  return /^(https?:\/\/\S+|data:image\/[a-z+.-]+;base64,\S+)$/i.test(t) ? t : null
}

// O link tem que ser o endereço da imagem, não o da página do Google. Aceita:
//  - endereço que termina em .jpg, .png, .webp etc.;
//  - página do Google Imagens que traz o endereço da foto no parâmetro imgurl;
//  - foto hospedada no Google (googleusercontent / gstatic), que nem sempre tem extensão.
const EXT_IMAGEM = /\.(jpe?g|png|gif|webp|avif|bmp|svg)(\?.*)?$/i
const linkPareceImagem = (texto) => {
  const t = String(texto || '').trim()
  if (!t) return { ok: false, motivo: 'Cole o link da foto no campo abaixo.' }
  if (t.startsWith('data:image/')) return { ok: true }
  let u
  try { u = new URL(t) } catch { return { ok: false, motivo: 'Esse link não é válido. Copie o endereço da imagem e cole de novo.' } }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, motivo: 'O link precisa começar com http:// ou https://.' }
  const imgurl = u.searchParams.get('imgurl')
  if (imgurl && EXT_IMAGEM.test(imgurl)) return { ok: true }
  if (EXT_IMAGEM.test(u.pathname)) return { ok: true }
  if (/(\.|^)(googleusercontent\.com|gstatic\.com)$/i.test(u.hostname)) return { ok: true }
  return { ok: false, motivo: 'Esse link não parece ser de uma imagem. Ele precisa terminar em .jpg, .png ou parecido. Copie o endereço da foto, não o da página.' }
}

// Abre o Google Imagens já com o nome do produto. A pessoa copia a foto certa lá e volta: o app
// recebe a foto pelo botão Colar, por Ctrl+V ou arrastando. O servidor confere as regras, tira o
// fundo e centraliza para o jornal (server/fotoProduto.js): aqui não há regra nenhuma.
// `salvaNaHora`: o produto já existe, então quem usa grava a foto em onFoto, sem esperar o Salvar.
export default function FotoGoogle({ produto, onFoto, toast, onNome, salvaNaHora = false, className = '' }) {
  const [pedindoNome, setPedindoNome] = useState(false)
  const [nomeDigitado, setNomeDigitado] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const ocupadoRef = useRef(false)
  const [ultima, setUltima] = useState(null) // foto recém-colada: permite voltar o fundo
  const [link, setLink] = useState('')
  const [recusa, setRecusa] = useState([]) // por que a última foto não serviu
  const [erroLink, setErroLink] = useState('') // link colado que não é uma imagem válida
  const [previaErro, setPreviaErro] = useState(false) // a prévia não carregou
  const pronto = Boolean(produto?.nome?.trim())
  const previaLink = linkPareceImagem(link).ok ? linkDoTexto(link) : null

  const receber = async (tarefa) => {
    if (ocupadoRef.current) return
    ocupadoRef.current = true
    setOcupado(true)
    try {
      const { foto, aviso } = await tarefa()
      onFoto(foto)
      toast?.(`${aviso} ${salvaNaHora ? 'Já está salva no produto.' : 'Confira e toque em salvar.'}`)
    } catch (erro) {
      toast?.(erro?.message || 'Não foi possível usar essa foto.', 'erro')
    } finally {
      ocupadoRef.current = false
      setOcupado(false)
    }
  }

  // `fonte`: arquivo ou { link }. O servidor baixa o link, confere e devolve a foto pronta.
  const tratar = async (fonte, manterFundo = false) => {
    setRecusa([])
    const r = await tratarFotoNoServidor(fonte, { manterFundo })
    setRecusa(r.motivos)
    if (r.motivos.length) throw new Error('Essa foto não serve para o jornal. Veja o motivo e escolha outra.')
    setUltima({ fonte, semFundo: r.semFundo })
    setLink('')
    return {
      aviso: manterFundo ? 'Foto com o fundo original.' : 'Foto adicionada sem fundo.',
      foto: {
        imagem: r.imagem,
        imagemManual: true,
        imagemAprovada: true,
        imagemTratada: true,
        imagemTratamento: 'imagem-manual-livre-v1',
        imagemCorrespondencia: 'confirmado-manualmente',
        imagemAltaResolucao: null,
        imagemIlustrativa: false,
        imagemCachePermanente: false,
        imagemOrigem: 'google-imagens-confirmado',
        imagemOrigemNome: 'Google Imagens (escolhida por você)',
        imagemOriginal: r.origem || null,
        imagemFonteUrl: r.origem || null,
        imagemPaginaUrl: null,
      },
    }
  }
  const usarArquivo = (arquivo) => receber(() => tratar(arquivo))
  const usarLink = (texto) => receber(() => tratar({ link: texto }))
  // Link digitado ou colado no campo: valida antes de mandar ao servidor.
  const usarLinkDigitado = () => {
    const valido = linkPareceImagem(link)
    if (!valido.ok) {
      setErroLink(valido.motivo)
      toast?.(valido.motivo, 'erro')
      return
    }
    setErroLink('')
    usarLink(linkDoTexto(link))
  }

  const usarTransfer = (dados) => {
    const arquivo = imagemDoTransfer(dados)
    if (arquivo) { usarArquivo(arquivo); return true }
    const link = linkDoTexto(dados?.getData?.('text/uri-list') || dados?.getData?.('text/plain'))
    if (link) { usarLink(link); return true }
    return false
  }

  const colar = async () => {
    if (!navigator.clipboard?.read) return toast?.('Este navegador não deixa colar pelo botão. Use Ctrl+V.', 'erro')
    let itens
    try {
      itens = await navigator.clipboard.read()
    } catch (_) {
      return toast?.('Permita o acesso à área de transferência ou use Ctrl+V.', 'erro')
    }
    for (const item of itens) {
      const tipo = item.types.find((t) => t.startsWith('image/'))
      if (tipo) return usarArquivo(await item.getType(tipo))
    }
    for (const item of itens) {
      if (!item.types.includes('text/plain')) continue
      const link = linkDoTexto(await (await item.getType('text/plain')).text())
      if (link) return usarLink(link)
    }
    return toast?.('Nada copiado. No Google, segure (ou clique com o botão direito) na foto e copie o endereço da imagem.', 'erro')
  }

  // Sem nome ainda: o que a pessoa escreve no pop-up vai para o cadastro e para a pesquisa.
  const pesquisarDigitado = () => {
    const nome = nomeDigitado.trim()
    onNome?.(nome)
    setPedindoNome(false)
    window.open(urlBuscaGoogleImagens({ ...produto, nome }), '_blank', 'noopener')
  }

  // Ctrl+V com uma imagem vale na tela toda enquanto o produto está aberto. Texto colado num
  // campo continua sendo só texto.
  const aoColar = useRef(null)
  aoColar.current = (e) => {
    if (!pronto) return
    const digitando = e.target?.closest?.('input, textarea, [contenteditable="true"]')
    if (digitando && !imagemDoTransfer(e.clipboardData)) return
    if (usarTransfer(e.clipboardData)) e.preventDefault()
  }
  useEffect(() => {
    const ouvir = (e) => aoColar.current(e)
    document.addEventListener('paste', ouvir)
    return () => document.removeEventListener('paste', ouvir)
  }, [])

  return (
    <div
      className={`rounded-xl border-2 border-navy/25 bg-white p-3 ${className}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (pronto && !usarTransfer(e.dataTransfer)) toast?.('Arraste a foto do produto, não a página.', 'erro') }}
    >
      <div className="flex flex-wrap gap-2">
        {pronto ? (
          <a href={urlBuscaGoogleImagens(produto)} target="_blank" rel="noreferrer"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-4 text-base font-bold text-white shadow-[0_2px_0_rgba(0,0,0,.25)] hover:bg-navy-light">
            <Icon name="Search" size={19} /> Buscar foto no Google
          </a>
        ) : (
          <button type="button" onClick={() => { setNomeDigitado(''); setPedindoNome(true) }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-4 text-base font-bold text-white shadow-[0_2px_0_rgba(0,0,0,.25)] hover:bg-navy-light">
            <Icon name="Search" size={19} /> Buscar foto no Google
          </button>
        )}
        {pronto && (
          <button type="button" onClick={colar} disabled={ocupado}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-bengala px-4 text-base font-bold text-white shadow-[0_2px_0_rgba(0,0,0,.25)] disabled:opacity-50">
            <Icon name={ocupado ? 'LoaderCircle' : 'ClipboardPaste'} size={16} className={ocupado ? 'animate-spin' : ''} /> Colar
          </button>
        )}
        {ultima && (
          <button type="button" disabled={ocupado} onClick={() => receber(() => tratar(ultima.fonte, ultima.semFundo))}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-ink-soft/25 bg-white px-3 text-sm font-semibold text-ink disabled:opacity-50">
            <Icon name="RotateCcw" size={16} /> {ultima.semFundo ? 'Voltar o fundo' : 'Tirar o fundo'}
          </button>
        )}
      </div>
      {pronto && (
        <div className="mt-3 rounded-xl border border-ink-soft/15 bg-cream p-3">
          <label htmlFor="link-foto-produto" className="mb-1 block text-sm font-bold text-navy">Colar link da imagem</label>
          <ol className="mb-2 list-decimal space-y-0.5 pl-5 text-sm leading-snug text-ink">
            <li>Abra a foto no Google Imagens e toque nela para abrir.</li>
            <li>Toque nos 3 pontinhos.</li>
            <li>Toque em Compartilhar.</li>
            <li>Toque em Copiar link.</li>
            <li>Cole o link aqui.</li>
          </ol>
          <div className="flex gap-2">
            <input id="link-foto-produto" value={link} onChange={(e) => { setLink(e.target.value); setErroLink(''); setPreviaErro(false) }} inputMode="url" autoComplete="off" aria-label="Colar link da imagem" placeholder="Cole aqui o link da foto"
              onPaste={(e) => { const l = linkDoTexto(e.clipboardData.getData('text/plain')); if (l) { e.preventDefault(); setLink(l.startsWith('data:') ? '' : l); setErroLink(''); setPreviaErro(false) } }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); usarLinkDigitado() } }}
              className={`${inputCls} min-h-11 min-w-0 flex-1`} />
            <button type="button" disabled={ocupado || !link.trim()} onClick={usarLinkDigitado}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-navy/40 bg-navy px-3 text-sm font-bold text-white disabled:opacity-50">
              <Icon name={ocupado ? 'LoaderCircle' : 'Download'} size={16} className={ocupado ? 'animate-spin' : ''} /> Usar link
            </button>
          </div>
          {erroLink && (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm font-medium text-[#a61f1f]">
              <Icon name="AlertCircle" size={15} className="mt-0.5 shrink-0" /> {erroLink}
            </p>
          )}
          {previaLink && !erroLink && (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-ink-soft/15 bg-white p-2">
              {previaErro ? (
                <p className="text-sm text-ink">Não consegui abrir essa imagem. Confira se o link é o endereço da foto, não o da página.</p>
              ) : (
                <>
                  <img src={previaLink} alt="Prévia da foto colada" className="h-16 w-16 shrink-0 rounded-lg border border-ink-soft/15 bg-white object-contain" onError={() => setPreviaErro(true)} />
                  <p className="text-sm leading-snug text-ink"><span className="font-bold">Prévia:</span> é essa a foto do produto? Se for, toque em “Usar link”.</p>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {recusa.length > 0 && (
        <div role="alert" className="mt-2 rounded-lg border border-critical/30 bg-critical/5 px-2.5 py-2 text-sm text-ink">
          <p className="font-bold">Foto recusada:</p>
          <ul className="list-disc pl-5">{recusa.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
      {pronto && <p className="mt-2 text-sm leading-snug text-ink">No Google, abra a foto, copie o endereço da imagem (ou a própria imagem), volte e toque em Colar.</p>}
      {/* fora do formulário onde esta caixa está: os botões daqui não podem salvar o produto */}
      {pedindoNome && createPortal(
        <div className="app-ui">
      <Modal
        open
        onClose={() => setPedindoNome(false)}
        titulo="Buscar foto no Google"
        footer={<>
          <Botao type="button" variante="contorno" onClick={() => setPedindoNome(false)}>Cancelar</Botao>
          <Botao type="button" disabled={!nomeDigitado.trim()} onClick={pesquisarDigitado}><Icon name="Search" size={17} /> Pesquisar</Botao>
        </>}
      >
        <Campo label="Qual é o produto? Escreva nome, marca e tamanho">
          <input autoFocus className={`${inputCls} min-h-12 text-base`} value={nomeDigitado} onChange={(e) => setNomeDigitado(e.target.value)} placeholder="Ex.: Suco Tang Laranja 18g"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (nomeDigitado.trim()) pesquisarDigitado() } }} />
        </Campo>
        <p className="mt-2 text-sm text-ink">O nome também entra no cadastro. O Google abre em outra aba: copie a foto e volte aqui.</p>
      </Modal>
        </div>,
        document.body,
      )}
    </div>
  )
}
