// Testes do domínio personalizado: node --test tests/   (sem dependências)
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  gerarSlug, baseDoEndereco, candidato, escolherEndereco, enderecoValido, formatoValido,
  normalizarDominioBase, classificarHost, caminhoPublico, linkPublicoDoMercado,
} from '../src/lib/dominio.js'
import { responderHost, limparCache } from '../server/dominioHost.js'
import { tokenConfere, conferirWildcard } from '../api/dominio.js'

test('slug: acentos, maiúsculas, espaços e símbolos', () => {
  assert.equal(gerarSlug('Pão de Açúcar'), 'pao-de-acucar')
  assert.equal(gerarSlug('Bengala Supermercado'), 'bengala-supermercado')
  assert.equal(gerarSlug('  --Mercado   São José!!  '), 'mercado-sao-jose')
  assert.equal(gerarSlug('Silva & Filhos'), 'silva-e-filhos')
  assert.equal(gerarSlug('Mercado 🛒 Bom'), 'mercado-bom')
  assert.equal(gerarSlug('Mercadinho Nº1 (Centro)'), 'mercadinho-n-1-centro')
  assert.equal(gerarSlug('Super.Mercado_Dias'), 'super-mercado-dias')
})
test('slug: limite de 32 sem hífen no fim', () => {
  assert.equal(gerarSlug('Supermercado Família Ñandú Åsa Ýpsilon'), 'supermercado-familia-nandu-asa-y')
  assert.equal(gerarSlug('abcdefghijklmnopqrstuvwxyz abcd efgh'), 'abcdefghijklmnopqrstuvwxyz-abcd')
  assert.ok(gerarSlug('x'.repeat(100)).length === 32)
})
test('slug: vazio ou só símbolos usa o reserva', () => {
  assert.equal(gerarSlug(''), '')
  assert.equal(gerarSlug('!!! ###'), '')
  assert.equal(gerarSlug(null), '')
  assert.equal(baseDoEndereco('!!!'), 'meu-mercado')
  assert.equal(baseDoEndereco(''), 'meu-mercado')
  assert.equal(baseDoEndereco('X'), 'x-mercado')
  assert.equal(baseDoEndereco('Qualquer', 'Meu Endereço'), 'meu-endereco')
})
test('reservados não viram endereço nem subdomínio', () => {
  for (const r of ['www', 'api', 'admin', 'app', 'encarte', 'login', 'mail', 'demo', 'mercado', 'bengala-'])
    assert.equal(enderecoValido(r), false, r)
  assert.equal(enderecoValido('bengala'), true)
  assert.equal(escolherEndereco('WWW'), 'www-2')
  assert.equal(escolherEndereco('API'), 'api-2')
  assert.equal(escolherEndereco('Encarte'), 'encarte-2')
})
test('formato de DNS: sem hífen nas pontas, sem "--", 2 a 40', () => {
  assert.equal(formatoValido('a'), false)
  assert.equal(formatoValido('ab'), true)
  assert.equal(formatoValido('-ab'), false)
  assert.equal(formatoValido('ab-'), false)
  assert.equal(formatoValido('xn--abc'), false)
  assert.equal(formatoValido('a'.repeat(40)), true)
  assert.equal(formatoValido('a'.repeat(41)), false)
  assert.equal(formatoValido('Bengala'), false)
})
test('nome duplicado: -2, -3... determinístico e dentro de 40', () => {
  const existentes = new Set(['mercado-do-ze', 'mercado-do-ze-2'])
  assert.equal(escolherEndereco('Mercado do Zé', '', (c) => existentes.has(c)), 'mercado-do-ze-3')
  assert.equal(escolherEndereco('Mercado do Zé', '', () => false), 'mercado-do-ze')
  const base = 'a'.repeat(32)
  assert.equal(candidato(base, 2), `${'a'.repeat(32)}-2`)
  assert.equal(candidato(base, 12345678), `${'a'.repeat(31)}-12345678`)
  assert.ok(candidato(base, 12345678).length <= 40)
  assert.equal(candidato('abc-def-ghi-jkl-mno-pqr-stu-vwx-y', 123456789), 'abc-def-ghi-jkl-mno-pqr-stu-vw-123456789')
})
test('domínio base: normaliza e recusa lixo', () => {
  assert.equal(normalizarDominioBase('clawmarket.com.br'), 'clawmarket.com.br')
  assert.equal(normalizarDominioBase(' https://www.ClawMarket.com.br/ '), 'clawmarket.com.br')
  assert.equal(normalizarDominioBase('*.clawmarket.com.br'), 'clawmarket.com.br')
  assert.equal(normalizarDominioBase(''), '')
  assert.equal(normalizarDominioBase(undefined), '')
  assert.equal(normalizarDominioBase('localhost'), '')
})
test('host -> mercado', () => {
  const B = 'clawmarket.com.br'
  assert.deepEqual(classificarHost('bengala.clawmarket.com.br', B), { tipo: 'mercado', subdominio: 'bengala' })
  assert.deepEqual(classificarHost('Bengala.ClawMarket.com.br:443', B), { tipo: 'mercado', subdominio: 'bengala' })
  assert.deepEqual(classificarHost('clawmarket.com.br', B), { tipo: 'app' })
  assert.deepEqual(classificarHost('www.clawmarket.com.br', B), { tipo: 'app' })
  assert.deepEqual(classificarHost('app.clawmarket.com.br', B), { tipo: 'app' })
  assert.deepEqual(classificarHost('api.clawmarket.com.br', B), { tipo: 'invalido' })
  assert.deepEqual(classificarHost('a.b.clawmarket.com.br', B), { tipo: 'invalido' })
  assert.deepEqual(classificarHost('evilclawmarket.com.br', B), { tipo: 'outro' })
  assert.deepEqual(classificarHost('bengala.clawmarket.com.br.evil.com', B), { tipo: 'outro' })
  assert.deepEqual(classificarHost('claw-marketv2.vercel.app', B), { tipo: 'outro' })
  // sem domínio base: tudo é o app de sempre (#/slug)
  assert.deepEqual(classificarHost('bengala.clawmarket.com.br', ''), { tipo: 'outro' })
})
test('fallback #/slug continua igual para quem já existe', () => {
  assert.equal(caminhoPublico('encarte', 'bengala'), '#/bengala')
  assert.equal(caminhoPublico('whatsapp', 'bengala'), '#/whatsapp')
  assert.equal(caminhoPublico('encarte', 'bom-preco'), '#/bom-preco')
  assert.equal(caminhoPublico('folhear', 'bom-preco'), '#/bom-preco')
  assert.equal(caminhoPublico('whatsapp', 'bom-preco'), '#/bom-preco/whatsapp')
  assert.equal(caminhoPublico('encarte', 'bom-preco', { noSubdominio: true }), '#/')
  assert.equal(caminhoPublico('whatsapp', 'bom-preco', { noSubdominio: true }), '#/whatsapp')
})
test('link do painel: domínio personalizado só quando ativo', () => {
  const o = { mercado: 'bom-preco', subdominio: 'bom-preco', origem: 'https://claw-marketv2.vercel.app/' }
  assert.equal(linkPublicoDoMercado({ ...o, status: 'pending', dominioBase: 'clawmarket.com.br' }), 'https://claw-marketv2.vercel.app/#/bom-preco')
  assert.equal(linkPublicoDoMercado({ ...o, status: 'active', dominioBase: '' }), 'https://claw-marketv2.vercel.app/#/bom-preco')
  assert.equal(linkPublicoDoMercado({ ...o, status: 'active', dominioBase: 'clawmarket.com.br' }), 'https://bom-preco.clawmarket.com.br/')
  assert.equal(linkPublicoDoMercado({ ...o, status: 'active', dominioBase: 'clawmarket.com.br', pagina: 'whatsapp' }), 'https://bom-preco.clawmarket.com.br/#/whatsapp')
  assert.equal(linkPublicoDoMercado({ mercado: 'bengala', subdominio: 'bengala', status: 'pending', dominioBase: 'clawmarket.com.br', origem: 'https://claw-marketv2.vercel.app' }), 'https://claw-marketv2.vercel.app/#/bengala')
})

// ---------- middleware (servidor) ----------
const ENV = { VITE_DOMINIO_BASE: 'clawmarket.com.br', VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' }
const ATIVOS = { bengala: 'bengala', 'demo-2': 'demo', 'bom-preco': 'bom-preco' }
function bancoFalso(respostas = ATIVOS, chamadas = []) {
  return async (url, opcoes) => {
    const { p_subdominio } = JSON.parse(opcoes.body)
    chamadas.push({ url, p_subdominio, apikey: opcoes.headers.apikey })
    return new Response(JSON.stringify(respostas[p_subdominio] ?? null), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}
const pedido = (host, caminho = '/') => new Request(`https://${host}${caminho}`, { headers: { host } })

test('middleware: subdomínio ativo segue para o app só com aquele mercado', async () => {
  limparCache()
  const chamadas = []
  const r = await responderHost(pedido('bengala.clawmarket.com.br'), { env: ENV, fetch: bancoFalso(ATIVOS, chamadas) })
  assert.equal(r.headers.get('x-middleware-next'), '1')
  assert.equal(r.headers.get('x-clawmarket-mercado'), 'bengala')
  assert.equal(chamadas[0].p_subdominio, 'bengala')
  assert.match(chamadas[0].url, /\/rest\/v1\/rpc\/cm_mercado_do_subdominio$/)
  const r2 = await responderHost(pedido('demo-2.clawmarket.com.br'), { env: ENV, fetch: bancoFalso() })
  assert.equal(r2.headers.get('x-clawmarket-mercado'), 'demo')
})
test('middleware: subdomínio desconhecido -> 404 sem dado de nenhum mercado', async () => {
  limparCache()
  const r = await responderHost(pedido('nao-existe.clawmarket.com.br'), { env: ENV, fetch: bancoFalso() })
  assert.equal(r.status, 404)
  assert.equal(r.headers.get('x-middleware-next'), null)
  assert.equal(r.headers.get('x-clawmarket-mercado'), null)
  const html = await r.text()
  for (const m of ['bengala', 'Bengala', 'bom-preco', 'demo']) assert.ok(!html.includes(m), `404 não cita ${m}`)
})
test('middleware: reservado/2 níveis -> 404 sem nem perguntar ao banco', async () => {
  limparCache()
  const chamadas = []
  for (const h of ['api.clawmarket.com.br', 'www.bengala.clawmarket.com.br', 'x--y.clawmarket.com.br']) {
    const r = await responderHost(pedido(h), { env: ENV, fetch: bancoFalso(ATIVOS, chamadas) })
    assert.equal(r.status, 404, h)
  }
  assert.equal(chamadas.length, 0)
})
test('middleware: banco fora do ar -> 503, nunca outro mercado', async () => {
  limparCache()
  const r = await responderHost(pedido('bengala.clawmarket.com.br'), { env: ENV, fetch: async () => { throw new Error('rede') } })
  assert.equal(r.status, 503)
  assert.equal(r.headers.get('x-clawmarket-mercado'), null)
  const r2 = await responderHost(pedido('bom-preco.clawmarket.com.br'), { env: ENV, fetch: async () => new Response('x', { status: 500 }) })
  assert.equal(r2.status, 503)
})
test('middleware: resposta estranha do banco não vira mercado', async () => {
  limparCache()
  const r = await responderHost(pedido('bengala.clawmarket.com.br'), { env: ENV, fetch: async () => new Response(JSON.stringify({ id: 'outro' }), { status: 200 }) })
  assert.equal(r.status, 404)
  const r2 = await responderHost(pedido('bengala.clawmarket.com.br'), { env: ENV, fetch: async () => new Response(JSON.stringify('../x'), { status: 200 }) })
  assert.equal(r2.status, 404)
})
test('middleware: sem domínio base (hoje) ou host de fora -> segue como hoje, sem banco', async () => {
  limparCache()
  const chamadas = []
  for (const [env, host] of [[{ ...ENV, VITE_DOMINIO_BASE: '' }, 'bengala.clawmarket.com.br'], [ENV, 'claw-marketv2.vercel.app'], [ENV, 'clawmarket.com.br'], [ENV, 'www.clawmarket.com.br'], [ENV, 'localhost:5173']]) {
    const r = await responderHost(pedido(host), { env, fetch: bancoFalso(ATIVOS, chamadas) })
    assert.equal(r.headers.get('x-middleware-next'), '1', host)
    assert.equal(r.headers.get('x-clawmarket-mercado'), null, host)
  }
  assert.equal(chamadas.length, 0)
})
test('middleware: cache curto não mistura mercados', async () => {
  limparCache()
  const chamadas = []
  const f = bancoFalso(ATIVOS, chamadas)
  const a = await responderHost(pedido('bengala.clawmarket.com.br'), { env: ENV, fetch: f })
  const b = await responderHost(pedido('bom-preco.clawmarket.com.br'), { env: ENV, fetch: f })
  const c = await responderHost(pedido('bengala.clawmarket.com.br'), { env: ENV, fetch: f })
  assert.equal(a.headers.get('x-clawmarket-mercado'), 'bengala')
  assert.equal(b.headers.get('x-clawmarket-mercado'), 'bom-preco')
  assert.equal(c.headers.get('x-clawmarket-mercado'), 'bengala')
  assert.equal(chamadas.length, 2)
})

// ---------- /api/dominio ----------
test('api: token de admin', () => {
  const s = 'segredo-bem-comprido-123456789'
  assert.equal(tokenConfere(`Bearer ${s}`, s), true)
  assert.equal(tokenConfere('Bearer errado', s), false)
  assert.equal(tokenConfere('', s), false)
  assert.equal(tokenConfere('Bearer curto', 'curto'), false) // segredo curto nunca vale
  assert.equal(tokenConfere(`Bearer ${s}`, ''), false)
})
test('api: wildcard só passa se um subdomínio aleatório responder pela Vercel', async () => {
  const ok = await conferirWildcard('clawmarket.com.br', async (url) => {
    const host = new URL(url).host
    return new Response(JSON.stringify({ ok: true, host }), { status: 200 })
  })
  assert.equal(ok.ok, true)
  assert.match(ok.teste, /^verifica-[0-9a-f]{8}\.clawmarket\.com\.br$/)
  const semDns = await conferirWildcard('clawmarket.com.br', async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }) })
  assert.equal(semDns.ok, false)
  assert.match(semDns.motivo, /ENOTFOUND/)
  const outroSite = await conferirWildcard('clawmarket.com.br', async () => new Response('<html>parking</html>', { status: 200 }))
  assert.equal(outroSite.ok, false)
})
