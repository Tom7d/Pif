// Treino contra robôs: as mesmas regras da mesa pela internet, rodando no próprio celular (não precisa de internet).
// Devolve um objeto igual ao da conexão com o servidor, então a mesma tela serve para os dois.
import { bateCom, descarteParaBater, ehTrinca, jogosFormados, melhorDescarte, nomeCarta, notaDaMao, quaseJogo, type Carta } from '../../compartilhado/cartas.ts'
import { acao, criarMesa, entrar, ErroMesa, relogio, visao, AVATARES, type Acao, type Evento, type Mesa } from '../../compartilhado/mesa.ts'
import type { Ouvintes } from './conexao.ts'

const NOMES = ['Zeca', 'Dona Lúcia', 'Bira', 'Neide', 'Toninho']
const AVATAR_ROBO = ['🤠', '🐸', '🦁', '🐼', '🐙']
const FRASES_GANHOU = ['Boa!', 'Que sorte!', '😎', '🔥']
const FRASES_PERDEU = ['😡', '😱', 'Agora vai', '🙏']

export type OpcoesTreino = { robos: number; dicas: boolean; jogos?: boolean; professor?: boolean; tempoJogada: number; nome: string; avatar: string }

export function treinoLocal(o: OpcoesTreino, ouvir: Ouvintes) {
  const t0 = Date.now()
  const m: Mesa = criarMesa('TREINO', t0, { nome: 'Treino contra robôs', opcoes: { tempoJogada: o.tempoJogada, dicas: o.dicas, jogos: o.jogos !== false } })
  const avatar = AVATARES.includes(o.avatar) ? o.avatar : '🙂'
  const eu = entrar(m, { nome: o.nome || 'Você', avatar, tokenHash: 'eu' }, t0)
  const robos = NOMES.slice(0, Math.max(1, Math.min(5, o.robos))).map((nome, i) => entrar(m, { nome, avatar: AVATAR_ROBO[i], tokenHash: `robo${i}` }, t0))
  let fechado = false
  const agendados = new Map<string, { t: ReturnType<typeof setTimeout>; chave: string }>()
  let assinatura = ''

  const emitir = (eventos: Evento[] = []) => {
    if (fechado) return
    ouvir.estado(visao(m, eu, Date.now()), eventos)
    assinatura = assinar()
    dicaSuaVez()
    for (const e of eventos) if (e.tipo === 'bateu') reagirRobos(e.jogadorId)
  }
  const assinar = () => { const h = m.mao; return `${m.encerrada}|${h?.numero}|${h?.fase}|${h?.vez}|${h?.etapa}|${m.log.length}|${h?.reivindicacao?.carta.id ?? ''}` }

  /** Desfaz qualquer mudança pela metade se a jogada der erro. */
  const voltarPara = (copia: Mesa) => { for (const k of Object.keys(m)) delete (m as Record<string, unknown>)[k]; Object.assign(m, copia) }
  // ---------------- robô professor ----------------
  const nomeDe = (id: string) => m.jogadores.find((j) => j.id === id)?.nome ?? '?'
  const descreverJogo = (g: Carta[]) => {
    // sequência em ordem (Q-K-A com o Ás no fim)
    const temRei = g.some((c) => c.valor === 13)
    const ord = ehTrinca(g) ? g : [...g].sort((a, b) => (a.valor === 1 && temRei ? 14 : a.valor) - (b.valor === 1 && temRei ? 14 : b.valor))
    return `${ord.map(nomeCarta).join(' ')} (${ehTrinca(g) ? 'trinca' : 'sequência'})`
  }
  const falar = (texto: string) => { if (o.professor && !fechado) ouvir.professor?.(`🎓 ${texto}`) }
  /** Explica a jogada (de robô ou sua) olhando a mão ANTES dela. */
  function explicar(quem: string, a: Acao, antes: Carta[], topo: Carta | null, proibida: string | null) {
    if (!o.professor) return
    const eh = quem === eu
    const n = eh ? 'Você' : nomeDe(quem)
    if (a.tipo === 'comprar' && a.de === 'lixo' && topo && !eh) {
      const novo = [...antes, topo]
      if (descarteParaBater(novo, topo.id)) return falar(`${n} pegou o ${nomeCarta(topo)} do lixo porque com ele fecha os 3 jogos.`)
      const g = jogosFormados(novo).find((x) => x.some((c) => c.id === topo.id))
      if (g) return falar(`${n} pegou o ${nomeCarta(topo)} do lixo porque forma ${descreverJogo(g)}.`)
      const par = antes.find((c) => quaseJogo(c, topo))
      if (par) return falar(`${n} pegou o ${nomeCarta(topo)} do lixo para juntar com o ${nomeCarta(par)} e tentar um jogo.`)
    }
    if (a.tipo === 'descartar') {
      const carta = antes.find((c) => c.id === a.cartaId)
      if (!carta) return
      const prontos = jogosFormados(antes)
      const noJogo = prontos.find((g) => g.some((c) => c.id === carta.id))
      const temPar = antes.some((c) => c.id !== carta.id && quaseJogo(c, carta))
      if (eh) {
        if (descarteParaBater(antes, proibida ?? undefined)) return falar('Você podia ter batido! Quando tiver 3 jogos e sobrar 1 carta, toque em BATER.')
        if (noJogo) return falar(`Cuidado: o ${nomeCarta(carta)} fazia parte de um jogo pronto: ${descreverJogo(noJogo)}.`)
        const melhor = melhorDescarte(antes, proibida ?? undefined)
        const melhorSozinha = !antes.some((c) => c.id !== melhor.id && quaseJogo(c, melhor)) && !prontos.some((g) => g.some((c) => c.id === melhor.id))
        if (temPar && melhorSozinha && melhor.id !== carta.id) return falar(`Dica: o ${nomeCarta(carta)} ainda podia virar jogo. O ${nomeCarta(melhor)} estava sozinho e seria um descarte melhor.`)
        return
      }
      if (!temPar && !noJogo) return falar(`${n} jogou fora o ${nomeCarta(carta)} porque estava sozinho: não formava jogo nem par com nenhuma carta.`)
      return falar(`${n} jogou fora o ${nomeCarta(carta)} porque era a carta que menos ajudava a mão.`)
    }
    if (!eh && a.tipo === 'dobrar') return falar(`${n} dobrou porque as cartas dele começaram boas, com jogos quase prontos.`)
    if (!eh && a.tipo === 'fora') return falar(`${n} ficou fora porque a mão veio fraca: não perde nada saindo agora.`)
    if (!eh && a.tipo === 'escuro') return falar(`${n} comprou no escuro: arriscou dobrar sem ver as cartas para jogar primeiro.`)
  }
  /** Dica no começo da sua vez: a carta do lixo serve para você? */
  let dicaDaVez = ''
  function dicaSuaVez() {
    const h = m.mao
    if (!o.professor || !h || h.fase !== 'jogo' || h.ordem[h.vez] !== eu || h.etapa === 'descartar') return
    const topo = h.lixo[h.lixo.length - 1]
    const chave = `${h.numero}|${h.vez}|${topo?.id}|${h.maos[eu]?.length}`
    if (!topo || chave === dicaDaVez) return
    dicaDaVez = chave
    const mao = h.maos[eu] ?? []
    if (descarteParaBater([...mao, topo], topo.id)) return falar(`Olha o lixo: com o ${nomeCarta(topo)} você fecha os 3 jogos! Pegue ele e bata.`)
    const g = jogosFormados([...mao, topo]).find((x) => x.some((c) => c.id === topo.id))
    if (g) falar(`O ${nomeCarta(topo)} do lixo forma ${descreverJogo(g)} com suas cartas. Vale a pena pegar.`)
  }

  const fazer = (quem: string, a: Acao): Evento[] | null => {
    const copia = structuredClone(m)
    const h0 = m.mao
    const antes = ((h0?.maos[quem] ?? []) as Carta[]).slice()
    const topo = (h0?.lixo[h0.lixo.length - 1] ?? null) as Carta | null
    const proibida = h0?.proibida ?? null
    try {
      const ev = acao(m, quem, a, Date.now())
      try { explicar(quem, a, antes, topo, proibida) } catch { /* explicação é só um extra */ }
      return ev
    } catch (e) {
      voltarPara(copia)
      if (quem === eu) ouvir.erro(e instanceof ErroMesa ? e.message : 'Algo deu errado.', false)
      return null
    }
  }

  function reagirRobos(vencedor: string) {
    robos.forEach((r, i) => {
      if (Math.random() > 0.45) return
      const lista = r === vencedor ? FRASES_GANHOU : FRASES_PERDEU
      setTimeout(() => !fechado && ouvir.reacao(r, lista[Math.floor(Math.random() * lista.length)]), 500 + i * 400)
    })
  }

  /** O que um robô faria agora (ou null se não é com ele). */
  function decidir(r: string): Acao | null {
    const h = m.mao
    if (!h || m.encerrada) return null
    const mao = (h.maos[r] ?? []) as Carta[]
    if (h.fase === 'valor' && h.abreId === r) return { tipo: 'valor', centavos: [100, 200, 200, 500][Math.floor(Math.random() * 4)] }
    if (h.fase === 'escuro') {
      const pode = h.participantes.filter((id) => id !== h.abreId && id !== h.proximoId && !h.recusaramEscuro.includes(id))
      if (!pode.includes(r) || h.compradorId) return null
      return Math.random() < 0.15 ? { tipo: 'escuro' } : { tipo: 'nao-escuro' }
    }
    if (h.fase === 'dobrar' && h.proximoId === r) {
      const nota = notaDaMao(mao)
      return nota >= 160 && Math.random() < 0.6 ? { tipo: 'dobrar' } : nota < 40 && Math.random() < 0.5 ? { tipo: 'fora' } : { tipo: 'jogar' }
    }
    if (h.fase === 'decidir' && h.participantes.includes(r) && !h.decisoes[r]) {
      const nota = notaDaMao(mao)
      if (r === h.abreId) return nota < 60 && Math.random() < 0.5 ? { tipo: 'fora' } : { tipo: 'jogar' }
      return nota < 30 && Math.random() < 0.6 ? { tipo: 'fora' } : { tipo: 'jogar' }
    }
    if (h.fase !== 'jogo' || !h.ordem.includes(r)) return null
    const rv = h.reivindicacao
    if (rv && rv.de !== r && !rv.pedidos.includes(r) && !(h.castigados ?? []).includes(r) && bateCom(mao, rv.carta)) return { tipo: 'bater-lixo', cartaId: rv.carta.id }
    if (h.ordem[h.vez] !== r) return null
    if (h.etapa === 'comprar' || h.etapa === 'reivindicar') {
      const topo = h.lixo[h.lixo.length - 1]
      if (topo && !(h.castigados ?? []).includes(r) && descarteParaBater([...mao, topo], topo.id)) return { tipo: 'comprar', de: 'lixo' }
      // pega do lixo se a carta melhora bem a mão
      if (topo && notaDaMao([...mao, topo].filter((c) => c.id !== melhorDescarte([...mao, topo], topo.id).id)) > notaDaMao(mao) + 25) return { tipo: 'comprar', de: 'lixo' }
      return { tipo: 'comprar', de: 'monte' }
    }
    if (h.etapa === 'descartar') {
      if (descarteParaBater(mao, h.proibida ?? undefined)) return { tipo: 'bater' }
      return { tipo: 'descartar', cartaId: melhorDescarte(mao, h.proibida ?? undefined).id }
    }
    return null
  }

  /** Marca a jogada de cada robô com um tempinho, como se estivesse pensando. */
  function agendarRobos() {
    if (fechado) return
    for (const r of robos) {
      const a = decidir(r)
      const chave = a ? `${assinar()}|${a.tipo}` : ''
      const atual = agendados.get(r)
      if (!a) { if (atual) { clearTimeout(atual.t); agendados.delete(r) } continue }
      if (atual?.chave === chave) continue
      if (atual) clearTimeout(atual.t)
      const pensa = a.tipo === 'bater-lixo' ? 700 + Math.random() * 1500 : a.tipo === 'descartar' || a.tipo === 'bater' ? 600 + Math.random() * 900 : 500 + Math.random() * 1100
      const t = setTimeout(() => {
        agendados.delete(r)
        if (fechado) return
        const agora = decidir(r)
        if (!agora || agora.tipo !== a.tipo) { agendarRobos(); return }
        const ev = fazer(r, agora)
        if (ev) emitir(ev)
        agendarRobos()
      }, pensa)
      agendados.set(r, { t, chave })
    }
  }

  const relogioTimer = setInterval(() => {
    if (fechado) return
    let ev: Evento[] = []
    const copia = structuredClone(m)
    try { ev = relogio(m, Date.now()) } catch (e) { console.error(e); voltarPara(copia); return }
    if (ev.length || assinar() !== assinatura) { emitir(ev); agendarRobos() }
  }, 400)

  setTimeout(() => { ouvir.conexao('conectado'); emitir() }, 0)

  return {
    acao: (a: Acao) => { const ev = fazer(eu, a); if (ev) { emitir(ev); agendarRobos() } },
    reagir: (r: string) => { ouvir.reacao(eu, r) },
    agora: () => Date.now(),
    fechar: () => { fechado = true; clearInterval(relogioTimer); for (const t of agendados.values()) clearTimeout(t.t) },
  }
}
