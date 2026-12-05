import { useState } from 'react'
import { useStore } from '../store/StoreContext'
import { erroSenhaFraca } from '../lib/nuvem'

// Volta do link "Esqueci minha senha" (?recuperar=1&code=...): o Supabase já entrou com o código
// do e-mail; aqui a pessoa escolhe a senha nova.
const CHAVE = 'clawmarket:recuperar-senha'
if (typeof window !== 'undefined' && /[?&]recuperar=1/.test(window.location.search)) {
  try { sessionStorage.setItem(CHAVE, '1') } catch (_) { /* sem memória */ }
}

export default function NovaSenha() {
  const { usuario, carregandoSessao, trocarSenha, toast } = useStore()
  const [ativo, setAtivo] = useState(() => { try { return sessionStorage.getItem(CHAVE) === '1' } catch (_) { return false } })
  const [nova, setNova] = useState('')
  const [repetir, setRepetir] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  if (!ativo || carregandoSessao) return null
  const fechar = () => {
    try { sessionStorage.removeItem(CHAVE) } catch (_) { /* ok */ }
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`)
    setAtivo(false)
  }
  if (!usuario) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true" aria-label="Link vencido">
        <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-ink">
          <p className="text-lg font-extrabold text-navy">Link vencido ou já usado</p>
          <p className="mt-2 text-sm">Peça um link novo em "Esqueci minha senha".</p>
          <button type="button" onClick={fechar} className="mt-4 min-h-11 w-full rounded-lg bg-navy font-bold text-white">Entendi</button>
        </div>
      </div>
    )
  }
  const salvar = async (e) => {
    e.preventDefault()
    if (erroSenhaFraca(nova)) return setErro(erroSenhaFraca(nova))
    if (nova !== repetir) return setErro('As duas senhas não são iguais.')
    setEnviando(true)
    const r = await trocarSenha(nova)
    setEnviando(false)
    if (!r.ok) return setErro(r.erro)
    toast('Senha nova salva!')
    fechar()
  }
  const CLS = 'w-full rounded-lg border border-ink-soft/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-bengala focus:ring-2 focus:ring-bengala/20'
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true" aria-label="Criar senha nova">
      <form onSubmit={salvar} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 text-ink">
        <p className="text-lg font-extrabold text-navy">Crie a sua senha nova</p>
        <input type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Senha nova (8 ou mais, letras e números)" className={CLS} />
        <input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} placeholder="Repita a senha" className={CLS} />
        {erro && <p className="text-sm text-critical">{erro}</p>}
        <button type="submit" disabled={enviando} className="min-h-11 w-full rounded-lg bg-bengala font-bold text-white disabled:opacity-60">{enviando ? 'Salvando…' : 'Salvar senha'}</button>
      </form>
    </div>
  )
}
