// Mesa pela internet do Pif Royale: tela que abre por cima do app (ou sozinha no navegador).
import { render } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { bateCom, descarteParaBater, jogosFormados, nomeCarta, organizar, SIMBOLO, nomeValor, vermelha, type Carta } from '../../compartilhado/cartas.ts'
import type { Acao, Evento, Visao } from '../../compartilhado/mesa.ts'
import { AVATARES } from '../../compartilhado/mesa.ts'
import { conectar, criarMesa, esquecer, infoMesa, mesasSalvas, normalizarCodigo, SERVIDOR, type Conexao, type Estado, type Ouvintes } from './conexao.ts'
import { dinheiro, gerarImagem, jsQR, lerFoto, qrcode, salvarImagem, type Resumo } from './foto.ts'
import { treinoLocal, type OpcoesTreino } from './treino.ts'
import { iniciarVoltar } from './voltar.ts'
import { avisarQueAbriu, avisarTreino } from './contador.ts'
import { Ajuda, AUTOR, BotaoAjuda, RegrasMesa, Sobre, Tutorial, tutorialVisto, type Topico } from './ajuda.tsx'
import { banner, epoca, fraseDaEpoca, logoDoDia, mesaAberta } from './marca.ts'
const logo = logoDoDia()
import { aplicar as aplicarTela, escolhaAtual, escolher, iniciarTela, mudar, ouvir, zoomAtual } from './tela.ts'

iniciarTela()
iniciarVoltar()
setTimeout(avisarQueAbriu, 2500)

/** Botões A- / A+ / Automático para o tamanho da letra e da tela. */
export function TamanhoLetra() {
  const [, set] = useState(0)
  useEffect(() => ouvir(() => set((x) => x + 1)), [])
  const auto = escolhaAtual() === 'auto'
  return (
    <div class="po-campo">Tamanho da letra e da tela
      <div class="po-opcoes po-letra">
        <button type="button" aria-label="Diminuir letra" onClick={() => mudar(-1)}>A−</button>
        <span>{Math.round(zoomAtual() * 100)}%</span>
        <button type="button" aria-label="Aumentar letra" onClick={() => mudar(1)}>A+</button>
        <button type="button" class={auto ? 'po-on' : ''} onClick={() => escolher('auto')}>Automático</button>
      </div>
    </div>
  )
}
import estilo from './estilo.css'

const REACOES = ['😂', '😡', '👏', '😱', '🔥', '🙏', '😎', '💸', 'Dobro!', 'Tá blefando', 'Agora vai', 'Bate logo!', 'Que sorte!', 'Boa!']
const PERFIL = 'pif-online-perfil'

type Perfil = { nome: string; avatar: string }
const lerPerfil = (): Perfil => { try { return { nome: '', avatar: '🙂', ...JSON.parse(localStorage.getItem(PERFIL) ?? '{}') } } catch { return { nome: '', avatar: '🙂' } } }
const gravarPerfil = (p: Perfil) => { try { localStorage.setItem(PERFIL, JSON.stringify(p)) } catch { /* nada */ } }

function vibrar(ms: number | number[]) { try { navigator.vibrate?.(ms) } catch { /* sem vibração */ } }
let audio: AudioContext | null = null
function bip(freq = 880, dur = 0.18) {
  try {
    audio ??= new AudioContext()
    const o = audio.createOscillator(); const g = audio.createGain()
    o.frequency.value = freq; g.gain.setValueAtTime(0.15, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur)
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur)
  } catch { /* sem som */ }
}

// ====================================================================== cartas

/** Carta com os cantos (número e naipe) e o naipe grande no meio. Figuras (J, Q, K) e o Ás ganham um desenho próprio. */
function CartaV({ c, sel, nova, presa, pequena, onClick, entra, atraso, grupo, estilo }: { c: Carta; sel?: boolean; nova?: boolean; presa?: boolean; pequena?: boolean; onClick?: () => void; entra?: 'dar' | 'cair'; atraso?: number; grupo?: number; estilo?: Record<string, string> }) {
  const v = nomeValor(c.valor)
  const n = SIMBOLO[c.naipe]
  const figura = c.valor >= 11
  return (
    <button type="button" data-carta={c.id} class={`po-carta ${vermelha(c) ? 'po-verm' : ''} ${sel ? 'po-sel' : ''} ${nova ? 'po-nova' : ''} ${pequena ? 'po-peq' : ''} ${entra ? `po-${entra}` : ''} ${grupo !== undefined ? `po-grupo po-g${grupo}` : ''}`}
      style={{ ...(estilo ?? {}), ...(atraso ? { animationDelay: `${atraso}ms` } : {}) }} onClick={onClick} aria-label={nomeCarta(c)} disabled={!onClick}>
      <span class="po-canto"><b>{v}</b><i>{n}</i></span>
      <span class={`po-meio ${figura ? 'po-figura' : c.valor === 1 ? 'po-as' : ''}`}>{figura ? <><b>{v}</b><i>{n}</i></> : n}</span>
      <span class="po-canto po-baixo"><b>{v}</b><i>{n}</i></span>
      {presa && <span class="po-presa">do lixo</span>}
      {grupo !== undefined && <span class="po-grupo-marca" aria-label={`jogo ${grupo + 1}`}>{grupo + 1}</span>}
    </button>
  )
}

function Verso({ qtd, onClick, ativo }: { qtd: number; onClick?: () => void; ativo?: boolean }) {
  return (
    <button type="button" class={`po-verso ${ativo ? 'po-ativo' : ''}`} onClick={onClick} disabled={!onClick} aria-label={`Monte, ${qtd} cartas`}>
      <span class="po-verso-in"><i>♠</i><b>{qtd}</b><small>MONTE</small></span>
    </button>
  )
}

// ====================================================================== início

/** Escolha de dicas: o mesmo para a mesa pela internet e para o treino. */
function EscolhaDicas({ dicas, mudar, jogos, mudarJogos }: { dicas: boolean; mudar: (d: boolean) => void; jogos: boolean; mudarJogos: (j: boolean) => void }) {
  return (<>
    <div class="po-campo"><span class="po-linha">Tipo de jogo <BotaoAjuda topico="blefe" /></span>
      <div class="po-modos">
        <button type="button" class={dicas ? 'po-on' : ''} onClick={() => mudar(true)}><b>💡 Com dicas</b><small>Avisa quando dá para bater e arruma as cartas por jogos.</small></button>
        <button type="button" class={!dicas ? 'po-on' : ''} onClick={() => mudar(false)}><b>🙈 Sem dicas (com blefe)</b><small>Jogo limpo: ninguém avisa nada. O botão de bater fica sempre lá; quem bater errado fica de castigo na mão e só bate com carta do monte.</small></button>
      </div>
    </div>
    {dicas && (
      <label class="po-check po-check-grande"><input type="checkbox" checked={jogos} onChange={(e) => mudarJogos((e.target as HTMLInputElement).checked)} />
        <span><b>🃏 Destacar jogos formados</b><small>Marca na sua mão as trincas e sequências já prontas. Desligue para jogar só com as cartas.</small></span></label>
    )}
  </>)
}

function Inicio({ aoEntrar, aoTreinar, codigoInicial, fechar }: { aoEntrar: (codigo: string, entrada: { nome: string; avatar: string; pin?: string; espectador?: boolean }) => void; aoTreinar: (o: OpcoesTreino) => void; codigoInicial: string; fechar?: () => void }) {
  const [perfil, setPerfil] = useState(lerPerfil)
  const [aba, setAba] = useState<'entrar' | 'criar' | 'treino'>(codigoInicial ? 'entrar' : 'criar')
  const [dicas, setDicas] = useState(true)
  const [jogos, setJogos] = useState(true)
  const [professor, setProfessor] = useState(true)
  const [robos, setRobos] = useState(3)
  const [info, setInfo] = useState<Awaited<ReturnType<typeof infoMesa>> | null>(null)
  const [sobre, setSobre] = useState(false)
  const [codigo, setCodigo] = useState(codigoInicial.replace('PIF-', ''))
  const [pin, setPin] = useState('')
  const [precisaPin, setPrecisaPin] = useState(false)
  const [assistir, setAssistir] = useState(false)
  const [nomeMesa, setNomeMesa] = useState('Pif dos amigos')
  const [pinNovo, setPinNovo] = useState('')
  const [tempo, setTempo] = useState(40)
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const salvas = mesasSalvas()

  useEffect(() => {
    const c = normalizarCodigo(codigo)
    if (!c) { setPrecisaPin(false); setInfo(null); return }
    let vivo = true
    infoMesa(c).then((i) => { if (vivo) { setInfo(i.existe ? i : null); setPrecisaPin(Boolean(i.temPin)); if (!i.existe) setMsg('Não achei essa mesa. Confira o código.'); else if (i.encerrada) setMsg('Essa mesa já foi encerrada.'); else setMsg('') } }).catch(() => {})
    return () => { vivo = false }
  }, [codigo])

  const validar = () => {
    if (perfil.nome.trim().length < 2) { setMsg('Digite seu nome (pelo menos 2 letras).'); return false }
    gravarPerfil(perfil)
    return true
  }
  async function criar(e: Event) {
    e.preventDefault()
    if (!validar()) return
    if (pinNovo && !/^\d{4}$/.test(pinNovo)) { setMsg('O PIN precisa ter 4 números (ou deixe vazio).'); return }
    setOcupado(true); setMsg('')
    try {
      const { codigo: c } = await criarMesa({ nome: nomeMesa, pin: pinNovo || undefined, opcoes: { tempoJogada: tempo, dicas, jogos } })
      aoEntrar(c, { nome: perfil.nome, avatar: perfil.avatar, pin: pinNovo || undefined })
    } catch (err) { setMsg((err as Error).message) } finally { setOcupado(false) }
  }
  function entrar(e: Event) {
    e.preventDefault()
    const c = normalizarCodigo(codigo)
    if (!c) { setMsg('Digite os 4 números do código da mesa (ex.: 4821).'); return }
    if (!validar()) return
    aoEntrar(c, { nome: perfil.nome, avatar: perfil.avatar, pin: pin || undefined, espectador: assistir })
  }

  return (
    <div class="po-inicio">
      <header class="po-topo">
        <div class="po-marca-topo"><img src={logo} alt="" /><div><b>Pif Royale</b><small>🌐 Pela internet: cada um na sua rede</small></div></div>
        <div class="po-linha">
          <BotaoAjuda topico="geral" rotulo="Regras" />
          {fechar && <button type="button" class="po-x" onClick={fechar} aria-label="Fechar">✕</button>}
        </div>
      </header>
      {epoca() ? <div class="po-hero po-hero-epoca"><img src={logo} alt="Pif Royale" /><b>{fraseDaEpoca()}</b></div> : <img class="po-hero" src={banner} alt="Pif Royale, o jogo de cartas" />}
      <details class="po-card po-ajuste"><summary>🔠 Tamanho da letra e da tela</summary><TamanhoLetra /></details>
      {!SERVIDOR && aba !== 'treino' && <p class="po-aviso">Este app ainda não tem o endereço do servidor. O treino contra robôs funciona mesmo assim.</p>}
      {salvas.length > 0 && (
        <section class="po-card">
          <h3>Voltar para a mesa</h3>
          {salvas.slice(0, 3).map((s) => (
            <div class="po-linha" key={s.codigo}>
              <button type="button" class="po-btn po-prim" onClick={() => aoEntrar(s.codigo, { nome: s.nome, avatar: perfil.avatar })}>{s.codigo} como {s.nome}</button>
              <button type="button" class="po-btn po-fraco" onClick={() => { esquecer(s.codigo); setMsg(`Mesa ${s.codigo} esquecida neste celular.`) }} aria-label="Esquecer">🗑️</button>
            </div>
          ))}
        </section>
      )}
      <section class="po-card">
        <label class="po-campo">Seu nome<input value={perfil.nome} maxLength={24} onInput={(e) => setPerfil({ ...perfil, nome: (e.target as HTMLInputElement).value })} placeholder="Ex.: Tom" /></label>
        <div class="po-avatares">{AVATARES.map((a) => <button type="button" key={a} class={a === perfil.avatar ? 'po-on' : ''} onClick={() => setPerfil({ ...perfil, avatar: a })}>{a}</button>)}</div>
      </section>
      <div class="po-abas">
        <button type="button" class={aba === 'criar' ? 'po-on' : ''} onClick={() => setAba('criar')}>Criar mesa</button>
        <button type="button" class={aba === 'entrar' ? 'po-on' : ''} onClick={() => setAba('entrar')}>Entrar com código</button>
        <button type="button" class={aba === 'treino' ? 'po-on' : ''} onClick={() => setAba('treino')}>🤖 Treinar</button>
      </div>
      {aba === 'treino' ? (
        <form class="po-card" onSubmit={(e) => { e.preventDefault(); if (validar()) aoTreinar({ robos, dicas, jogos, professor, tempoJogada: tempo, nome: perfil.nome, avatar: perfil.avatar }) }}>
          <p class="po-info">Jogue contra robôs com as mesmas regras da mesa pela internet. Não precisa de internet e não vale nada: é só para treinar.</p>
          <div class="po-campo">Quantos robôs
            <div class="po-opcoes">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} class={n === robos ? 'po-on' : ''} onClick={() => setRobos(n)}>{n}</button>)}</div>
          </div>
          <EscolhaDicas dicas={dicas} mudar={setDicas} jogos={jogos} mudarJogos={setJogos} />
          <label class="po-check po-check-grande"><input type="checkbox" checked={professor} onChange={(e) => setProfessor((e.target as HTMLInputElement).checked)} />
            <span><b>🎓 Robô professor</b><small>Explica as jogadas dos robôs e dá dicas sobre as suas.</small></span></label>
          <div class="po-campo">Tempo para cada jogada
            <div class="po-opcoes">{[20, 40, 60, 90].map((t) => <button type="button" key={t} class={t === tempo ? 'po-on' : ''} onClick={() => setTempo(t)}>{t}s</button>)}</div>
          </div>
          <button class="po-btn po-prim po-grande">Começar treino</button>
        </form>
      ) : aba === 'criar' ? (
        <form class="po-card" onSubmit={criar}>
          <label class="po-campo">Nome da mesa<input value={nomeMesa} maxLength={40} onInput={(e) => setNomeMesa((e.target as HTMLInputElement).value)} /></label>
          <label class="po-campo">PIN (opcional, 4 números)<input value={pinNovo} inputMode="numeric" maxLength={4} onInput={(e) => setPinNovo((e.target as HTMLInputElement).value.replace(/\D/g, ''))} placeholder="Só entra quem souber" /></label>
          <div class="po-campo">Tempo para cada jogada
            <div class="po-opcoes">{[20, 40, 60, 90].map((t) => <button type="button" key={t} class={t === tempo ? 'po-on' : ''} onClick={() => setTempo(t)}>{t}s</button>)}</div>
          </div>
          <EscolhaDicas dicas={dicas} mudar={setDicas} jogos={jogos} mudarJogos={setJogos} />
          <button class="po-btn po-prim po-grande" disabled={ocupado || !SERVIDOR}>{ocupado ? 'Criando…' : 'Criar mesa'}</button>
          <p class="po-ajuda">Depois é só mandar o código (ex.: PIF-4821) ou o link para os amigos. Quem não tem o app joga pelo navegador.</p>
          {SERVIDOR && <p class="po-ajuda">Link para baixar o app: <b>{SERVIDOR.replace(/^https?:\/\//, '')}/baixar</b></p>}
        </form>
      ) : (
        <form class="po-card" onSubmit={entrar}>
          <label class="po-campo">Código da mesa
            <div class="po-codigo"><span>PIF-</span><input value={codigo} inputMode="numeric" maxLength={4} onInput={(e) => setCodigo((e.target as HTMLInputElement).value.replace(/\D/g, ''))} placeholder="4821" /></div>
          </label>
          {info && <p class="po-info">Mesa <b>{info.nome}</b>{info.jogadores?.length ? ` · ${info.jogadores.map((j) => `${j.avatar} ${j.nome}`).join(', ')}` : ''}{info.emJogo ? ' · mão em andamento (você entra na próxima)' : ''}</p>}
          {info && <RegrasMesa opcoes={info.opcoes} temPin={info.temPin} />}
          {precisaPin && <label class="po-campo">PIN da mesa<input value={pin} inputMode="numeric" maxLength={4} onInput={(e) => setPin((e.target as HTMLInputElement).value.replace(/\D/g, ''))} /></label>}
          <label class="po-check"><input type="checkbox" checked={assistir} onChange={(e) => setAssistir((e.target as HTMLInputElement).checked)} /> Só assistir (espectador, não joga)</label>
          <button class="po-btn po-prim po-grande" disabled={!SERVIDOR}>Entrar</button>
        </form>
      )}
      {msg && <p class="po-erro">{msg}</p>}
      <p class="po-ajuda">Tudo é em fichas 🪙: o app só conta as fichas de cada um.</p>
      <button type="button" class="po-credito" onClick={() => setSobre(true)}>♠ Pif Royale · criado por {AUTOR.nome} · ℹ️ Sobre</button>
      {sobre && <Sobre logo={logo} fechar={() => setSobre(false)} />}
    </div>
  )
}

// ====================================================================== mesa

function useRelogio(ms = 250) {
  const [, set] = useState(0)
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t) }, [ms])
}

function Prazo({ prazo, total, agora }: { prazo: number | null | undefined; total: number; agora: () => number }) {
  useRelogio()
  if (!prazo) return null
  const falta = Math.max(0, prazo - agora())
  const p = Math.max(0, Math.min(1, falta / (total * 1000)))
  return <div class={`po-prazo ${falta < 6000 ? 'po-pouco' : ''}`}><i style={{ width: `${p * 100}%` }} /><span>{Math.ceil(falta / 1000)}s</span></div>
}

/** Jeito de segurar as cartas (fica salvo no celular). */
type Jeito = 'grade' | 'leque' | 'linha'
const JEITOS: { id: Jeito; nome: string; desc: string }[] = [
  { id: 'grade', nome: '🔲 Grade', desc: 'Cartas grandes, em duas fileiras' },
  { id: 'leque', nome: '🪭 Leque', desc: 'Abertas em leque, como na mão' },
  { id: 'linha', nome: '➖ Linha', desc: 'Uma fileira, uma por cima da outra' },
]
function lerJeito(): Jeito { try { const j = localStorage.getItem('pif-mao-jeito'); return j === 'leque' || j === 'linha' ? j : 'grade' } catch { return 'grade' } }
function estiloNoJeito(jeito: Jeito, i: number, n: number): Record<string, string> | undefined {
  if (jeito !== 'leque') return undefined
  const meio = (n - 1) / 2
  const d = i - meio
  return { rotate: `${(d * (n > 9 ? 3.4 : 3.8)).toFixed(1)}deg`, translate: `0 ${(Math.abs(d) ** 1.8 * 1.6).toFixed(1)}px` }
}

/** Movimento suave das cartas da mão quando mudam de lugar (arrumar, comprar, descartar). */
function useMovimentoSuave(container: { current: HTMLElement | null }, chave: string) {
  const antes = useRef(new Map<string, DOMRect>())
  useLayoutEffect(() => {
    const el = container.current
    if (!el) return
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const novas = new Map<string, DOMRect>()
    el.querySelectorAll<HTMLElement>('[data-carta]').forEach((c) => {
      const id = c.dataset.carta!
      const r = c.getBoundingClientRect()
      novas.set(id, r)
      const velho = antes.current.get(id)
      if (!velho || reduzir) return
      const dx = velho.left - r.left
      const dy = velho.top - r.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
      c.style.transition = 'none'
      c.style.transform = `translate(${dx}px, ${dy}px)`
      requestAnimationFrame(() => {
        c.style.transition = 'transform 280ms cubic-bezier(.2,.8,.2,1)'
        c.style.transform = ''
      })
    })
    antes.current = novas
  }, [chave])
}

/** Visual da mesa (fica salvo no celular): lista de jogadores ou mesa redonda com cada um no seu lugar. */
type Visual = 'mesa' | 'lista'
function lerVisual(): Visual { try { return localStorage.getItem('pif-visual') === 'lista' ? 'lista' : 'mesa' } catch { return 'mesa' } }

/** Mesa redonda: você sempre embaixo, os outros em volta (sentido horário), o ponteiro gira até quem está na vez. */
function MesaRedonda({ v, h, euId, reacoes, centro, marcasDe }: {
  v: Visao; h: Visao['mao']; euId: string; reacoes: { id: number; de: string; r: string }[]
  centro: preact.JSX.Element | null; marcasDe: (j: Visao['jogadores'][number]) => string[]
}) {
  const lista = v.jogadores
  const i0 = Math.max(0, lista.findIndex((j) => j.id === euId))
  const lugares = [...lista.slice(i0), ...lista.slice(0, i0)]
  const n = lugares.length
  const angulo = (i: number) => 90 + (i * 360) / n
  // de quem é a vez (ou quem está decidindo / abrindo)
  const alvo = h && h.fase !== 'fim' ? (h.daVez ?? (h.fase === 'dobrar' ? h.proximoId : h.abreId)) : null
  const iAlvo = alvo ? lugares.findIndex((j) => j.id === alvo) : -1
  // o ponteiro gira sempre para a frente (sentido horário), sem voltar a volta inteira
  const giro = useRef(0)
  if (iAlvo >= 0) {
    const desejado = angulo(iAlvo) - 90
    let atual = giro.current
    const resto = ((desejado - atual) % 360 + 360) % 360
    atual += resto
    giro.current = atual
  }
  return (
    <div class="po-redonda">
      <div class="po-feltro">
        {iAlvo >= 0 && <div class="po-ponteiro" style={{ transform: `translate(-50%, -50%) rotate(${giro.current}deg)` }}><i /></div>}
        <div class="po-redonda-centro">
          {centro ?? <div class="po-redonda-logo"><img src={logo} alt="" /><small>{h?.fase === 'fim' ? 'mão encerrada' : 'Pif Royale'}</small></div>}
          {h && h.fase !== 'fim' && h.valorInicial !== null && <span class="po-redonda-pote">🪙 {dinheiro(h.valor)}</span>}
        </div>
      </div>
      {lugares.map((j, i) => {
        const a = (angulo(i) * Math.PI) / 180
        const x = 50 + 44 * Math.cos(a)
        const y = 50 + 40 * Math.sin(a)
        const reac = reacoes.filter((r) => r.de === j.id).slice(-1)[0]
        const marcas = marcasDe(j)
        const qtd = j.cartas ?? 0
        const souEu = j.id === euId
        return (
          <div key={j.id} class={`po-lugar ${i === iAlvo ? 'po-davez' : ''} ${j.conectado ? '' : 'po-off'} ${souEu ? 'po-eu' : ''} ${y < 50 ? 'po-lugar-cima' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
            {reac && <span class="po-balao" key={reac.id}>{reac.r}</span>}
            {!souEu && qtd > 0 && (
              <span class="po-leque-mini" aria-label={`${qtd} cartas`}>
                {Array.from({ length: Math.min(qtd, 10) }, (_, k) => <i key={k} style={{ rotate: `${(k - (Math.min(qtd, 10) - 1) / 2) * 7}deg` }} />)}
              </span>
            )}
            <span class="po-av">{j.avatar}</span>
            <span class="po-nome">{souEu ? 'Você' : j.nome}{j.id === v.anfitriaoId ? ' 👑' : ''}</span>
            <span class={`po-saldo ${j.saldo > 0 ? 'po-pos' : j.saldo < 0 ? 'po-neg' : ''}`}>{dinheiro(j.saldo)}</span>
            {marcas.slice(0, 2).map((m) => <span class="po-marca" key={m}>{m}</span>)}
          </div>
        )
      })}
    </div>
  )
}

function Mesa({ v, conn, estado, sair, reacoes, treino }: { v: Visao; conn: Conexao; estado: Estado; sair: () => void; reacoes: { id: number; de: string; r: string }[]; treino?: boolean }) {
  const eu = v.eu!
  const h = v.mao
  const dicas = v.opcoes.dicas !== false
  const castigado = Boolean(h?.castigados?.includes(eu.id))
  const destacar = dicas && v.opcoes.jogos !== false
  const [jeito, setJeitoEstado] = useState<Jeito>(lerJeito)
  const setJeito = (j: Jeito) => { setJeitoEstado(j); try { localStorage.setItem('pif-mao-jeito', j) } catch { /* nada */ } }
  const [ajuda, setAjuda] = useState<Topico | null>(null)
  const [visual, setVisualEstado] = useState<Visual>(lerVisual)
  const setVisual = (x: Visual) => { setVisualEstado(x); try { localStorage.setItem('pif-visual', x) } catch { /* nada */ } }
  const [tutorial, setTutorial] = useState(false)
  const nome = (id: string | null | undefined) => v.jogadores.find((j) => j.id === id)?.nome ?? '?'
  const [ordem, setOrdem] = useState<string[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [modoOrg, setModoOrg] = useState<'jogos' | 'naipe' | 'numero' | null>(null)
  const [menu, setMenu] = useState(false)
  const [painelReacao, setPainelReacao] = useState(false)
  const [valorTexto, setValorTexto] = useState(() => String((v.ultimoValor ?? 100) / 100).replace('.', ','))
  const [verLog, setVerLog] = useState(false)
  const minhas = (v.minhasCartas ?? []) as Carta[]
  const agir = (a: Acao) => { conn.acao(a); setSel(null) }

  // Mantém a ordem que a pessoa arrumou; carta nova entra no fim.
  useEffect(() => {
    const ids = minhas.map((c) => c.id)
    setOrdem((o) => {
      const fica = o.filter((id) => ids.includes(id))
      const novas = ids.filter((id) => !fica.includes(id))
      // Com dicas, a mão já chega arrumada por jogos. Sem dicas, fica na ordem em que veio.
      if (!fica.length && novas.length) return dicas ? organizar(minhas, 'jogos').map((c) => c.id) : ids
      return [...fica, ...novas]
    })
  }, [minhas.map((c) => c.id).join()])
  useEffect(() => { if (modoOrg) { setOrdem(organizar(minhas, modoOrg).map((c) => c.id)); setModoOrg(null) } }, [modoOrg])
  const mao = ordem.map((id) => minhas.find((c) => c.id === id)).filter(Boolean) as Carta[]
  const caixaMao = useRef<HTMLDivElement>(null)
  useMovimentoSuave(caixaMao, mao.map((c) => c.id).join() + jeito)
  // Jogos já prontos na mão (só com dicas e se a mesa deixou destacar).
  const grupoDe = new Map<string, number>()
  if (destacar && mao.length >= 3) jogosFormados(mao).forEach((g, i) => g.forEach((c) => grupoDe.set(c.id, i)))
  const qtdJogos = destacar ? new Set(grupoDe.values()).size : 0
  // Tutorial na primeira vez que a pessoa vê a mesa com cartas (dá para pular).
  useEffect(() => { if (h?.fase === 'jogo' && mao.length && !tutorialVisto()) setTutorial(true) }, [h?.fase, mao.length > 0])
  // Animação de dar as cartas: só na primeira vez que a mão aparece.
  const maoDada = useRef<number | null>(null)
  const darAgora = Boolean(h && mao.length && maoDada.current !== h.numero)
  useEffect(() => { if (darAgora && h) maoDada.current = h.numero }, [darAgora, h?.numero])

  const minhaVez = h?.fase === 'jogo' && h.daVez === eu.id
  const rv = h?.reivindicacao
  // Com dicas: o botão de bater só aparece (piscando) quando dá. Sem dicas: está sempre lá, e errar dá castigo.
  const podeTentarLixo = Boolean(h?.fase === 'jogo' && rv && rv.de !== eu.id && h.ordem.includes(eu.id) && !castigado)
  const possoBaterLixo = podeTentarLixo && (dicas ? Boolean(bateCom(minhas, rv!.carta as Carta)) : true)
  const naVezDescartar = Boolean(minhaVez && h!.etapa === 'descartar')
  const possoBater = naVezDescartar && (dicas ? Boolean(descarteParaBater(minhas, v.proibida ?? undefined)) : !(castigado && v.proibida))
  useEffect(() => { if (minhaVez) { vibrar([60, 40, 60]); bip() } }, [minhaVez, h?.numero])
  useEffect(() => { if (dicas && possoBaterLixo) { vibrar(200); bip(1200, 0.25) } }, [possoBaterLixo, rv?.carta?.id])

  function tocarCarta(c: Carta) {
    if (minhaVez && h!.etapa === 'descartar') {
      if (sel === c.id) { agir({ tipo: 'descartar', cartaId: c.id }); return }
      setSel(c.id); return
    }
    // fora da vez: tocar duas cartas troca de lugar (para arrumar)
    if (sel && sel !== c.id) {
      setOrdem((o) => { const n = [...o]; const a = n.indexOf(sel); const b = n.indexOf(c.id); [n[a], n[b]] = [n[b], n[a]]; return n })
      setSel(null)
    } else setSel(sel === c.id ? null : c.id)
  }

  const valorEmCentavos = () => Math.round(Number(valorTexto.replace(/\./g, '').replace(',', '.')) * 100)

  // ---------- painel de ação, por fase ----------
  let painel: preact.JSX.Element | null = null
  let titulo = ''
  if (!h || h.fase === 'fim') {
    const podeComecar = eu.anfitriao || v.proximoAbreId === eu.id
    const sentados = v.jogadores.filter((j) => j.sentado).length
    titulo = h ? `Mão ${h.numero} terminou` : 'Esperando começar'
    painel = (
      <div class="po-painel">
        {h?.fase === 'fim' && <Resultado v={v} nome={nome} />}
        {podeComecar ? (
          <button type="button" class="po-btn po-prim po-grande" disabled={sentados < 2} onClick={() => agir({ tipo: 'nova-mao' })}>{h ? 'Próxima mão' : 'Começar a primeira mão'}</button>
        ) : <p class="po-info">{v.proximoAbreId ? `${nome(v.proximoAbreId)} ou o anfitrião começam a próxima mão.` : 'O anfitrião começa a primeira mão (quem abre é sorteado).'}</p>}
        {sentados < 2 && <p class="po-info">Precisa de pelo menos 2 jogadores. Mande o convite!</p>}
        {!h && <img class="po-cartaz" src={mesaAberta} alt="Mesa aberta" />}
        {!h && <RegrasMesa opcoes={v.opcoes} temPin={v.temPin} />}
        {!h && <button type="button" class="po-btn po-fraco" onClick={() => setAjuda('geral')}>❓ Como jogar (regras)</button>}
      </div>
    )
  } else if (h.fase === 'valor') {
    titulo = `${nome(h.abreId)} abre: escolhendo o valor no escuro`
    painel = h.abreId === eu.id ? (
      <div class="po-painel">
        <p class="po-info"><b>Você abre.</b> Escolha o valor de cada um no escuro (as cartas ainda nem foram dadas). Você joga primeiro. <BotaoAjuda topico="valor" /></p>
        <div class="po-opcoes po-valores">{[100, 200, 500, 1000, 2000].map((c) => <button type="button" key={c} onClick={() => setValorTexto(String(c / 100))}>{dinheiro(c)}</button>)}</div>
        <div class="po-linha"><span class="po-rs">🪙</span><input class="po-valor" inputMode="decimal" value={valorTexto} onInput={(e) => setValorTexto((e.target as HTMLInputElement).value)} />
          <button type="button" class="po-btn po-prim" onClick={() => agir({ tipo: 'valor', centavos: valorEmCentavos() })}>Pôr o jogo</button></div>
      </div>
    ) : <div class="po-painel"><p class="po-info">⏳ {nome(h.abreId)} está escolhendo o valor, sem ver as cartas.</p></div>
  } else if (h.fase === 'escuro') {
    titulo = `Jogo valendo ${dinheiro(h.valor)} · comprar no escuro?`
    const posso = h.podeEscuro.includes(eu.id)
    painel = (
      <div class="po-painel">
        {posso ? (<>
          <p class="po-info">Quer <b>comprar no escuro</b>, sem ver as cartas? O jogo vai para <b>{dinheiro(h.valor * 2)}</b>, você pega as cartas e joga primeiro, e não pode sair. Só 1 pessoa compra: vale quem tocar primeiro. <BotaoAjuda topico="escuro" /></p>
          <div class="po-linha"><button type="button" class="po-btn po-escuro po-grande" onClick={() => agir({ tipo: 'escuro' })}>🌑 Comprar no escuro</button><button type="button" class="po-btn" onClick={() => agir({ tipo: 'nao-escuro' })}>Não compro</button></div>
        </>) : <p class="po-info">{eu.id === h.proximoId ? 'Você é o próximo depois de quem abriu: você pode dobrar depois de olhar as cartas.' : eu.id === h.abreId ? 'Esperando os outros decidirem se compram no escuro.' : 'Esperando quem pode comprar no escuro decidir.'}</p>}
      </div>
    )
  } else if (h.fase === 'dobrar') {
    titulo = `${nome(h.proximoId)} olha as cartas e decide se dobra`
    painel = h.proximoId === eu.id ? (
      <div class="po-painel">
        <p class="po-info">Você é o próximo depois de quem abriu. Olhe suas cartas: quer <b>dobrar</b> para {dinheiro(h.valor * 2)}? Quem dobra não pode sair (e quem ia jogar primeiro continua primeiro). <BotaoAjuda topico="dobrar" /></p>
        <div class="po-linha"><button type="button" class="po-btn po-dobro" onClick={() => agir({ tipo: 'dobrar' })}>✌️ Dobrar</button><button type="button" class="po-btn po-prim" onClick={() => agir({ tipo: 'jogar' })}>Jogar ({dinheiro(h.valor)})</button><button type="button" class="po-btn" onClick={() => agir({ tipo: 'fora' })}>Ficar fora</button></div>
      </div>
    ) : <div class="po-painel"><p class="po-info">⏳ {nome(h.proximoId)} está decidindo se dobra.{h.participantes.includes(eu.id) ? ' Já dá para ver suas cartas.' : ''}</p></div>
  } else if (h.fase === 'decidir') {
    titulo = `Valendo ${dinheiro(h.valor)} · quem joga?`
    const falta = h.faltamDecidir.includes(eu.id)
    const subiu = h.valor > (h.valorInicial ?? 0)
    painel = (
      <div class="po-painel">
        {falta ? (<>
          <p class="po-info">{eu.id === h.abreId ? <>O valor subiu para <b>{dinheiro(h.valor)}</b>. Se você sair, perde só os <b>{dinheiro(h.valorInicial ?? 0)}</b> que você pôs (vão para quem bater).</> : <>Valendo <b>{dinheiro(h.valor)}</b>. Quer jogar esta mão ou ficar fora (sem perder nada)?</>} <BotaoAjuda topico="sair" /></p>
          <div class="po-linha"><button type="button" class="po-btn po-prim po-grande" onClick={() => agir({ tipo: 'jogar' })}>Jogar</button><button type="button" class="po-btn" onClick={() => agir({ tipo: 'fora' })}>{eu.id === h.abreId && subiu ? `Sair (perde ${dinheiro(h.valorInicial ?? 0)})` : 'Ficar fora'}</button></div>
        </>) : <p class="po-info">⏳ Esperando: {h.faltamDecidir.map(nome).join(', ')}</p>}
      </div>
    )
  } else if (h.fase === 'jogo') {
    const daVez = h.daVez!
    titulo = minhaVez ? 'Sua vez!' : `Vez de ${nome(daVez)}`
    const jogando = h.ordem.includes(eu.id)
    painel = (
      <div class="po-painel">
        {possoBaterLixo && <button type="button" class={`po-btn po-grande ${dicas ? 'po-bater' : 'po-bater-limpo'}`} onClick={() => agir({ tipo: 'bater-lixo', cartaId: rv!.carta.id })}>{rv!.pediu ? '⏳ Pedido feito…' : `${dicas ? '' : '🙊 '}BATER com o ${nomeCarta(rv!.carta as Carta)}${dicas ? '!' : '?'}`}</button>}
        {castigado && <p class="po-castigo">🚫 Você tocou em bater sem ter jogo. Nesta mão só pode bater com carta que comprar do monte. <BotaoAjuda topico="blefe" /></p>}
        {minhaVez && (h.etapa === 'comprar' || h.etapa === 'reivindicar') && <p class="po-info"><b>Compre:</b> toque no monte ou na carta do lixo. <BotaoAjuda topico="vez" /></p>}
        {minhaVez && h.etapa === 'descartar' && (<>
          {possoBater && <button type="button" class={`po-btn po-grande ${dicas ? 'po-bater' : 'po-bater-limpo'}`} onClick={() => agir({ tipo: 'bater' })}>{dicas ? '🏆 BATER!' : '🏆 Bater'}</button>}
          <p class="po-info">Toque numa carta e toque de novo para jogar fora{v.proibida ? ' (a que veio do lixo não pode voltar agora)' : ''}.</p>
          {sel && <button type="button" class="po-btn po-prim" onClick={() => agir({ tipo: 'descartar', cartaId: sel })}>Jogar fora {nomeCarta(minhas.find((c) => c.id === sel)!)}</button>}
        </>)}
        {!jogando && <p class="po-info">Você está fora desta mão: só assistindo.</p>}
      </div>
    )
  }

  const monteAtivo = Boolean(minhaVez && h && (h.etapa === 'comprar' || h.etapa === 'reivindicar'))
  const totalPrazo = !h ? 30 : h.fase === 'escuro' ? v.opcoes.tempoEscuro : h.fase === 'jogo' ? (h.etapa === 'reivindicar' ? v.opcoes.tempoBater : v.opcoes.tempoJogada) : v.opcoes.tempoDecisao

  async function convidar() {
    const link = `${SERVIDOR}/?mesa=${v.codigo}`
    const texto = `🃏 Bora jogar Pif pela internet! Mesa ${v.codigo}.\n\nTem o app Pif Royale? Toque em "Jogar pela internet" e digite o código ${v.codigo.replace('PIF-', '')}.\nNão tem? Abra o link no navegador:\n${link}\n\nQuer o app (Android)? ${SERVIDOR}/baixar${v.temPin ? '\n\n(Peça o PIN para quem criou a mesa.)' : ''}`
    try { if (navigator.share) { await navigator.share({ text: texto }); return } } catch { /* cancelou */ }
    try { await navigator.clipboard.writeText(texto) } catch { /* sem área de transferência */ }
    location.href = `https://wa.me/?text=${encodeURIComponent(texto)}`
  }

  const marcasDe = (j: Visao['jogadores'][number]) => [
    h && h.fase !== 'fim' && h.abreId === j.id && 'abre',
    h?.compradorId === j.id && '🌑 escuro',
    h?.dobrouId === j.id && '✌️ dobrou',
    h && h.decisoes[j.id] === 'fora' && 'fora',
    h?.castigados?.includes(j.id) && '🙊 errou',
    !j.sentado && 'assistindo',
    !j.conectado && 'sem sinal',
  ].filter(Boolean) as string[]
  const centroMesa = h && (h.fase === 'jogo' || h.fase === 'dobrar' || h.fase === 'decidir') ? (
        <div class="po-centro">
          <Verso qtd={h.monteQtd} ativo={monteAtivo} onClick={monteAtivo ? () => agir({ tipo: 'comprar', de: 'monte' }) : undefined} />
          <div class="po-lixo">
            {h.lixoTopo ? <CartaV key={(h.lixoTopo as Carta).id} entra="cair" c={h.lixoTopo as Carta} onClick={monteAtivo ? () => agir({ tipo: 'comprar', de: 'lixo' }) : undefined} /> : <span class="po-vazio">lixo</span>}
            <small>{h.reivindicacao ? `${nome(h.reivindicacao.de)} jogou fora` : 'lixo'}</small>
          </div>
        </div>
  ) : null

  return (
    <div class="po-mesa">
      <header class="po-topo">
        <div><b>{treino ? '🤖 Treino' : `Mesa ${v.codigo}`}</b><small><i class={`po-ponto po-${estado}`} />{treino ? `${dicas ? '💡 com dicas' : '🙈 sem dicas'} · não vale nada` : estado === 'conectado' ? `${v.nome} · ${dicas ? '💡 com dicas' : '🙈 sem dicas'}` : estado === 'caiu' ? 'Sem internet… tentando voltar' : 'Conectando…'}</small></div>
        <div class="po-linha">
          <button type="button" class="po-interroga" aria-label="Regras e ajuda" onClick={() => setAjuda('geral')}>❓</button>
          {!treino && <button type="button" class="po-btn po-fraco" onClick={convidar}>Convidar</button>}
          <button type="button" class="po-btn po-fraco" onClick={() => setMenu(true)} aria-label="Menu">☰</button>
          <button type="button" class="po-x" onClick={sair} aria-label="Fechar">✕</button>
        </div>
      </header>

      {visual === 'mesa' ? <MesaRedonda v={v} h={h} euId={eu.id} reacoes={reacoes} centro={centroMesa} marcasDe={marcasDe} /> : (
      <div class="po-jogadores">
        {v.jogadores.map((j) => {
          const marcas = marcasDe(j)
          const reac = reacoes.filter((r) => r.de === j.id).slice(-1)[0]
          return (
            <div key={j.id} class={`po-jog ${h?.daVez === j.id ? 'po-davez' : ''} ${j.conectado ? '' : 'po-off'} ${j.id === eu.id ? 'po-eu' : ''}`}>
              {reac && <span class="po-balao" key={reac.id}>{reac.r}</span>}
              <span class="po-av">{j.avatar}</span>
              <span class="po-nome">{j.nome}{j.id === v.anfitriaoId ? ' 👑' : ''}</span>
              <span class={`po-saldo ${j.saldo > 0 ? 'po-pos' : j.saldo < 0 ? 'po-neg' : ''}`}>{dinheiro(j.saldo)}</span>
              {j.cartas !== null && <span class="po-qtd">🂠 {j.cartas}</span>}
              {marcas.map((m) => <span class="po-marca" key={String(m)}>{m}</span>)}
            </div>
          )
        })}
      </div>
      )}

      <div class="po-status">
        <b>{titulo}</b>
        {h && h.fase !== 'fim' && h.valorInicial !== null && <span class="po-pote">Valendo {dinheiro(h.valor)}{h.valor !== h.valorInicial ? ` (abriu com ${dinheiro(h.valorInicial)})` : ''}</span>}
        <Prazo prazo={h?.prazo} total={totalPrazo} agora={conn.agora} />
      </div>

      {visual === 'lista' && centroMesa}

      {painel}

      {mao.length > 0 && (
        <section class="po-mao">
          {qtdJogos > 0 && <p class="po-jogos-prontos">🃏 {qtdJogos} {qtdJogos === 1 ? 'jogo pronto' : 'jogos prontos'} na mão{qtdJogos === 3 ? ' — compre e veja se dá para bater!' : ''}</p>}
          <div class={`po-cartas po-jeito-${jeito}`} ref={caixaMao} style={{ '--n': String(mao.length) } as Record<string, string>}>{mao.map((c, i) => <CartaV key={c.id} c={c} sel={sel === c.id} nova={v.comprada === c.id} presa={v.proibida === c.id} entra={darAgora ? 'dar' : undefined} atraso={darAgora ? i * 70 : undefined} grupo={grupoDe.get(c.id)} estilo={estiloNoJeito(jeito, i, mao.length)} onClick={() => tocarCarta(c)} />)}</div>
          {dicas
            ? <div class="po-org">Arrumar: <button type="button" onClick={() => setModoOrg('jogos')}>Por jogos</button><button type="button" onClick={() => setModoOrg('naipe')}>Naipe</button><button type="button" onClick={() => setModoOrg('numero')}>Número</button><small>Fora da sua vez, toque em duas cartas para trocar de lugar.</small></div>
            : <div class="po-org"><small>Sem dicas: arrume você mesmo. Fora da sua vez, toque em duas cartas para trocar de lugar.</small></div>}
        </section>
      )}

      <div class="po-rodape">
        <button type="button" class="po-btn po-fraco" onClick={() => setPainelReacao(!painelReacao)}>😀 Reagir</button>
        <button type="button" class="po-btn po-fraco" onClick={() => setVerLog(!verLog)}>📜 Histórico</button>
      </div>
      {painelReacao && <div class="po-reacoes" data-pif-fechar="1">{REACOES.map((r) => <button type="button" key={r} onClick={() => { conn.reagir(r); setPainelReacao(false) }}>{r}</button>)}</div>}
      {verLog && <Historico v={v} fechar={() => setVerLog(false)} />}
      {menu && <Menu v={v} conn={conn} fechar={() => setMenu(false)} treino={treino} jeito={jeito} setJeito={setJeito} abrirTutorial={() => { setMenu(false); setTutorial(true) }} visual={visual} setVisual={setVisual} />}
      {ajuda && <Ajuda topico={ajuda} fechar={() => setAjuda(null)} abrirTutorial={() => setTutorial(true)} />}
      {tutorial && <Tutorial fim={() => setTutorial(false)} />}
    </div>
  )
}

function Resultado({ v, nome }: { v: Visao; nome: (id: string | null | undefined) => string }) {
  const h = v.mao!
  return (
    <div class={`po-result ${h.vencedorId === v.eu?.id ? 'po-ganhei' : ''}`}>
      <b>{h.vencedorId ? `🏆 ${h.motivoFim}` : h.motivoFim}</b>
      {h.jogosVencedor && <div class="po-jogos">{(h.jogosVencedor as Carta[][]).map((g, i) => <div key={i}>{g.map((c) => <CartaV key={c.id} c={c} pequena />)}</div>)}</div>}
      {Object.keys(h.pagamentos).length > 0 && <ul>{Object.entries(h.pagamentos).map(([id, c]) => <li key={id}>{nome(id)}: <b class={c > 0 ? 'po-pos' : 'po-neg'}>{c > 0 ? '+' : ''}{dinheiro(c)}</b></li>)}</ul>}
    </div>
  )
}

function Historico({ v, fechar }: { v: Visao; fechar: () => void }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [])
  return (
    <section class="po-card po-log" ref={ref}>
      <button type="button" class="po-btn po-fraco" data-pif-voltar="1" onClick={fechar}>← Fechar histórico</button>
      <h3>Mãos da noite</h3>
      {v.rodadas.length ? <ul>{[...v.rodadas].reverse().map((r) => <li key={r.numero}>Mão {r.numero}: <b>{r.vencedor}</b> levou {dinheiro(r.ganho)} (valendo {dinheiro(r.valor)}, {r.jogadores} jogando{r.comprador ? `, 🌑 ${r.comprador}` : ''}{r.dobrou ? `, ✌️ ${r.dobrou}` : ''})</li>)}</ul> : <p class="po-info">Nenhuma mão ainda.</p>}
      {v.ajustes.length > 0 && <><h3>Saldos de antes</h3><ul>{v.ajustes.map((a, i) => <li key={i}>{a.nome}: {dinheiro(a.centavos)} ({a.motivo})</li>)}</ul></>}
      <h3>O que aconteceu</h3>
      <ul>{[...v.log].reverse().map((l, i) => <li key={i}><small>{new Date(l.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small> {l.texto}</li>)}</ul>
    </section>
  )
}

function Menu({ v, conn, fechar, treino, jeito, setJeito, abrirTutorial, visual, setVisual }: { v: Visao; conn: Conexao; fechar: () => void; treino?: boolean; jeito: Jeito; setJeito: (j: Jeito) => void; abrirTutorial: () => void; visual: Visual; setVisual: (x: Visual) => void }) {
  const eu = v.eu!
  const h = v.mao
  const emMao = Boolean(h && h.fase !== 'fim')
  const [msg, setMsg] = useState('')
  const [confirmar, setConfirmar] = useState<null | { texto: string; fazer: () => void }>(null)
  const [sobre, setSobre] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const agir = (a: Acao) => { conn.acao(a); fechar() }

  async function escolherFoto(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (!f) return
    setMsg('Lendo a foto…')
    try {
      const dados = await lerFoto(f)
      const saldos = dados.j.map(([nome, centavos]) => ({ nome, centavos }))
      if (!saldos.length) { setMsg('Essa foto não tem saldos (a mesa não teve mãos).'); return }
      setConfirmar({ texto: `Colocar estes saldos da mesa ${dados.c} (${new Date(dados.d).toLocaleDateString('pt-BR')})?\n${saldos.map((s) => `${s.nome}: ${dinheiro(s.centavos)}`).join('\n')}\n\nQuem ainda não entrou recebe ao entrar com o mesmo nome.`, fazer: () => agir({ tipo: 'saldos-anteriores', saldos }) })
      setMsg('')
    } catch (err) { setMsg((err as Error).message) }
  }

  return (
    <div class="po-fundo" onClick={fechar}>
      <div class="po-folha" onClick={(e) => e.stopPropagation()}>
        <h3>Menu</h3>
        {confirmar ? (
          <div><pre class="po-pre">{confirmar.texto}</pre><div class="po-linha"><button type="button" class="po-btn po-prim" onClick={() => { confirmar.fazer(); setConfirmar(null) }}>Confirmar</button><button type="button" class="po-btn" onClick={() => setConfirmar(null)}>Voltar</button></div></div>
        ) : (<>
          <div class="po-avatares">{AVATARES.map((a) => <button type="button" key={a} class={a === eu.avatar ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'avatar', avatar: a })}>{a}</button>)}</div>
          <TamanhoLetra />
          <div class="po-campo">Visual da mesa
            <div class="po-modos po-modos-2">
              <button type="button" class={visual === 'mesa' ? 'po-on' : ''} onClick={() => setVisual('mesa')}><b>🟢 Mesa redonda</b><small>Todo mundo no seu lugar, girando a vez</small></button>
              <button type="button" class={visual === 'lista' ? 'po-on' : ''} onClick={() => setVisual('lista')}><b>📋 Lista</b><small>Jogadores em cartões, mais simples</small></button>
            </div>
          </div>
          <div class="po-campo">Jeito de segurar as cartas
            <div class="po-modos po-modos-3">{JEITOS.map((j) => <button type="button" key={j.id} class={jeito === j.id ? 'po-on' : ''} onClick={() => setJeito(j.id)}><b>{j.nome}</b><small>{j.desc}</small></button>)}</div>
          </div>
          <button type="button" class="po-btn po-fraco" onClick={abrirTutorial}>📖 Ver o tutorial de novo</button>
          <button type="button" class="po-btn po-fraco" onClick={() => setSobre(true)}>ℹ️ Sobre o Pif Royale (criado por {AUTOR.nome})</button>
          {sobre && <Sobre logo={logo} fechar={() => setSobre(false)} />}
          {!emMao || !h!.participantes.includes(eu.id) ? (
            <button type="button" class="po-btn" onClick={() => agir({ tipo: eu.sentado ? 'levantar' : 'sentar' })}>{eu.sentado ? '👀 Só assistir (sair das próximas mãos)' : '🪑 Sentar para jogar'}</button>
          ) : null}
          {eu.anfitriao && (<>
            <h4>{treino ? 'Treino' : 'Anfitrião'}</h4>
            {!treino && <>
              <button type="button" class="po-btn" onClick={() => arquivo.current?.click()}>📷 Saldos da foto (mesa anterior)</button>
              <input ref={arquivo} type="file" accept="image/*" style={{ display: 'none' }} onChange={escolherFoto} />
              {v.saldosPendentes.length > 0 && <p class="po-info">Esperando entrar: {v.saldosPendentes.map((p) => `${p.nome} (${dinheiro(p.centavos)})`).join(', ')}</p>}
            </>}
            <div class="po-campo">Tipo de jogo {emMao && <small>(muda entre uma mão e outra)</small>}
              <div class="po-opcoes">
                <button type="button" disabled={emMao} class={v.opcoes.dicas !== false ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'opcoes', opcoes: { dicas: true } })}>💡 Com dicas</button>
                <button type="button" disabled={emMao} class={v.opcoes.dicas === false ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'opcoes', opcoes: { dicas: false } })}>🙈 Sem dicas (blefe)</button>
              </div>
            </div>
            {v.opcoes.dicas !== false && <div class="po-campo">Jogos formados na mão
              <div class="po-opcoes">
                <button type="button" class={v.opcoes.jogos !== false ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'opcoes', opcoes: { jogos: true } })}>🃏 Destacar</button>
                <button type="button" class={v.opcoes.jogos === false ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'opcoes', opcoes: { jogos: false } })}>Só as cartas</button>
              </div>
            </div>}
            <div class="po-campo">Tempo de cada jogada
              <div class="po-opcoes">{[20, 40, 60, 90].map((t) => <button type="button" key={t} class={t === v.opcoes.tempoJogada ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'opcoes', opcoes: { tempoJogada: t } })}>{t}s</button>)}</div>
            </div>
            {!treino && <div class="po-campo">Tirar alguém da mesa
              <div class="po-opcoes">{v.jogadores.filter((j) => j.id !== eu.id).map((j) => <button type="button" key={j.id} onClick={() => setConfirmar({ texto: `Tirar ${j.nome} da mesa?${emMao && h!.ordem.includes(j.id) ? `\nComo está jogando, ${j.nome} perde esta mão.` : ''}`, fazer: () => agir({ tipo: 'expulsar', jogadorId: j.id }) })}>{j.avatar} {j.nome}{j.conectado ? '' : ' (sem sinal)'}</button>)}</div>
            </div>}
            {emMao && <button type="button" class="po-btn" onClick={() => setConfirmar({ texto: 'Cancelar esta mão? Ninguém ganha nem perde.', fazer: () => agir({ tipo: 'cancelar-mao' }) })}>Cancelar a mão</button>}
            <button type="button" class="po-btn po-perigo" disabled={emMao} onClick={() => setConfirmar({ texto: treino ? 'Terminar o treino e ver o resumo?' : 'Encerrar a mesa e ver o resumo da noite?', fazer: () => agir({ tipo: 'encerrar' }) })}>{treino ? 'Terminar o treino (resumo)' : 'Encerrar a mesa (resumo da noite)'}</button>
          </>)}
          {msg && <p class="po-erro">{msg}</p>}
          <button type="button" class="po-btn po-fraco" onClick={fechar}>Fechar</button>
        </>)}
      </div>
    </div>
  )
}

function ResumoNoite({ r, sair, novaMesa }: { r: Resumo; sair: () => void; novaMesa?: () => void }) {
  const [img, setImg] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const nomeArq = `pif-${r.codigo}-${new Date(r.data).toISOString().slice(0, 10)}.png`
  return (
    <div class="po-inicio">
      <header class="po-topo"><div><b>🏁 Resumo da noite</b><small>{r.nome} · mesa {r.codigo} · {r.maos} mãos</small></div><button type="button" class="po-x" onClick={sair}>✕</button></header>
      <section class="po-card">
        {!r.saldos.length && <p class="po-info">Nenhuma mão foi jogada nesta mesa.</p>}
        <ol class="po-podio">{r.saldos.map((s, i) => <li key={s.nome}><span>{i < 3 && s.centavos > 0 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}º`} {s.avatar} {s.nome}</span><b class={s.centavos > 0 ? 'po-pos' : s.centavos < 0 ? 'po-neg' : ''}>{dinheiro(s.centavos)}</b></li>)}</ol>
      </section>
      {r.acertos.length > 0 && <section class="po-card"><h3>Quem passa fichas para quem</h3><ul>{r.acertos.map((a, i) => <li key={i}>{a.de} → {a.para}: <b>{dinheiro(a.centavos)}</b></li>)}</ul><p class="po-ajuda">Só um placar de fichas.</p></section>}
      {r.maos > 0 && <section class="po-card"><ul>
        {r.maiorMao && <li>🪙 Maior mão: <b>{r.maiorMao.nome}</b> levou {dinheiro(r.maiorMao.centavos)} (mão {r.maiorMao.numero})</li>}
        {r.maisBateu && <li>🏆 Mais bateu: <b>{r.maisBateu.nome}</b> ({r.maisBateu.vezes}x)</li>}
        {r.maisComprouEscuro && <li>🌑 Mais comprou no escuro: <b>{r.maisComprouEscuro.nome}</b> ({r.maisComprouEscuro.vezes}x)</li>}
        {r.maisDobrou && <li>✌️ Mais dobrou: <b>{r.maisDobrou.nome}</b> ({r.maisDobrou.vezes}x)</li>}
      </ul></section>}
      <button type="button" class="po-btn po-prim po-grande" onClick={() => setImg(gerarImagem(r))}>🖼️ Gerar imagem para o grupo</button>
      {novaMesa && <button type="button" class="po-btn po-grande" onClick={novaMesa}>➕ Mesa nova continuando estes saldos</button>}
      {img && (
        <section class="po-card">
          <img src={img} class="po-img" alt="Resultado da noite" />
          <p class="po-ajuda">A imagem tem um QR code: numa mesa nova, toque em ☰ → 📷 Saldos da foto e escolha esta imagem para continuar os saldos.</p>
          <div class="po-linha"><button type="button" class="po-btn po-prim" onClick={() => setMsg(salvarImagem(img, nomeArq))}>Salvar</button><button type="button" class="po-btn" onClick={() => setMsg(salvarImagem(img, nomeArq, true))}>Enviar</button></div>
        </section>
      )}
      {msg && <p class="po-info">{msg}</p>}
    </div>
  )
}

// ====================================================================== app

function App({ fechar, codigoInicial }: { fechar?: () => void; codigoInicial: string }) {
  const [tela, setTela] = useState<{ codigo: string; entrada: { nome: string; avatar: string; pin?: string; espectador?: boolean }; treino?: OpcoesTreino } | null>(null)
  const [v, setV] = useState<Visao | null>(null)
  const [estado, setEstado] = useState<Estado>('conectando')
  const [aviso, setAviso] = useState<{ msg: string; id: number } | null>(null)
  const [festa, setFesta] = useState<string | null>(null)
  const [professor, setProfessor] = useState<{ texto: string; id: number } | null>(null)
  const [reacoes, setReacoes] = useState<{ id: number; de: string; r: string }[]>([])
  const [saldosParaNova, setSaldosParaNova] = useState<{ nome: string; centavos: number }[] | null>(null)
  const conn = useRef<Conexao | null>(null)
  const vRef = useRef<Visao | null>(null)

  const avisar = (msg: string) => { const id = Date.now(); setAviso({ msg, id }); setTimeout(() => setAviso((a) => (a?.id === id ? null : a)), 4500) }

  useEffect(() => {
    if (!tela) return
    setV(null)
    const ouvintes: Ouvintes = {
      estado: (nv, eventos: Evento[]) => {
        vRef.current = nv
        setV(nv)
        for (const e of eventos) {
          const nome = nv.jogadores.find((j) => j.id === (e as { jogadorId?: string }).jogadorId)?.nome ?? ''
          if (e.tipo === 'bateu') { setFesta(`🏆 ${nome} bateu${e.via === 'lixo' ? ' com o lixo' : ''}! +${dinheiro(e.ganho)}`); vibrar([100, 60, 100, 60, 200]); bip(660, 0.4); setTimeout(() => setFesta(null), 3500) }
          if (e.tipo === 'comprou-escuro') avisar(`🌑 ${nome} comprou no escuro: vai para ${dinheiro(e.valor)}`)
          if (e.tipo === 'dobrou') avisar(`✌️ ${nome} dobrou: vai para ${dinheiro(e.valor)}`)
          if (e.tipo === 'embaralhou') avisar('🔀 O monte acabou: o lixo foi embaralhado.')
          if (e.tipo === 'mao-anulada') avisar(`Mão sem jogo: ${e.motivo}`)
          if (e.tipo === 'errou-batida') { avisar(`🙊 ${nome} tocou em bater sem ter jogo! Agora só bate com carta do monte.`); if (e.jogadorId === nv.eu?.id) vibrar([300]) }
        }
        // Mesa nova "continuando os saldos": o anfitrião coloca os saldos assim que entra.
        if (saldosRef.current && nv.eu?.anfitriao) { conn.current?.acao({ tipo: 'saldos-anteriores', saldos: saldosRef.current }); saldosRef.current = null }
      },
      conexao: setEstado,
      erro: (msg, fatal) => { avisar(msg); if (fatal) { setTela(null); setV(null) } },
      reacao: (de, r) => { const id = Math.random(); setReacoes((l) => [...l.slice(-12), { id, de, r }]); setTimeout(() => setReacoes((l) => l.filter((x) => x.id !== id)), 3500) },
      precisaNome: () => { avisar('Essa mesa não reconheceu este celular. Entre de novo com seu nome.'); setTela(null) },
      professor: (texto) => { const id = Date.now() + Math.random(); setProfessor({ texto, id }); setTimeout(() => setProfessor((p) => (p?.id === id ? null : p)), 9000) },
    }
    // Treino contra robôs roda no próprio celular; a mesa pela internet fala com o servidor.
    if (tela.treino) avisarTreino()
    const c = tela.treino ? treinoLocal(tela.treino, ouvintes) : conectar(tela.codigo, tela.entrada, ouvintes)
    conn.current = c
    return () => c.fechar()
  }, [tela])
  const saldosRef = useRef<{ nome: string; centavos: number }[] | null>(null)
  useEffect(() => { saldosRef.current = saldosParaNova }, [saldosParaNova])

  const sair = () => { conn.current?.fechar(); setTela(null); setV(null); if (fechar) fechar() }

  let corpo: preact.JSX.Element
  if (!tela) corpo = <Inicio codigoInicial={codigoInicial} fechar={fechar} aoEntrar={(codigo, entrada) => setTela({ codigo, entrada })} aoTreinar={(o) => setTela({ codigo: 'TREINO', entrada: { nome: o.nome, avatar: o.avatar }, treino: o })} />
  else if (!v || !v.eu) corpo = <div class="po-carregando"><b>♠</b><p>{estado === 'caiu' ? 'Sem internet… tentando de novo' : `Entrando na mesa ${tela.codigo}…`}</p><button type="button" class="po-btn" onClick={() => { conn.current?.fechar(); setTela(null) }}>Voltar</button></div>
  else if (v.encerrada && v.resumo && tela.treino) corpo = <ResumoNoite r={v.resumo as Resumo} sair={() => { conn.current?.fechar(); setTela(null); setV(null) }} />
  else if (v.encerrada && v.resumo) corpo = <ResumoNoite r={v.resumo as Resumo} sair={() => { esquecer(v.codigo); sair() }} novaMesa={v.eu.anfitriao ? async () => {
    try {
      const saldos = (v.resumo as Resumo).saldos.map((s) => ({ nome: s.nome, centavos: s.centavos }))
      const { codigo } = await criarMesa({ nome: v.nome, opcoes: { tempoJogada: v.opcoes.tempoJogada, dicas: v.opcoes.dicas } })
      esquecer(v.codigo)
      saldosRef.current = saldos
      setSaldosParaNova(saldos)
      setTela({ codigo, entrada: { nome: v.eu!.nome, avatar: v.eu!.avatar } })
    } catch (err) { avisar((err as Error).message) }
  } : undefined} />
  else corpo = <Mesa v={v} conn={conn.current!} estado={estado} sair={tela.treino ? () => { conn.current?.fechar(); setTela(null); setV(null) } : sair} reacoes={reacoes} treino={Boolean(tela.treino)} />

  return (
    <div class="po-raiz">
      {corpo}
      {festa && <div class="po-festa">{festa}</div>}
      {professor && tela?.treino && v && !v.encerrada && <button type="button" class="po-professor" key={professor.id} onClick={() => setProfessor(null)}>{professor.texto}<small>tocar para fechar</small></button>}
      {aviso && <div class="po-toast" key={aviso.id}>{aviso.msg}</div>}
    </div>
  )
}

// ====================================================================== abrir por cima do app

let raiz: HTMLElement | null = null
function abrir(opcoes: { codigo?: string; sozinha?: boolean } = {}) {
  if (!document.getElementById('pif-online-estilo')) {
    const s = document.createElement('style'); s.id = 'pif-online-estilo'; s.textContent = estilo; document.head.appendChild(s)
  }
  if (raiz) return
  raiz = document.createElement('div')
  raiz.id = 'pif-online'
  document.body.appendChild(raiz)
  aplicarTela()
  const fecharTudo = opcoes.sozinha ? undefined : () => { if (raiz) { render(null, raiz); raiz.remove(); raiz = null } }
  const codigo = normalizarCodigo(opcoes.codigo ?? new URLSearchParams(location.search).get('mesa') ?? '')
  render(<App fechar={fecharTudo} codigoInicial={codigo} />, raiz)
}

/** Abre a tela "Sobre" por cima de qualquer tela (usado nas Configurações do app). */
function abrirSobre() {
  if (!document.getElementById('pif-online-estilo')) {
    const st = document.createElement('style'); st.id = 'pif-online-estilo'; st.textContent = estilo; document.head.appendChild(st)
  }
  const caixa = document.createElement('div')
  caixa.id = 'pif-online'
  caixa.className = 'po-sobre-solto'
  document.body.appendChild(caixa)
  render(<div class="po-raiz po-raiz-solta"><Sobre logo={logo} fechar={() => { render(null, caixa); caixa.remove() }} /></div>, caixa)
}

;(window as unknown as { PifOnline: unknown }).PifOnline = { abrir, sobre: abrirSobre, servidor: SERVIDOR, gerarImagem }
// O QR code da foto da mesa do Wi-Fi (foto-wifi.js) usa as mesmas bibliotecas.
Object.assign(window, { PifQrcode: qrcode, PifJsQR: jsQR })
Object.assign((window as unknown as { PifOnline: Record<string, unknown> }).PifOnline, { logo: logoDoDia, epoca })
// Página do navegador (sem o app): abre direto.
if ((window as unknown as { PIF_SOZINHA?: boolean }).PIF_SOZINHA) abrir({ sozinha: true })
