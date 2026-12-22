// Treino contra robôs: as mesmas regras da mesa pela internet, rodando no próprio celular (não precisa de internet).
// Devolve um objeto igual ao da conexão com o servidor, então a mesma tela serve para os dois.
import { bateCom, descarteParaBater, melhorDescarte, notaDaMao, type Carta } from '../../compartilhado/cartas.ts'
import { acao, criarMesa, entrar, ErroMesa, relogio, visao, AVATARES, type Acao, type Evento, type Mesa } from '../../compartilhado/mesa.ts'
import type { Ouvintes } from './conexao.ts'

const NOMES = ['Zeca', 'Dona Lúcia', 'Bira', 'Neide', 'Toninho']
const AVATAR_ROBO = ['🤠', '🐸', '🦁', '🐼', '🐙']
const FRASES_GANHOU = ['Boa!', 'Que sorte!', '😎', '🔥']
const FRASES_PERDEU = ['😡', '😱', 'Agora vai', '🙏']

export type OpcoesTreino = { robos: number; dicas: boolean; tempoJogada: number; nome: string; avatar: string }

export function treinoLocal(o: OpcoesTreino, ouvir: Ouvintes) {
  const t0 = Date.now()
  const m: Mesa = criarMesa('TREINO', t0, { nome: 'Treino contra robôs', opcoes: { tempoJogada: o.tempoJogada, dicas: o.dicas } })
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
    for (const e of eventos) if (e.tipo === 'bateu') reagirRobos(e.jogadorId)
  }
  const assinar = () => { const h = m.mao; return `${m.encerrada}|${h?.numero}|${h?.fase}|${h?.vez}|${h?.etapa}|${m.log.length}|${h?.reivindicacao?.carta.id ?? ''}` }

  /** Desfaz qualquer mudança pela metade se a jogada der erro. */
  const voltarPara = (copia: Mesa) => { for (const k of Object.keys(m)) delete (m as Record<string, unknown>)[k]; Object.assign(m, copia) }
  const fazer = (quem: string, a: Acao): Evento[] | null => {
    const copia = structuredClone(m)
    try { return acao(m, quem, a, Date.now()) } catch (e) {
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
