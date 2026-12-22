// Mesa pela internet do Pif da Mesa: tela que abre por cima do app (ou sozinha no navegador).
import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { bateCom, descarteParaBater, nomeCarta, organizar, SIMBOLO, nomeValor, vermelha, type Carta } from '../../compartilhado/cartas.ts'
import type { Acao, Evento, Visao } from '../../compartilhado/mesa.ts'
import { AVATARES } from '../../compartilhado/mesa.ts'
import { conectar, criarMesa, esquecer, infoMesa, mesasSalvas, normalizarCodigo, SERVIDOR, type Conexao, type Estado } from './conexao.ts'
import { dinheiro, gerarImagem, jsQR, lerFoto, qrcode, salvarImagem, type Resumo } from './foto.ts'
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

function CartaV({ c, sel, nova, presa, pequena, onClick }: { c: Carta; sel?: boolean; nova?: boolean; presa?: boolean; pequena?: boolean; onClick?: () => void }) {
  return (
    <button type="button" class={`po-carta ${vermelha(c) ? 'po-verm' : ''} ${sel ? 'po-sel' : ''} ${nova ? 'po-nova' : ''} ${pequena ? 'po-peq' : ''}`} onClick={onClick} aria-label={nomeCarta(c)} disabled={!onClick}>
      <span class="po-cv">{nomeValor(c.valor)}</span>
      <span class="po-cn">{SIMBOLO[c.naipe]}</span>
      {presa && <span class="po-presa">do lixo</span>}
    </button>
  )
}

function Verso({ qtd, onClick, ativo }: { qtd: number; onClick?: () => void; ativo?: boolean }) {
  return (
    <button type="button" class={`po-verso ${ativo ? 'po-ativo' : ''}`} onClick={onClick} disabled={!onClick}>
      <span>MONTE</span><b>{qtd}</b>
    </button>
  )
}

// ====================================================================== início

function Inicio({ aoEntrar, codigoInicial, fechar }: { aoEntrar: (codigo: string, entrada: { nome: string; avatar: string; pin?: string; espectador?: boolean }) => void; codigoInicial: string; fechar?: () => void }) {
  const [perfil, setPerfil] = useState(lerPerfil)
  const [aba, setAba] = useState<'entrar' | 'criar'>(codigoInicial ? 'entrar' : 'criar')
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
    if (!c) { setPrecisaPin(false); return }
    let vivo = true
    infoMesa(c).then((i) => { if (vivo) { setPrecisaPin(Boolean(i.temPin)); if (!i.existe) setMsg('Não achei essa mesa. Confira o código.'); else if (i.encerrada) setMsg('Essa mesa já foi encerrada.'); else setMsg('') } }).catch(() => {})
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
      const { codigo: c } = await criarMesa({ nome: nomeMesa, pin: pinNovo || undefined, opcoes: { tempoJogada: tempo } })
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
        <div><b>🌐 Pif pela internet</b><small>Cada um na sua rede: Wi-Fi ou dados móveis</small></div>
        {fechar && <button type="button" class="po-x" onClick={fechar} aria-label="Fechar">✕</button>}
      </header>
      {!SERVIDOR && <p class="po-aviso">Este app ainda não tem o endereço do servidor. Veja o passo a passo no GitHub (LEIA-ME).</p>}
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
      </div>
      {aba === 'criar' ? (
        <form class="po-card" onSubmit={criar}>
          <label class="po-campo">Nome da mesa<input value={nomeMesa} maxLength={40} onInput={(e) => setNomeMesa((e.target as HTMLInputElement).value)} /></label>
          <label class="po-campo">PIN (opcional, 4 números)<input value={pinNovo} inputMode="numeric" maxLength={4} onInput={(e) => setPinNovo((e.target as HTMLInputElement).value.replace(/\D/g, ''))} placeholder="Só entra quem souber" /></label>
          <div class="po-campo">Tempo para cada jogada
            <div class="po-opcoes">{[20, 40, 60, 90].map((t) => <button type="button" key={t} class={t === tempo ? 'po-on' : ''} onClick={() => setTempo(t)}>{t}s</button>)}</div>
          </div>
          <button class="po-btn po-prim po-grande" disabled={ocupado || !SERVIDOR}>{ocupado ? 'Criando…' : 'Criar mesa'}</button>
          <p class="po-ajuda">Depois é só mandar o código (ex.: PIF-4821) ou o link para os amigos. Quem não tem o app joga pelo navegador.</p>
        </form>
      ) : (
        <form class="po-card" onSubmit={entrar}>
          <label class="po-campo">Código da mesa
            <div class="po-codigo"><span>PIF-</span><input value={codigo} inputMode="numeric" maxLength={4} onInput={(e) => setCodigo((e.target as HTMLInputElement).value.replace(/\D/g, ''))} placeholder="4821" /></div>
          </label>
          {precisaPin && <label class="po-campo">PIN da mesa<input value={pin} inputMode="numeric" maxLength={4} onInput={(e) => setPin((e.target as HTMLInputElement).value.replace(/\D/g, ''))} /></label>}
          <label class="po-check"><input type="checkbox" checked={assistir} onChange={(e) => setAssistir((e.target as HTMLInputElement).checked)} /> Só assistir (espectador, não joga)</label>
          <button class="po-btn po-prim po-grande" disabled={!SERVIDOR}>Entrar</button>
        </form>
      )}
      {msg && <p class="po-erro">{msg}</p>}
      <p class="po-ajuda">O app só anota os valores. Ninguém paga nem recebe nada pelo app.</p>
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

function Mesa({ v, conn, estado, sair, reacoes }: { v: Visao; conn: Conexao; estado: Estado; sair: () => void; reacoes: { id: number; de: string; r: string }[] }) {
  const eu = v.eu!
  const h = v.mao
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
      if (!fica.length && novas.length) return organizar(minhas, 'jogos').map((c) => c.id)
      return [...fica, ...novas]
    })
  }, [minhas.map((c) => c.id).join()])
  useEffect(() => { if (modoOrg) { setOrdem(organizar(minhas, modoOrg).map((c) => c.id)); setModoOrg(null) } }, [modoOrg])
  const mao = ordem.map((id) => minhas.find((c) => c.id === id)).filter(Boolean) as Carta[]

  const minhaVez = h?.fase === 'jogo' && h.daVez === eu.id
  const rv = h?.reivindicacao
  const possoBaterLixo = Boolean(h?.fase === 'jogo' && rv && rv.de !== eu.id && h.ordem.includes(eu.id) && bateCom(minhas, rv.carta as Carta))
  const possoBater = Boolean(minhaVez && h!.etapa === 'descartar' && descarteParaBater(minhas, v.proibida ?? undefined))
  useEffect(() => { if (minhaVez) { vibrar([60, 40, 60]); bip() } }, [minhaVez, h?.numero])
  useEffect(() => { if (possoBaterLixo) { vibrar(200); bip(1200, 0.25) } }, [possoBaterLixo, rv?.carta?.id])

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
      </div>
    )
  } else if (h.fase === 'valor') {
    titulo = `${nome(h.abreId)} abre: escolhendo o valor no escuro`
    painel = h.abreId === eu.id ? (
      <div class="po-painel">
        <p class="po-info"><b>Você abre.</b> Escolha o valor de cada um no escuro (as cartas ainda nem foram dadas). Você joga primeiro.</p>
        <div class="po-opcoes po-valores">{[100, 200, 500, 1000, 2000].map((c) => <button type="button" key={c} onClick={() => setValorTexto(String(c / 100))}>{dinheiro(c)}</button>)}</div>
        <div class="po-linha"><span class="po-rs">R$</span><input class="po-valor" inputMode="decimal" value={valorTexto} onInput={(e) => setValorTexto((e.target as HTMLInputElement).value)} />
          <button type="button" class="po-btn po-prim" onClick={() => agir({ tipo: 'valor', centavos: valorEmCentavos() })}>Pôr o jogo</button></div>
      </div>
    ) : <div class="po-painel"><p class="po-info">⏳ {nome(h.abreId)} está escolhendo o valor, sem ver as cartas.</p></div>
  } else if (h.fase === 'escuro') {
    titulo = `Jogo valendo ${dinheiro(h.valor)} · comprar no escuro?`
    const posso = h.podeEscuro.includes(eu.id)
    painel = (
      <div class="po-painel">
        {posso ? (<>
          <p class="po-info">Quer <b>comprar no escuro</b>, sem ver as cartas? O jogo vai para <b>{dinheiro(h.valor * 2)}</b>, você pega as cartas e joga primeiro, e não pode sair. Só 1 pessoa compra: vale quem tocar primeiro.</p>
          <div class="po-linha"><button type="button" class="po-btn po-escuro po-grande" onClick={() => agir({ tipo: 'escuro' })}>🌑 Comprar no escuro</button><button type="button" class="po-btn" onClick={() => agir({ tipo: 'nao-escuro' })}>Não compro</button></div>
        </>) : <p class="po-info">{eu.id === h.proximoId ? 'Você é o próximo depois de quem abriu: você pode dobrar depois de olhar as cartas.' : eu.id === h.abreId ? 'Esperando os outros decidirem se compram no escuro.' : 'Esperando quem pode comprar no escuro decidir.'}</p>}
      </div>
    )
  } else if (h.fase === 'dobrar') {
    titulo = `${nome(h.proximoId)} olha as cartas e decide se dobra`
    painel = h.proximoId === eu.id ? (
      <div class="po-painel">
        <p class="po-info">Você é o próximo depois de quem abriu. Olhe suas cartas: quer <b>dobrar</b> para {dinheiro(h.valor * 2)}? Quem dobra não pode sair (e quem ia jogar primeiro continua primeiro).</p>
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
          <p class="po-info">{eu.id === h.abreId ? <>O valor subiu para <b>{dinheiro(h.valor)}</b>. Se você sair, perde só os <b>{dinheiro(h.valorInicial ?? 0)}</b> que você pôs (vão para quem bater).</> : <>Valendo <b>{dinheiro(h.valor)}</b>. Quer jogar esta mão ou ficar fora (sem pagar nada)?</>}</p>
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
        {possoBaterLixo && <button type="button" class="po-btn po-bater po-grande" onClick={() => agir({ tipo: 'bater-lixo', cartaId: rv!.carta.id })}>{rv!.pediu ? '⏳ Pedido feito…' : `BATER com o ${nomeCarta(rv!.carta as Carta)}!`}</button>}
        {minhaVez && (h.etapa === 'comprar' || h.etapa === 'reivindicar') && <p class="po-info"><b>Compre:</b> toque no monte ou na carta do lixo.</p>}
        {minhaVez && h.etapa === 'descartar' && (<>
          {possoBater && <button type="button" class="po-btn po-bater po-grande" onClick={() => agir({ tipo: 'bater' })}>🏆 BATER!</button>}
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
    const texto = `🃏 Bora jogar Pif pela internet! Mesa ${v.codigo}.\n\nTem o app Pif da Mesa? Toque em "Jogar pela internet" e digite o código ${v.codigo.replace('PIF-', '')}.\nNão tem? Abra o link no navegador:\n${link}${v.temPin ? '\n\n(Peça o PIN para quem criou a mesa.)' : ''}`
    try { if (navigator.share) { await navigator.share({ text: texto }); return } } catch { /* cancelou */ }
    try { await navigator.clipboard.writeText(texto) } catch { /* sem área de transferência */ }
    location.href = `https://wa.me/?text=${encodeURIComponent(texto)}`
  }

  return (
    <div class="po-mesa">
      <header class="po-topo">
        <div><b>Mesa {v.codigo}</b><small><i class={`po-ponto po-${estado}`} />{estado === 'conectado' ? v.nome : estado === 'caiu' ? 'Sem internet… tentando voltar' : 'Conectando…'}</small></div>
        <div class="po-linha">
          <button type="button" class="po-btn po-fraco" onClick={convidar}>Convidar</button>
          <button type="button" class="po-btn po-fraco" onClick={() => setMenu(true)} aria-label="Menu">☰</button>
          <button type="button" class="po-x" onClick={sair} aria-label="Fechar">✕</button>
        </div>
      </header>

      <div class="po-jogadores">
        {v.jogadores.map((j) => {
          const marcas = [
            h && h.fase !== 'fim' && h.abreId === j.id && 'abre',
            h?.compradorId === j.id && '🌑 escuro',
            h?.dobrouId === j.id && '✌️ dobrou',
            h && h.decisoes[j.id] === 'fora' && 'fora',
            !j.sentado && 'assistindo',
          ].filter(Boolean)
          const reac = reacoes.filter((r) => r.de === j.id).slice(-1)[0]
          return (
            <div key={j.id} class={`po-jog ${h?.daVez === j.id ? 'po-davez' : ''} ${j.conectado ? '' : 'po-off'} ${j.id === eu.id ? 'po-eu' : ''}`}>
              {reac && <span class="po-balao" key={reac.id}>{reac.r}</span>}
              <span class="po-av">{j.avatar}</span>
              <span class="po-nome">{j.nome}{j.id === v.anfitriaoId ? ' 👑' : ''}</span>
              <span class={`po-saldo ${j.saldo > 0 ? 'po-pos' : j.saldo < 0 ? 'po-neg' : ''}`}>{dinheiro(j.saldo)}</span>
              {j.cartas !== null && <span class="po-qtd">🂠 {j.cartas}</span>}
              {marcas.map((m) => <span class="po-marca" key={String(m)}>{m}</span>)}
              {!j.conectado && <span class="po-marca">sem sinal</span>}
            </div>
          )
        })}
      </div>

      <div class="po-status">
        <b>{titulo}</b>
        {h && h.fase !== 'fim' && h.valorInicial !== null && <span class="po-pote">Valendo {dinheiro(h.valor)}{h.valor !== h.valorInicial ? ` (abriu com ${dinheiro(h.valorInicial)})` : ''}</span>}
        <Prazo prazo={h?.prazo} total={totalPrazo} agora={conn.agora} />
      </div>

      {h && (h.fase === 'jogo' || h.fase === 'dobrar' || h.fase === 'decidir') && (
        <div class="po-centro">
          <Verso qtd={h.monteQtd} ativo={monteAtivo} onClick={monteAtivo ? () => agir({ tipo: 'comprar', de: 'monte' }) : undefined} />
          <div class="po-lixo">
            {h.lixoTopo ? <CartaV c={h.lixoTopo as Carta} onClick={monteAtivo ? () => agir({ tipo: 'comprar', de: 'lixo' }) : undefined} /> : <span class="po-vazio">lixo</span>}
            <small>{h.reivindicacao ? `${nome(h.reivindicacao.de)} jogou fora` : 'lixo'}</small>
          </div>
        </div>
      )}

      {painel}

      {mao.length > 0 && (
        <section class="po-mao">
          <div class="po-cartas">{mao.map((c) => <CartaV key={c.id} c={c} sel={sel === c.id} nova={v.comprada === c.id} presa={v.proibida === c.id} onClick={() => tocarCarta(c)} />)}</div>
          <div class="po-org">Arrumar: <button type="button" onClick={() => setModoOrg('jogos')}>Por jogos</button><button type="button" onClick={() => setModoOrg('naipe')}>Naipe</button><button type="button" onClick={() => setModoOrg('numero')}>Número</button><small>Fora da sua vez, toque em duas cartas para trocar de lugar.</small></div>
        </section>
      )}

      <div class="po-rodape">
        <button type="button" class="po-btn po-fraco" onClick={() => setPainelReacao(!painelReacao)}>😀 Reagir</button>
        <button type="button" class="po-btn po-fraco" onClick={() => setVerLog(!verLog)}>📜 Histórico</button>
      </div>
      {painelReacao && <div class="po-reacoes">{REACOES.map((r) => <button type="button" key={r} onClick={() => { conn.reagir(r); setPainelReacao(false) }}>{r}</button>)}</div>}
      {verLog && <Historico v={v} />}
      {menu && <Menu v={v} conn={conn} fechar={() => setMenu(false)} />}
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

function Historico({ v }: { v: Visao }) {
  return (
    <section class="po-card po-log">
      <h3>Mãos da noite</h3>
      {v.rodadas.length ? <ul>{[...v.rodadas].reverse().map((r) => <li key={r.numero}>Mão {r.numero}: <b>{r.vencedor}</b> levou {dinheiro(r.ganho)} (valendo {dinheiro(r.valor)}, {r.jogadores} jogando{r.comprador ? `, 🌑 ${r.comprador}` : ''}{r.dobrou ? `, ✌️ ${r.dobrou}` : ''})</li>)}</ul> : <p class="po-info">Nenhuma mão ainda.</p>}
      {v.ajustes.length > 0 && <><h3>Saldos de antes</h3><ul>{v.ajustes.map((a, i) => <li key={i}>{a.nome}: {dinheiro(a.centavos)} ({a.motivo})</li>)}</ul></>}
      <h3>O que aconteceu</h3>
      <ul>{[...v.log].reverse().map((l, i) => <li key={i}><small>{new Date(l.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small> {l.texto}</li>)}</ul>
    </section>
  )
}

function Menu({ v, conn, fechar }: { v: Visao; conn: Conexao; fechar: () => void }) {
  const eu = v.eu!
  const h = v.mao
  const emMao = Boolean(h && h.fase !== 'fim')
  const [msg, setMsg] = useState('')
  const [confirmar, setConfirmar] = useState<null | { texto: string; fazer: () => void }>(null)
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
          {!emMao || !h!.participantes.includes(eu.id) ? (
            <button type="button" class="po-btn" onClick={() => agir({ tipo: eu.sentado ? 'levantar' : 'sentar' })}>{eu.sentado ? '👀 Só assistir (sair das próximas mãos)' : '🪑 Sentar para jogar'}</button>
          ) : null}
          {eu.anfitriao && (<>
            <h4>Anfitrião</h4>
            <button type="button" class="po-btn" onClick={() => arquivo.current?.click()}>📷 Saldos da foto (mesa anterior)</button>
            <input ref={arquivo} type="file" accept="image/*" style={{ display: 'none' }} onChange={escolherFoto} />
            {v.saldosPendentes.length > 0 && <p class="po-info">Esperando entrar: {v.saldosPendentes.map((p) => `${p.nome} (${dinheiro(p.centavos)})`).join(', ')}</p>}
            <div class="po-campo">Tempo de cada jogada
              <div class="po-opcoes">{[20, 40, 60, 90].map((t) => <button type="button" key={t} class={t === v.opcoes.tempoJogada ? 'po-on' : ''} onClick={() => conn.acao({ tipo: 'opcoes', opcoes: { tempoJogada: t } })}>{t}s</button>)}</div>
            </div>
            <div class="po-campo">Tirar alguém da mesa
              <div class="po-opcoes">{v.jogadores.filter((j) => j.id !== eu.id).map((j) => <button type="button" key={j.id} onClick={() => setConfirmar({ texto: `Tirar ${j.nome} da mesa?${emMao && h!.ordem.includes(j.id) ? `\nComo está jogando, ${j.nome} perde esta mão.` : ''}`, fazer: () => agir({ tipo: 'expulsar', jogadorId: j.id }) })}>{j.avatar} {j.nome}{j.conectado ? '' : ' (sem sinal)'}</button>)}</div>
            </div>
            {emMao && <button type="button" class="po-btn" onClick={() => setConfirmar({ texto: 'Cancelar esta mão? Ninguém ganha nem perde.', fazer: () => agir({ tipo: 'cancelar-mao' }) })}>Cancelar a mão</button>}
            <button type="button" class="po-btn po-perigo" disabled={emMao} onClick={() => setConfirmar({ texto: 'Encerrar a mesa e ver o resumo da noite?', fazer: () => agir({ tipo: 'encerrar' }) })}>Encerrar a mesa (resumo da noite)</button>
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
      {r.acertos.length > 0 && <section class="po-card"><h3>Quem acerta com quem</h3><ul>{r.acertos.map((a, i) => <li key={i}>{a.de} → {a.para}: <b>{dinheiro(a.centavos)}</b></li>)}</ul><p class="po-ajuda">Só anotação: o app não cobra nem paga nada.</p></section>}
      {r.maos > 0 && <section class="po-card"><ul>
        {r.maiorMao && <li>💰 Maior mão: <b>{r.maiorMao.nome}</b> levou {dinheiro(r.maiorMao.centavos)} (mão {r.maiorMao.numero})</li>}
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
  const [tela, setTela] = useState<{ codigo: string; entrada: { nome: string; avatar: string; pin?: string; espectador?: boolean } } | null>(null)
  const [v, setV] = useState<Visao | null>(null)
  const [estado, setEstado] = useState<Estado>('conectando')
  const [aviso, setAviso] = useState<{ msg: string; id: number } | null>(null)
  const [festa, setFesta] = useState<string | null>(null)
  const [reacoes, setReacoes] = useState<{ id: number; de: string; r: string }[]>([])
  const [saldosParaNova, setSaldosParaNova] = useState<{ nome: string; centavos: number }[] | null>(null)
  const conn = useRef<Conexao | null>(null)
  const vRef = useRef<Visao | null>(null)

  const avisar = (msg: string) => { const id = Date.now(); setAviso({ msg, id }); setTimeout(() => setAviso((a) => (a?.id === id ? null : a)), 4500) }

  useEffect(() => {
    if (!tela) return
    setV(null)
    const c = conectar(tela.codigo, tela.entrada, {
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
        }
        // Mesa nova "continuando os saldos": o anfitrião coloca os saldos assim que entra.
        if (saldosRef.current && nv.eu?.anfitriao) { c.acao({ tipo: 'saldos-anteriores', saldos: saldosRef.current }); saldosRef.current = null }
      },
      conexao: setEstado,
      erro: (msg, fatal) => { avisar(msg); if (fatal) { setTela(null); setV(null) } },
      reacao: (de, r) => { const id = Math.random(); setReacoes((l) => [...l.slice(-12), { id, de, r }]); setTimeout(() => setReacoes((l) => l.filter((x) => x.id !== id)), 3500) },
      precisaNome: () => { avisar('Essa mesa não reconheceu este celular. Entre de novo com seu nome.'); setTela(null) },
    })
    conn.current = c
    return () => c.fechar()
  }, [tela?.codigo])
  const saldosRef = useRef<{ nome: string; centavos: number }[] | null>(null)
  useEffect(() => { saldosRef.current = saldosParaNova }, [saldosParaNova])

  const sair = () => { conn.current?.fechar(); setTela(null); setV(null); if (fechar) fechar() }

  let corpo: preact.JSX.Element
  if (!tela) corpo = <Inicio codigoInicial={codigoInicial} fechar={fechar} aoEntrar={(codigo, entrada) => setTela({ codigo, entrada })} />
  else if (!v || !v.eu) corpo = <div class="po-carregando"><b>♠</b><p>{estado === 'caiu' ? 'Sem internet… tentando de novo' : `Entrando na mesa ${tela.codigo}…`}</p><button type="button" class="po-btn" onClick={() => { conn.current?.fechar(); setTela(null) }}>Voltar</button></div>
  else if (v.encerrada && v.resumo) corpo = <ResumoNoite r={v.resumo as Resumo} sair={() => { esquecer(v.codigo); sair() }} novaMesa={v.eu.anfitriao ? async () => {
    try {
      const saldos = (v.resumo as Resumo).saldos.map((s) => ({ nome: s.nome, centavos: s.centavos }))
      const { codigo } = await criarMesa({ nome: v.nome, opcoes: { tempoJogada: v.opcoes.tempoJogada } })
      esquecer(v.codigo)
      saldosRef.current = saldos
      setSaldosParaNova(saldos)
      setTela({ codigo, entrada: { nome: v.eu!.nome, avatar: v.eu!.avatar } })
    } catch (err) { avisar((err as Error).message) }
  } : undefined} />
  else corpo = <Mesa v={v} conn={conn.current!} estado={estado} sair={sair} reacoes={reacoes} />

  return (
    <div class="po-raiz">
      {corpo}
      {festa && <div class="po-festa">{festa}</div>}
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
  const fecharTudo = opcoes.sozinha ? undefined : () => { if (raiz) { render(null, raiz); raiz.remove(); raiz = null } }
  const codigo = normalizarCodigo(opcoes.codigo ?? new URLSearchParams(location.search).get('mesa') ?? '')
  render(<App fechar={fecharTudo} codigoInicial={codigo} />, raiz)
}

;(window as unknown as { PifOnline: unknown }).PifOnline = { abrir, servidor: SERVIDOR, gerarImagem }
// O QR code da foto da mesa do Wi-Fi (foto-wifi.js) usa as mesmas bibliotecas.
Object.assign(window, { PifQrcode: qrcode, PifJsQR: jsQR })
// Página do navegador (sem o app): abre direto.
if ((window as unknown as { PIF_SOZINHA?: boolean }).PIF_SOZINHA) abrir({ sozinha: true })
