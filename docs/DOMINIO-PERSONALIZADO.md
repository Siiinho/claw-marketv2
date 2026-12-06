# Domínio personalizado de cada mercado

Cada mercado cadastrado ganha, na hora do cadastro, um endereço próprio:
`https://<subdominio>.<domínio base>/` (ex.: `https://bengala.clawmarket.com.br/`).
O endereço de hoje, `https://claw-marketv2.vercel.app/#/<slug>`, continua funcionando sempre.

> **Hoje (06/12/2026) o ClawMarket não tem domínio registrado.** Até o domínio base existir e o DNS
> wildcard apontar para a Vercel, nada muda para ninguém: o cadastro funciona igual, o mercado usa
> `#/<slug>` e o domínio personalizado fica guardado como `pending`.

## 1. Desenho

### 1.1 Como o slug/subdomínio nasce do nome

Regra única, no banco (`cm_slug` e `cm_criar_mercado` em
`supabase/2026-12-06-dominio-personalizado.sql`) e igual no app (`gerarSlug` em `src/lib/dominio.js`):

| Passo | Exemplo |
| --- | --- |
| minúsculas e sem acento (á→a, ç→c, ñ→n, å→a, ý→y...) | `Pão de Açúcar` → `pao de acucar` |
| `&` vira ` e ` | `Silva & Filhos` → `silva-e-filhos` |
| todo caractere que não é `a-z` ou `0-9` vira hífen (espaço, ponto, `_`, `º`, emoji...) | `Super.Mercado_Dias` → `super-mercado-dias` |
| hífens repetidos viram um só; hífen sai das pontas | `--Mercado   São José!!` → `mercado-sao-jose` |
| corta em 32 letras e tira o hífen que sobrar no fim | |
| vazio ou só símbolos → `meu-mercado`; uma letra só → `x-mercado` | `!!!` → `meu-mercado` |
| se a pessoa escolheu o endereço no cadastro, vale o que ela escolheu (com as mesmas regras) | |

Formato final (CHECK no banco): 2 a 40 letras `a-z`, `0-9` e `-`, sem hífen nas pontas e sem `--`
(rótulo de DNS válido, fora do formato `xn--` de domínio com acento).

**Reservados** (nunca viram endereço nem subdomínio; quem pedir ganha `-2`): as telas do app
(`encarte`, `login`, `jornal`, `mercado`, `vendas`...) e nomes de infraestrutura/marca (`www`, `api`,
`admin`, `app`, `painel`, `mail`, `smtp`, `ftp`, `ns1`, `cdn`, `static`, `status`, `blog`, `dev`,
`staging`, `preview`, `beta`, `demo`, `teste`, `loja`, `clawmarket`, `vercel`, `supabase`...). Lista
completa em `src/lib/dominio.js` e `cm_endereco_reservado`.

### 1.2 Nome duplicado e corrida

O subdomínio é **igual ao slug** do mercado e os dois são **únicos** no banco (`cm_mercados.id` é a
chave e `cm_mercados.subdominio` tem índice UNIQUE). Nome repetido ganha sufixo numérico
determinístico: `mercado-do-ze`, `mercado-do-ze-2`, `mercado-do-ze-3`... (a base é cortada para o total
caber em 40 letras).

Seguro contra corrida: `cm_criar_mercado` **não** confere antes e insere depois. Ela tenta inserir
`base`, e se a UNIQUE recusar (`unique_violation`, outro cadastro levou o nome no mesmo instante),
desfaz só aquela tentativa e tenta `base-2`, `base-3`... Antes desta mudança, dois cadastros
"Mercado X" ao mesmo tempo faziam o segundo **falhar** (testado em `tests/sql/corrida.sh`).

### 1.3 Onde fica guardado

`cm_mercados` (colunas novas, migração idempotente):

| coluna | o que é |
| --- | --- |
| `id` (já existia) | o slug, endereço `#/<id>` |
| `subdominio` | único; nasce igual ao `id` |
| `dominio_status` | `pending` (ainda não responde no subdomínio) ou `active` |
| `dominio_gerado_em` | quando o subdomínio foi reservado |
| `dominio_ativado_em` | quando passou a responder |

`cm_dominio_config` (uma linha, só o servidor lê/grava): `dominio_base` e `ativo` (ligado/desligado).
O domínio base do app vem da variável de ambiente `VITE_DOMINIO_BASE` (nada fixo no código).
O endereço completo é sempre `subdominio + "." + domínio base`; se o domínio mudar, nada no banco precisa mudar.

**Backfill**: os mercados que já existem ganham `subdominio = id` (`bengala` → `bengala`), status
`pending`. Nenhum endereço muda. Se um `id` antigo cair num nome reservado novo, só o subdomínio
ganha `-2` (o `#/<id>` continua igual). Em 06/12/2026 nenhum dos 13 mercados da produção cai nisso.

### 1.4 Como o site responde pelo subdomínio

1. **Servidor, antes de entregar o app** (`middleware.js` → `server/dominioHost.js`, Routing
   Middleware da Vercel): lê o `Host`.
   - Sem `VITE_DOMINIO_BASE`, ou host de fora (claw-marketv2.vercel.app, prévias, localhost),
     ou o próprio domínio base/`www`/`app`: segue como hoje.
   - `<sub>.<base>`: pergunta ao banco `cm_mercado_do_subdominio(sub)`, que só responde para
     subdomínio **ativo** com o domínio ligado, e devolve só o `id`. Achou: segue. Não achou,
     reservado, dois níveis (`a.b.base`) ou pendente: **404 próprio**, sem nome, logo nem dado de
     mercado nenhum. Banco sem resposta: 503 "tente de novo" (nunca cai em outro mercado).
2. **No navegador** (`src/App.jsx` → `src/components/SiteDoHost.jsx`): o app vê que está num
   subdomínio, confere de novo o mercado e **trava** nele (`travarMercadoSite`). Nesse endereço só
   existem o jornal (`/`) e o WhatsApp (`#/whatsapp`) daquele mercado: `#/<outro-mercado>`,
   `#/m/<outro>/encarte`, `#/login` e as telas do painel voltam para o jornal do próprio mercado.
   Enquanto confere, a tela não mostra logo de ninguém.
3. Cada subdomínio é uma origem separada no navegador: cópias locais, marca guardada e sessão de um
   mercado não aparecem no endereço de outro.
4. **Fallback**: `claw-marketv2.vercel.app/#/<slug>` (e `#/m/<slug>/encarte`) continua igual para
   todos, inclusive para quem tem domínio ativo. QR/tags já impressos seguem valendo.
5. **Painel**: o link do jornal (QR dos cartazes e "Link do jornal") usa
   `https://<sub>.<base>/` quando o domínio do mercado está ativo; senão o endereço atual.

### 1.5 Cadastro sem travar

O domínio nunca bloqueia o cadastro: sem domínio base ligado, o mercado nasce `pending` (o banco
registra um `LOG` "subdominio pendente", sem mostrar erro a ninguém) e usa `#/<slug>`. Quando o
domínio for ligado, `POST /api/dominio?acao=ativar` ativa todos os pendentes de uma vez, e daí em
diante os cadastros novos já nascem `active`.

## 2. Infraestrutura (o que o dono precisa ter)

### 2.1 Compra (uma vez por ano)

- [ ] **Registrar o domínio base.** Sugestão: **`clawmarket.com.br`** (a marca, curto, `.com.br`
  passa confiança para mercado brasileiro). Em 06/12/2026 a consulta pública do Registro.br
  (RDAP) não achou registro para `clawmarket.com.br`, então parecia livre; confira na hora da compra.
- [ ] Onde: **https://registro.br** (o registro oficial do `.br`, mais barato, cerca de R$ 40 por ano;
  confira o valor na tela). Precisa de CPF ou CNPJ do titular, que é difícil trocar depois: use o
  CNPJ da empresa se já existir.
- [ ] Renovação: anual. Pague vários anos ou ligue o aviso de renovação; domínio vencido derruba
  todos os subdomínios de uma vez.
- [ ] **Vercel Pro** (já previsto no custo fixo): o plano Hobby é só para uso não comercial.

### 2.2 DNS (no Registro.br)

Recomendado (mais simples, certificado wildcard automático):

- [ ] Em registro.br > domínio > **Alterar servidores DNS**: `ns1.vercel-dns.com` e
  `ns2.vercel-dns.com`. A Vercel passa a cuidar do DNS e emite sozinha o certificado de `*.clawmarket.com.br`.
  (Se um dia houver e-mail no domínio, os registros MX passam a ser criados na Vercel.)

Alternativa (manter o DNS no Registro.br):

- [ ] `CNAME` com nome `*` apontando para o valor que a Vercel mostrar (ex.: `cname.vercel-dns-0.com.`).
- [ ] Dois `NS` com nome `_acme-challenge` apontando para `ns1.vercel-dns.com.` e `ns2.vercel-dns.com.`
  (sem eles a Vercel não consegue emitir o certificado wildcard).
- [ ] Apex `clawmarket.com.br`: registro `A` com o IP que a Vercel mostrar; `www`: `CNAME` para a Vercel.

### 2.3 Vercel (projeto claw-marketv2)

- [ ] Settings > Domains > adicionar `clawmarket.com.br`, `www.clawmarket.com.br` (redirecionar
  para o apex) e **`*.clawmarket.com.br`**. Esperar "Valid Configuration" nos três.
- [ ] Conferir o certificado: abrir `https://qualquer-coisa.clawmarket.com.br/api/dominio?acao=ping`
  tem que mostrar `{"ok":true,"host":"qualquer-coisa.clawmarket.com.br"}` com cadeado válido.
- [ ] Settings > Environment Variables (Production):
  - `VITE_DOMINIO_BASE` = `clawmarket.com.br` (sem https, sem barra);
  - `CLAWMARKET_ADMIN_TOKEN` = um segredo aleatório de 32+ caracteres (só para ativar/desativar);
  - `SUPABASE_SERVICE_ROLE_KEY` (a mesma que a assinatura já pede).
  Depois **Redeploy** (o `VITE_` entra no build).

### 2.4 Supabase

- [ ] SQL Editor: rodar `supabase/2026-12-06-dominio-personalizado.sql` (pode rodar antes de ter o
  domínio; não liga nada).
- [ ] Se o painel passar a abrir em `https://clawmarket.com.br`, incluir esse endereço em
  Authentication > URL Configuration (link de "esqueci a senha").

### 2.5 Ligar

```bash
curl -X POST "https://clawmarket.com.br/api/dominio?acao=ativar" -H "Authorization: Bearer $CLAWMARKET_ADMIN_TOKEN"
```

A função confere um subdomínio aleatório (DNS + certificado + Vercel). Se ainda não responder,
devolve 409 e **não ativa nada**. Se responder, liga o domínio e ativa os pendentes.
`?acao=status` mostra quantos estão pendentes/ativos; `?acao=desativar` desliga tudo (todos voltam
a usar só `#/<slug>`, nada é apagado). Um mercado sozinho:
`update cm_mercados set dominio_status = 'pending' where id = '<slug>';` (volta a `active` no próximo `ativar`).

## 3. Como testar

- `npm test`: regras do slug, reservados, duplicados, host → mercado, 404 sem vazar outro mercado,
  503 sem banco, fallback `#/slug`, token e verificação do wildcard (sem dependências, `node --test`).
- `PGHOST=... PGUSER=postgres npm run test:sql`: num Postgres **local** (nunca no Supabase de
  produção) roda as migrações em ordem, o backfill, a migração 2 vezes (idempotência), as regras no
  banco, permissões e a **corrida** (cadastros iguais em paralelo).
- `tests/e2e/dominio-host.cjs`: build com `VITE_DOMINIO_BASE=clawmarket.com.br` e Chromium com
  `--host-resolver-rules` apontando `*.clawmarket.com.br` para 127.0.0.1, nuvem falsa com dois
  mercados. Confere: `bengala.<base>/#/bom-preco` continua no Bengala; desconhecido → "Endereço não
  encontrado"; `claw-marketv2/#/bom-preco` igual a hoje.
- Sem domínio base (como hoje): build sem `VITE_DOMINIO_BASE` → o app ignora o host e tudo funciona
  como antes, inclusive abrindo por um endereço `x.clawmarket.com.br`.
- Simular o host no servidor: `curl -H "Host: bengala.clawmarket.com.br" https://<deploy>/` só tem
  efeito no domínio que a Vercel atende; antes da compra, use os testes acima.
