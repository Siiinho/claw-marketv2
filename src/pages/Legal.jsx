import { Link, useParams } from 'react-router-dom'
import { SimboloClawMarket } from '../components/MarcaClawMarket'
import { EMPRESA, ATUALIZADO_EM, quemSomos, contatoEmail, linkWhatsapp, salvarEscolhaCookies, escolhaCookies } from '../lib/empresa'
import { useState } from 'react'

// Políticas do ClawMarket: termos de uso, privacidade (LGPD), cookies, assinatura e reembolso,
// e a página de suporte. Públicas (#/termos, #/privacidade, #/cookies, #/assinatura, #/suporte).
// Texto base revisado para o produto; vale uma leitura de um advogado antes de vender em escala.

const P = ({ children }) => <p className="mt-3 leading-relaxed text-ink">{children}</p>
const H = ({ children }) => <h2 className="mt-8 text-xl font-extrabold text-navy">{children}</h2>
const L = ({ itens }) => <ul className="mt-3 list-disc space-y-1.5 pl-6 text-ink">{itens.map((t) => <li key={t}>{t}</li>)}</ul>

function Termos() {
  return (
    <>
      <P>Estes Termos regem o uso do ClawMarket, sistema na nuvem de jornal de ofertas digital, cartazes e controle de validade para supermercados, oferecido por {quemSomos()}. Ao criar uma conta você declara que leu e aceita estes Termos e a <Link className="font-semibold text-bengala underline" to="/privacidade">Política de Privacidade</Link>.</P>
      <H>1. A conta</H>
      <L itens={[
        'Quem cadastra o mercado é o dono (administrador) da conta e responde pelo que é publicado nela.',
        'Você deve informar dados verdadeiros e manter a sua senha em segredo. Avise o suporte se suspeitar de uso indevido.',
        'A equipe entra com o código do mercado; o dono escolhe a função de cada pessoa e pode tirar o acesso a qualquer hora.',
        'É preciso ter 18 anos ou mais e poderes para representar o mercado.',
      ]} />
      <H>2. O que você pode e não pode fazer</H>
      <L itens={[
        'Usar o ClawMarket para divulgar as ofertas do seu próprio mercado.',
        'Não publicar preço falso, propaganda enganosa ou produto proibido. O preço do jornal deve ser o mesmo do caixa (Código de Defesa do Consumidor).',
        'Não enviar imagens, marcas ou textos sem direito de uso. Você é responsável pelas fotos e logos que enviar.',
        'Não tentar acessar dados de outro mercado, quebrar a segurança ou sobrecarregar o sistema.',
      ]} />
      <H>3. Conteúdo e dados do mercado</H>
      <P>Os produtos, preços, jornais e fotos que você cadastra são seus. Você nos dá permissão para guardar e exibir esse conteúdo só para fazer o serviço funcionar (por exemplo, mostrar o jornal aos seus clientes). Cada mercado vê apenas os próprios dados.</P>
      <H>4. Assinatura</H>
      <P>O uso é pago por assinatura mensal ou anual, conforme o plano escolhido. As regras de cobrança, cancelamento e reembolso estão na <Link className="font-semibold text-bengala underline" to="/assinatura">Política de Assinatura e Reembolso</Link>.</P>
      <H>5. Disponibilidade e responsabilidade</H>
      <P>Trabalhamos para o ClawMarket ficar no ar o tempo todo, mas podem acontecer paradas para manutenção ou falhas de internet e de fornecedores. O ClawMarket não muda preços no caixa nem substitui o sistema fiscal do mercado. Não respondemos por perdas causadas por preço digitado errado, por uso fora destes Termos ou por fatos fora do nosso controle. Nossa responsabilidade fica limitada ao valor pago nos últimos 12 meses.</P>
      <H>6. Suspensão e encerramento</H>
      <P>Podemos suspender a conta que descumprir estes Termos ou ficar sem pagamento, depois de avisar. Você pode cancelar quando quiser. Depois do cancelamento, os dados ficam disponíveis para baixar por 90 dias e então são apagados.</P>
      <H>7. Mudanças</H>
      <P>Se estes Termos mudarem de forma importante, avisaremos no app e pediremos um novo aceite.</P>
      <H>8. Foro</H>
      <P>Vale a lei brasileira. Fica eleito o foro da comarca de {EMPRESA.cidade}, salvo quando a lei garantir outro ao consumidor.</P>
    </>
  )
}

function Privacidade() {
  return (
    <>
      <P>Esta Política explica, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), quais dados o ClawMarket trata, por quê e quais são os seus direitos. O controlador dos dados é {quemSomos()}.</P>
      <H>Quais dados coletamos</H>
      <L itens={[
        'Cadastro do mercado: nome do mercado, endereço do jornal, nome de usuário, senha (guardada cifrada), e-mail de contato.',
        'Dados das lojas que você publica no jornal: endereço, telefone, WhatsApp, horário e formas de pagamento.',
        'Conteúdo do mercado: produtos, preços, validades, jornais, cartazes e fotos.',
        'Registro de uso dentro da conta (quem publicou ou mudou o quê), para segurança e suporte.',
        'Pedido do guia grátis (página /guia-jornal/): nome, e-mail, nome do mercado, WhatsApp (se você informar), a origem do pedido e o registro do seu aceite.',
        'Jornal do cliente final: não pedimos nome, e-mail ou telefone. A "nota" de compras fica só no celular do cliente. Contamos aberturas do jornal de forma agregada, sem identificar ninguém.',
      ]} />
      <H>Para que usamos</H>
      <L itens={[
        'Criar e manter a sua conta e fazer o serviço funcionar (execução de contrato).',
        'Cobrar a assinatura e emitir nota fiscal (obrigação legal e contrato).',
        'Dar suporte, avisar sobre mudanças e manter a segurança (legítimo interesse).',
        'Mostrar ao mercado quantas pessoas abriram o jornal, de forma agregada.',
        'Enviar o guia que você pediu e e-mails sobre o ClawMarket e o teste grátis (consentimento). Você cancela pelo link no fim de cada e-mail ou pelo e-mail de contato, e aí apagamos o seu cadastro do guia.',
      ]} />
      <P>Não vendemos dados. Não usamos os seus dados para anúncios de terceiros.</P>
      <H>Com quem compartilhamos</H>
      <L itens={[
        'Supabase: banco de dados e login, servidores na nuvem.',
        'Vercel: hospedagem do site.',
        'Brevo: envio dos e-mails do guia grátis (nome, e-mail, mercado e WhatsApp de quem pediu o guia).',
        'Gateway de pagamento: só os dados da cobrança, quando a assinatura começar.',
        'Autoridades, quando a lei exigir.',
      ]} />
      <P>Alguns desses fornecedores guardam dados fora do Brasil, com as garantias previstas na LGPD.</P>
      <H>Por quanto tempo</H>
      <P>Enquanto a conta existir. Depois do cancelamento, 90 dias para você baixar os dados; então apagamos. Dados de cobrança ficam pelo prazo exigido pela lei fiscal.</P>
      <H>Seus direitos</H>
      <P>Você pode pedir confirmação, acesso, correção, cópia, apagamento dos dados, ou retirar um consentimento, pelo {contatoEmail()}. Respondemos em até 15 dias. Você também pode reclamar na ANPD (Autoridade Nacional de Proteção de Dados).</P>
      <H>Segurança</H>
      <P>Conexão cifrada (HTTPS), senha guardada cifrada, cada mercado isolado no banco (um não lê os dados do outro) e registro das ações na conta.</P>
      <H>Cookies</H>
      <P>Detalhes na <Link className="font-semibold text-bengala underline" to="/cookies">Política de Cookies</Link>.</P>
    </>
  )
}

function Cookies() {
  const [escolha, setEscolha] = useState(() => escolhaCookies())
  const mudar = (sim) => { salvarEscolhaCookies(sim); setEscolha(escolhaCookies()) }
  return (
    <>
      <P>O ClawMarket não usa cookies de publicidade nem de redes sociais. Usamos o armazenamento do navegador (cookies e "localStorage") para:</P>
      <L itens={[
        'Essenciais (sempre ligados): manter você logado, guardar a loja escolhida, deixar o app funcionar sem internet e guardar a nota de compras do cliente no próprio celular.',
        'Estatística (opcional): marcar o aparelho para contar visitantes únicos do jornal, sem identificar a pessoa. Se você recusar, contamos só as aberturas.',
      ]} />
      <div className="mt-5 rounded-xl border border-navy/15 bg-cream p-4">
        <p className="font-bold text-ink">Sua escolha neste aparelho: {escolha ? (escolha.estatisticas ? 'essenciais e estatística' : 'só essenciais') : 'ainda não escolhida'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => mudar(true)} className="min-h-11 rounded-lg bg-navy px-4 font-bold text-white">Aceitar estatística</button>
          <button type="button" onClick={() => mudar(false)} className="min-h-11 rounded-lg border-2 border-navy/30 bg-white px-4 font-bold text-navy">Só essenciais</button>
        </div>
      </div>
      <P>Você também pode apagar tudo pelas configurações do navegador; aí o app pede o login de novo.</P>
    </>
  )
}

function Assinatura() {
  return (
    <>
      <P>Regras da assinatura do ClawMarket, de acordo com o Código de Defesa do Consumidor.</P>
      <H>Planos e cobrança</H>
      <L itens={[
        'Planos mensal e anual, com o preço mostrado na página de planos no momento da compra.',
        'Mensal: cobrança automática todo mês no cartão. Anual: pagamento à vista ou parcelado, conforme a página de compra.',
        'O valor pode mudar para novas assinaturas. Para quem já assina, avisamos com 30 dias de antecedência.',
        'Pagamento atrasado: avisamos por 5 dias; depois o painel fica bloqueado até regularizar. O jornal dos seus clientes continua no ar por mais 7 dias.',
      ]} />
      <H>Garantia de 7 dias</H>
      <P>Você pode desistir em até 7 dias da primeira compra e recebe 100% do valor de volta, sem precisar explicar o motivo (art. 49 do CDC). Vale também para bônus pagos à parte, como o Kit Implantação VIP, se ele ainda não tiver sido feito.</P>
      <H>Cancelamento</H>
      <L itens={[
        'Cancele quando quiser, pelo app ou pelo suporte, sem multa.',
        'O acesso continua até o fim do período já pago.',
        'Plano anual cancelado depois dos 7 dias: não há devolução proporcional, e o acesso segue até o fim dos 12 meses.',
        'Cobrança indevida ou em duplicidade é devolvida integralmente.',
      ]} />
      <H>Como pedir reembolso</H>
      <P>Pelo {contatoEmail()}{EMPRESA.whatsapp ? ' ou pelo WhatsApp do suporte' : ''}. O estorno sai pelo mesmo meio do pagamento em até 10 dias úteis; no cartão, a data na fatura depende do banco.</P>
    </>
  )
}

function Suporte() {
  const whats = linkWhatsapp()
  return (
    <>
      <P>Precisa de ajuda? Fale com a gente. Atendimento de segunda a sexta, das 9h às 18h.</P>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {whats
          ? <a href={whats} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-center rounded-xl bg-[#15803d] px-4 font-bold text-white">WhatsApp do suporte</a>
          : <p className="rounded-xl border border-dashed border-navy/30 p-4 text-ink-soft">WhatsApp do suporte: a preencher</p>}
        {EMPRESA.email
          ? <a href={`mailto:${EMPRESA.email}`} className="flex min-h-14 items-center justify-center rounded-xl border-2 border-navy/30 px-4 font-bold text-navy">{EMPRESA.email}</a>
          : <p className="rounded-xl border border-dashed border-navy/30 p-4 text-ink-soft">E-mail do suporte: a preencher</p>}
      </div>
      <H>Antes de chamar</H>
      <L itens={[
        'No app, abra "Guia passo a passo": ele leva você até a tela certa e mostra onde tocar.',
        'Publicou e não apareceu? Feche o jornal no celular e abra de novo.',
        'Esqueceu a senha? Chame o suporte com o nome do mercado e o seu usuário.',
      ]} />
    </>
  )
}

const PAGINAS = {
  termos: { titulo: 'Termos de Uso', C: Termos },
  privacidade: { titulo: 'Política de Privacidade', C: Privacidade },
  cookies: { titulo: 'Política de Cookies', C: Cookies },
  assinatura: { titulo: 'Assinatura e Reembolso', C: Assinatura },
  suporte: { titulo: 'Suporte', C: Suporte },
}
export const LINKS_LEGAIS = [['termos', 'Termos'], ['privacidade', 'Privacidade'], ['cookies', 'Cookies'], ['assinatura', 'Assinatura e reembolso'], ['suporte', 'Suporte']]

export function RodapeLegal({ claro = false }) {
  return (
    <nav aria-label="Políticas" className={`flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs ${claro ? 'text-white/75' : 'text-ink-soft'}`}>
      {LINKS_LEGAIS.map(([k, t]) => <Link key={k} to={`/${k}`} className="underline-offset-2 hover:underline">{t}</Link>)}
      {EMPRESA.razaoSocial && <span>{EMPRESA.razaoSocial}{EMPRESA.documento ? ` · ${EMPRESA.documento}` : ''}</span>}
    </nav>
  )
}

export default function Legal({ pagina: fixa }) {
  const { pagina: daUrl } = useParams()
  const p = PAGINAS[fixa || daUrl] || PAGINAS.termos
  return (
    <div className="app-ui min-h-screen bg-cream">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-black"><SimboloClawMarket tamanho={30} /> ClawMarket</Link>
        </div>
        <div className="h-[3px] bg-bengala" />
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">
        <h1 className="display-bengala text-[34px] leading-none text-navy">{p.titulo}</h1>
        {p.C !== Suporte && <p className="mt-2 text-sm text-ink-soft">Atualizada em {ATUALIZADO_EM}</p>}
        <p.C />
        <div className="mt-10 border-t border-navy/10 pt-4"><RodapeLegal /></div>
      </main>
    </div>
  )
}
