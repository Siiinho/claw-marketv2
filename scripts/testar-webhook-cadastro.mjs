// Envia um cadastro FICTÍCIO para o webhook de cadastro novo, usando a mesma função do servidor
// (api/admin-mercados.js -> enviarWebhook). Não precisa do banco nem da migração.
//   node scripts/testar-webhook-cadastro.mjs            -> envia para WEBHOOK_CADASTRO_URL ou o padrão
//   WEBHOOK_CADASTRO_URL=https://... node scripts/...   -> envia para outra URL
// Se o destino for webhook.site, confere a chegada pela API pública da caixa e mostra o corpo.
import { enviarWebhook, URL_WEBHOOK_PADRAO } from '../api/admin-mercados.js'

const destino = process.env.WEBHOOK_CADASTRO_URL || URL_WEBHOOK_PADRAO
const agora = new Date().toISOString()
const payload = {
  evento: 'mercado.cadastrado',
  teste: true,
  mercado: { id: 'mercado-teste-webhook', nome: 'Mercado Teste Webhook', site: 'https://claw-marketv2.vercel.app/#/mercado-teste-webhook' },
  dono: { nome: 'Dono Teste', email: 'dono.teste@exemplo.com', whatsapp: null },
  plano: { nome: 'Teste grátis', status: 'em_teste', teste_ate: new Date(Date.now() + 7 * 864e5).toISOString() },
  cadastrado_em: agora,
}

console.log('Destino:', destino)
const r = await enviarWebhook(payload, null)
console.log('Resultado do envio:', r)

const token = (destino.match(/^https:\/\/webhook\.site\/([0-9a-f-]{36})/) || [])[1]
if (token && r.ok) {
  await new Promise((ok) => setTimeout(ok, 1500))
  const lista = await fetch(`https://webhook.site/token/${token}/requests?sorting=newest&per_page=10`).then((x) => x.json())
  const achado = (lista.data || []).find((q) => q.method === 'POST' && (q.content || '').includes(agora))
  if (!achado) { console.log('Não achei o envio na caixa do webhook.site.'); process.exit(1) }
  console.log('Chegou no webhook.site em', achado.created_at, '| id', achado.uuid)
  console.log('Cabeçalhos:', { 'content-type': achado.headers['content-type'], 'user-agent': achado.headers['user-agent'], 'x-clawmarket-evento': achado.headers['x-clawmarket-evento'] })
  console.log('Corpo recebido:', JSON.stringify(JSON.parse(achado.content), null, 2))
}
process.exit(r.ok ? 0 : 1)
