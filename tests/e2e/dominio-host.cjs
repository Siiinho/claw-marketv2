// E2E do domínio personalizado (Playwright; não roda no npm test). Uso:
//   VITE_DOMINIO_BASE=clawmarket.com.br npx vite build --outDir /tmp/dist-dominio
//   node tests/e2e/dominio-host.cjs /tmp/dist-dominio
// Abre <sub>.clawmarket.com.br apontando para 127.0.0.1 (--host-resolver-rules) com a nuvem falsa.
const { chromium } = require('playwright')
const http = require('http'), fs = require('fs'), path = require('path')
const raiz = process.argv[2]
const srv = http.createServer((req, res) => {
  let f = path.join(raiz, decodeURIComponent(req.url.split('?')[0]))
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(raiz, 'index.html')
  const ext = path.extname(f)
  res.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[ext] || 'application/octet-stream' })
  fs.createReadStream(f).pipe(res)
}).listen(4321)

const mock = () => {
  const encarte = (m, produto) => ({ versao: 1, publicadoEm: new Date().toISOString(), titulo: 'Ofertas', mercado: m, periodoDe: '2026-12-01', periodoAte: '2030-12-31', layout: 'ancorado', marca: { nome: m.toUpperCase() + ' MERCADO' },
    itens: [{ id: 'p1', nome: produto, setor: 'mercearia', precoNormal: 10, precoJornal: 7.99, encarteMercadoDia: false }] })
  const BANCO = { 'publicado': encarte('bengala', 'PRODUTO-DO-BENGALA'), 'bom-preco~publicado': encarte('bom-preco', 'PRODUTO-DO-BOM-PRECO') }
  const ATIVOS = { bengala: 'bengala', 'bom-preco': 'bom-preco' }
  window.__rpcs = []
  const q = (tabela) => { const f = {}; const o = { select: () => o, eq: (k, v) => { f[k] = v; return o }, order: () => o, limit: () => o, in: () => o, gte: () => o,
    maybeSingle: async () => ({ data: tabela === 'cm_itens' && BANCO[f.id] ? { dados: BANCO[f.id], atualizado_em: 'x' } : null, error: null }),
    then: (r) => r({ data: [], error: null }) }; return o }
  window.__clawmarketSupabase = {
    rpc: async (nome, args) => { window.__rpcs.push([nome, args]); if (nome === 'cm_mercado_do_subdominio') return { data: ATIVOS[args.p_subdominio] ?? null, error: null }; return { data: null, error: null } },
    from: q,
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c },
    removeChannel: () => {},
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}) },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  }
}

;(async () => {
  const b = await chromium.launch({ args: ['--host-resolver-rules=MAP *.clawmarket.com.br 127.0.0.1, MAP clawmarket.com.br 127.0.0.1, MAP claw-marketv2.test 127.0.0.1'] })
  const casos = [
    ['bengala.clawmarket.com.br/', 'PRODUTO-DO-BENGALA', 'PRODUTO-DO-BOM-PRECO'],
    ['bengala.clawmarket.com.br/#/bom-preco', 'PRODUTO-DO-BENGALA', 'PRODUTO-DO-BOM-PRECO'],
    ['bengala.clawmarket.com.br/#/m/bom-preco/encarte', 'PRODUTO-DO-BENGALA', 'PRODUTO-DO-BOM-PRECO'],
    ['bengala.clawmarket.com.br/#/login', 'PRODUTO-DO-BENGALA', 'Entrar'],
    ['bom-preco.clawmarket.com.br/#/bengala', 'PRODUTO-DO-BOM-PRECO', 'PRODUTO-DO-BENGALA'],
    ['nao-existe.clawmarket.com.br/', 'Endereço não encontrado', 'PRODUTO-DO'],
    ['nao-existe.clawmarket.com.br/#/bengala', 'Endereço não encontrado', 'PRODUTO-DO'],
    ['api.clawmarket.com.br/', 'Endereço não encontrado', 'PRODUTO-DO'],
    ['claw-marketv2.test/#/bengala', 'PRODUTO-DO-BENGALA', 'PRODUTO-DO-BOM-PRECO'],
    ['claw-marketv2.test/#/bom-preco', 'PRODUTO-DO-BOM-PRECO', 'PRODUTO-DO-BENGALA'],
    ['clawmarket.com.br/#/bom-preco', 'PRODUTO-DO-BOM-PRECO', 'PRODUTO-DO-BENGALA'],
  ]
  let falhas = 0
  for (const [url, deve, naoDeve] of casos) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
    await ctx.addInitScript(mock)
    const p = await ctx.newPage()
    await p.goto(`http://${url.replace('/', ':4321/')}`)
    let txt = ''
    for (let i = 0; i < 40; i++) { await p.waitForTimeout(250); txt = await p.evaluate(() => document.body.innerText); if (txt.includes(deve)) break }
    const hash = await p.evaluate(() => location.hash)
    const ok = txt.includes(deve) && !txt.includes(naoDeve)
    if (!ok) falhas++
    console.log(ok ? 'OK ' : 'FALHOU', url, '-> hash', hash, '| tem', JSON.stringify(deve), txt.includes(deve), '| não tem', JSON.stringify(naoDeve), !txt.includes(naoDeve))
    if (url.startsWith('nao-existe') && url.endsWith('/')) await p.screenshot({ path: '/tmp/e2e/nao-encontrado.png' })
    if (url === 'bengala.clawmarket.com.br/') await p.screenshot({ path: '/tmp/e2e/bengala-subdominio.png' })
    await ctx.close()
  }
  await b.close(); srv.close()
  console.log(falhas ? `${falhas} FALHAS` : 'TODOS OK')
  process.exit(falhas ? 1 : 0)
})()
