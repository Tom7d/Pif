// Ajuda do jogo: botão ❓ (regras e explicações), cartão com as regras da mesa e o tutorial da primeira vez.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'

export type Topico = 'geral' | 'jogos' | 'valor' | 'escuro' | 'dobrar' | 'sair' | 'vez' | 'bater' | 'lixo' | 'blefe' | 'fichas' | 'botoes'

const SECOES: { id: Topico; titulo: string; texto: preact.JSX.Element }[] = [
  {
    id: 'geral', titulo: '🃏 O que é o Pif',
    texto: <>
      <p>Jogo de cartas com <b>2 baralhos</b> (104 cartas, sem coringa). Cada um recebe <b>9 cartas</b>.</p>
      <p><b>Objetivo:</b> ser o primeiro a juntar <b>3 jogos de 3 cartas</b> na mão e <b>bater</b>.</p>
    </>,
  },
  {
    id: 'jogos', titulo: '🧩 O que é um jogo',
    texto: <>
      <p><b>Trinca:</b> 3 cartas do mesmo número com naipes diferentes. Ex.: 7♥ 7♠ 7♣.</p>
      <p><b>Sequência:</b> 3 cartas seguidas do mesmo naipe. Ex.: 4♦ 5♦ 6♦. Vale Q‑K‑A, mas não vale K‑A‑2.</p>
      <p>Nesta mesa, só bate com <b>3 jogos de 3 cartas</b> (jogo de 4 não conta).</p>
    </>,
  },
  {
    id: 'vez', titulo: '🔁 Na sua vez',
    texto: <>
      <p>1. <b>Compre</b> uma carta: do <b>monte</b> (virada para baixo) ou a de cima do <b>lixo</b>.</p>
      <p>2. <b>Jogue fora</b> uma carta: toque nela e toque de novo (ou no botão "Jogar fora").</p>
      <p>A carta que veio do lixo não pode voltar para o lixo na mesma jogada.</p>
      <p>Se o tempo acabar, o app joga por você: compra do monte e joga fora a carta comprada.</p>
    </>,
  },
  {
    id: 'bater', titulo: '🏆 Bater',
    texto: <>
      <p>Depois de comprar, se você tem 3 jogos e sobra 1 carta para jogar fora, toque em <b>BATER</b>. Você ganha a mão.</p>
      <p>Quem bate leva as fichas de todo mundo que jogou a mão.</p>
    </>,
  },
  {
    id: 'lixo', titulo: '🗑️ Bater com o lixo dos outros',
    texto: <>
      <p>Quando alguém joga uma carta fora e ela completa seus 3 jogos, aparece <b>"BATER com o …"</b>. Pode bater mesmo fora da sua vez.</p>
      <p>Se duas pessoas pedirem juntas, ganha quem vem primeiro na vez depois de quem jogou a carta.</p>
    </>,
  },
  {
    id: 'valor', titulo: '🪙 Quem abre e o valor',
    texto: <>
      <p>Na primeira mão, o app sorteia quem <b>abre</b>. Depois passa para o próximo, em sentido horário.</p>
      <p>Quem abre escolhe o <b>valor da mão no escuro</b> (antes de ver as cartas) e joga primeiro.</p>
    </>,
  },
  {
    id: 'escuro', titulo: '🌑 Comprar no escuro',
    texto: <>
      <p>Antes de ver as cartas, <b>uma pessoa</b> (a primeira que pedir) pode comprar no escuro: o valor <b>dobra</b> (10 → 20 fichas).</p>
      <p>Quem compra no escuro <b>joga primeiro</b> nessa mão e <b>não pode sair</b>.</p>
      <p>Não vale para quem abriu nem para o jogador logo depois dele.</p>
    </>,
  },
  {
    id: 'dobrar', titulo: '✌️ Dobrar',
    texto: <>
      <p>Só o jogador <b>logo depois de quem abriu</b> pode dobrar, <b>depois de olhar</b> as cartas.</p>
      <p>Quem dobra não pode sair. Quem ia jogar primeiro continua primeiro.</p>
    </>,
  },
  {
    id: 'sair', titulo: '🚪 Ficar fora da mão',
    texto: <>
      <p>Depois de olhar as cartas, quem não gostou pode <b>ficar fora</b> sem perder nada.</p>
      <p>Quem abriu só pode sair se o valor <b>subiu</b> (alguém dobrou ou comprou no escuro). Aí perde só o valor que ele mesmo pôs, que vai para quem bater.</p>
      <p>Quem comprou no escuro ou dobrou tem que jogar. Depois que o primeiro compra carta, ninguém sai mais.</p>
    </>,
  },
  {
    id: 'blefe', titulo: '🙈 Sem dicas e o blefe',
    texto: <>
      <p><b>Com dicas:</b> o app avisa quando dá para bater, arruma as cartas e pode destacar os jogos prontos.</p>
      <p><b>Sem dicas:</b> ninguém avisa nada e o botão de bater fica sempre lá. Se você tocar em bater <b>sem ter jogo</b>, todo mundo vê "🙊 errou a batida" e, <b>nessa mão</b>, você só pode bater com carta que comprou do <b>monte</b> (não bate mais com carta do lixo).</p>
    </>,
  },
  {
    id: 'fichas', titulo: '🪙 Fichas',
    texto: <>
      <p>O app só <b>conta fichas</b>. Não tem dinheiro, pagamento nem cobrança nenhuma no app.</p>
      <p>No fim da noite, "Encerrar a mesa" mostra o placar de fichas e gera uma foto. Na próxima mesa, dá para continuar o placar lendo essa foto.</p>
    </>,
  },
  {
    id: 'botoes', titulo: '📱 Botões do app',
    texto: <>
      <p><b>☰ Menu:</b> avatar, tamanho da letra, visual da mesa (redonda ou lista), jeito de segurar as cartas, tutorial e (para quem criou a mesa) opções, tirar alguém e encerrar.</p>
      <p><b>😀 Reagir:</b> manda um emoji ou frase para a mesa. <b>📜 Histórico:</b> as mãos da noite e o que aconteceu.</p>
      <p>Fora da sua vez, toque em duas cartas para trocar de lugar.</p>
    </>,
  },
]

/** Folha de ajuda com todas as regras; abre já no assunto pedido. */
export function Ajuda({ topico = 'geral', fechar, abrirTutorial }: { topico?: Topico; fechar: () => void; abrirTutorial?: () => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const alvo = caixa.current?.querySelector(`[data-topico="${topico}"]`) as HTMLElement | null
    if (alvo && topico !== 'geral') { alvo.scrollIntoView({ block: 'start' }); alvo.classList.add('po-ajuda-foco') }
  }, [topico])
  return (
    <div class="po-fundo" data-pif-modal="1" onClick={fechar}>
      <div class="po-folha po-ajuda-folha" ref={caixa} onClick={(e) => e.stopPropagation()}>
        <div class="po-linha po-ajuda-topo"><h3>❓ Como jogar</h3><button type="button" class="po-x" onClick={fechar} aria-label="Fechar">✕</button></div>
        {abrirTutorial && <button type="button" class="po-btn po-fraco" onClick={() => { fechar(); abrirTutorial() }}>📖 Ver o tutorial passo a passo</button>}
        {SECOES.map((s) => <section key={s.id} data-topico={s.id} class="po-ajuda-secao"><h4>{s.titulo}</h4>{s.texto}</section>)}
        <button type="button" class="po-btn po-prim" onClick={fechar}>Entendi</button>
      </div>
    </div>
  )
}

/** Botãozinho ❓ que abre a ajuda num assunto. */
export function BotaoAjuda({ topico, rotulo }: { topico: Topico; rotulo?: string }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button type="button" class="po-interroga" aria-label={rotulo ?? 'Ajuda'} title={rotulo ?? 'Ajuda'} onClick={() => setAberto(true)}>{rotulo ? `❓ ${rotulo}` : '❓'}</button>
      {aberto && <Ajuda topico={topico} fechar={() => setAberto(false)} />}
    </>
  )
}

/** As regras desta mesa, num cartão curto (antes de entrar e enquanto espera começar). */
export function RegrasMesa({ opcoes, temPin }: { opcoes?: { tempoJogada?: number; dicas?: boolean; jogos?: boolean } | null; temPin?: boolean }) {
  if (!opcoes) return null
  const dicas = opcoes.dicas !== false
  return (
    <div class="po-regras">
      <b>Regras desta mesa</b>
      <ul>
        <li>{dicas ? '💡 Com dicas: o app avisa quando dá para bater' : '🙈 Sem dicas, com blefe: bater errado deixa de castigo na mão'}</li>
        {dicas && <li>{opcoes.jogos !== false ? '🃏 Jogos formados destacados na mão' : '🃏 Sem destaque de jogos (só as cartas)'}</li>}
        <li>⏱️ {opcoes.tempoJogada ?? 40} segundos por jogada</li>
        <li>🧩 Bate com 3 jogos de 3 cartas · 2 baralhos · 9 cartas</li>
        <li>🪙 Tudo em fichas</li>
        {temPin && <li>🔒 Mesa com PIN</li>}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------- tutorial

const CHAVE_TUTORIAL = 'pif-tutorial-visto'
export const tutorialVisto = () => { try { return localStorage.getItem(CHAVE_TUTORIAL) === '1' } catch { return true } }
const marcarVisto = () => { try { localStorage.setItem(CHAVE_TUTORIAL, '1') } catch { /* sem armazenamento */ } }

const PASSOS: { alvo: string; titulo: string; texto: string }[] = [
  { alvo: '', titulo: '👋 Bem-vindo ao Pif!', texto: 'Vou te mostrar a mesa em poucos passos. Se já sabe jogar, é só tocar em "Pular".' },
  { alvo: '.po-redonda, .po-jogadores', titulo: 'A mesa e os jogadores', texto: 'Cada um no seu lugar, com as fichas e as cartas na mão. Você fica embaixo. O ponteiro dourado gira até quem está na vez (no ☰ Menu dá para trocar para a lista).' },
  { alvo: '.po-status', titulo: 'O que está acontecendo', texto: 'Este quadro diz de quem é a vez, o valor da mão e o tempo que falta para jogar.' },
  { alvo: '.po-verso', titulo: 'O monte', texto: 'Na sua vez, toque aqui para comprar uma carta virada para baixo.' },
  { alvo: '.po-lixo', titulo: 'O lixo', texto: 'Ou pegue a carta de cima do lixo. Quando alguém joga fora uma carta que completa seus jogos, você pode bater com ela.' },
  { alvo: '.po-cartas', titulo: 'Suas cartas', texto: 'Depois de comprar, toque numa carta e toque de novo para jogar fora. Fora da sua vez, toque em duas cartas para trocar de lugar.' },
  { alvo: '.po-painel', titulo: 'Os botões do jogo', texto: 'Aqui aparecem as escolhas da hora: valor, comprar no escuro, dobrar, jogar ou sair, e o botão de BATER.' },
  { alvo: '.po-topo .po-interroga', titulo: 'Dúvida? Toque no ❓', texto: 'Ele explica todas as regras. Os ❓ pequenos nos botões explicam cada escolha.' },
  { alvo: '.po-rodape', titulo: 'Reagir e histórico', texto: 'Mande emojis para a mesa e veja tudo o que aconteceu. No ☰ Menu dá para mudar a letra e o jeito de segurar as cartas. Bom jogo!' },
]

/** Tutorial por cima da mesa, com destaque em cada parte e botão de pular. */
export function Tutorial({ fim }: { fim: () => void }) {
  const [i, setI] = useState(0)
  const [ret, setRet] = useState<DOMRect | null>(null)
  const passo = PASSOS[i]
  useLayoutEffect(() => {
    const el = passo.alvo ? (document.querySelector(passo.alvo) as HTMLElement | null) : null
    if (!el) { setRet(null); return }
    el.scrollIntoView({ block: 'center' })
    const medir = () => setRet(el.getBoundingClientRect())
    medir()
    const t = setTimeout(medir, 350)
    return () => clearTimeout(t)
  }, [i])
  const terminar = () => { marcarVisto(); fim() }
  const proximo = () => { if (i + 1 >= PASSOS.length) terminar(); else setI(i + 1) }
  const z = Number(document.documentElement.dataset.pifZoom || 1) || 1
  // Com zoom na página, as medidas da tela precisam ser divididas pelo zoom.
  const caixa = ret ? { left: ret.left / z - 6, top: ret.top / z - 6, width: ret.width / z + 12, height: ret.height / z + 12 } : null
  const embaixo = !caixa || caixa.top + caixa.height / 2 < window.innerHeight / z / 2
  return (
    <div class="po-tut" data-pif-modal="1">
      {caixa ? <div class="po-tut-luz" style={{ left: `${caixa.left}px`, top: `${caixa.top}px`, width: `${caixa.width}px`, height: `${caixa.height}px` }} /> : <div class="po-tut-escuro" />}
      <div class={`po-tut-cartao ${embaixo ? 'po-tut-baixo' : 'po-tut-cima'}`}>
        <small>Passo {i + 1} de {PASSOS.length}</small>
        <b>{passo.titulo}</b>
        <p>{passo.texto}</p>
        <div class="po-linha">
          <button type="button" class="po-btn po-fraco" onClick={terminar}>Pular tutorial</button>
          {i > 0 && <button type="button" class="po-btn po-fraco" onClick={() => setI(i - 1)}>← Voltar</button>}
          <button type="button" class="po-btn po-prim" onClick={proximo}>{i + 1 >= PASSOS.length ? 'Começar a jogar' : 'Próximo →'}</button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------- sobre

export const AUTOR = { nome: 'Tom7D', site: 'https://tom7d.github.io/', discord: 'tom7d', baixar: 'https://pif-da-mesa.tom7d.workers.dev/baixar' }

/** Quem fez o jogo, versão e contatos. */
export function Sobre({ logo, fechar }: { logo: string; fechar: () => void }) {
  const [copiado, setCopiado] = useState(false)
  const versao = (window as unknown as { PIF_VERSAO?: string }).PIF_VERSAO
  async function copiarDiscord() {
    try { await navigator.clipboard.writeText(AUTOR.discord); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { /* sem área de transferência */ }
  }
  return (
    <div class="po-fundo" data-pif-modal="1" onClick={fechar}>
      <div class="po-folha po-sobre" onClick={(e) => e.stopPropagation()}>
        <div class="po-linha po-ajuda-topo"><h3>ℹ️ Sobre</h3><button type="button" class="po-x" onClick={fechar} aria-label="Fechar">✕</button></div>
        <img class="po-sobre-logo" src={logo} alt="Pif Royale" />
        <h2 class="po-sobre-nome">Pif Royale</h2>
        <p class="po-sobre-autor">criado por <b>{AUTOR.nome}</b>{versao ? ` · versão ${versao}` : ''}</p>
        <a class="po-btn po-sobre-link" href={AUTOR.site} target="_blank" rel="noopener">🌐 Site · tom7d.github.io (meus projetos)</a>
        <button type="button" class="po-btn po-sobre-link" onClick={copiarDiscord}>💬 Discord · {AUTOR.discord} {copiado ? '✓ copiado' : '(tocar para copiar)'}</button>
        <a class="po-btn po-sobre-link" href={AUTOR.baixar} target="_blank" rel="noopener">📲 Baixar o app / mandar para os amigos</a>
        <p class="po-ajuda">Jogo de Pif com 2 baralhos, para jogar com os amigos na mesma mesa ou pela internet. Tudo em fichas: não tem dinheiro, pagamento nem cobrança.</p>
        <p class="po-ajuda">🔒 Para saber quantas pessoas jogam, o app avisa 1 vez por dia que foi aberto, com um código aleatório. Não vai nome, contato nem nenhum dado pessoal.</p>
      </div>
    </div>
  )
}
