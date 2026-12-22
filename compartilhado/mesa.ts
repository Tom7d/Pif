// Regras da mesa pela internet. Roda no servidor (Cloudflare): ele embaralha, dá as cartas,
// controla a vez, confere cada jogada e a batida, e conta as fichas de cada um.
// Tudo é em FICHAS: o app não mostra nem movimenta dinheiro.
//
// Regras da casa (combinadas com o Tom, dez/2026):
// - 2 baralhos. Só bate com 3 jogos de 3 cartas. Qualquer um bate com o descarte de qualquer jogador
//   (se mais de um puder, ganha quem vem primeiro na vez depois de quem descartou).
// - O primeiro a abrir é sorteado; depois passa para o próximo, em sentido horário.
// - Quem abre escolhe o valor NO ESCURO (antes de ver as cartas) e joga primeiro.
// - "Comprar no escuro": antes de ver as cartas, UMA pessoa (a primeira que pedir) pode dobrar o valor.
//   Quem compra no escuro pega as cartas primeiro (joga primeiro nesta mão) e não pode sair.
//   Não vale para quem abre nem para o jogador logo depois dele.
// - "Dobrar": só o jogador logo depois de quem abriu, DEPOIS de olhar as cartas. Quem dobra não pode sair,
//   e quem ia jogar primeiro continua jogando primeiro.
// - Depois de olhar, os outros podem ficar fora sem pagar nada. Quem abriu só pode sair se o valor subiu;
//   aí perde só o valor que ele mesmo colocou, que vai para quem bater.
// - Depois que o primeiro jogador compra carta, ninguém sai.
// - Acabou o tempo da jogada: o app joga sozinho (compra do monte e descarta a carta comprada).
// - Sala SEM DICAS (jogo limpo): o app não avisa quando dá para bater e o botão de bater está sempre lá.
//   Quem tocar em bater sem ter jogo ("blefe" ou engano) não perde a vez, mas fica de castigo nesta mão:
//   só pode bater com uma carta que comprou do monte (não bate mais com carta do lixo).
import { acharBatida, baralhos, bateCom, descarteParaBater, embaralhar, melhorDescarte, nomeCarta, type Carta } from './cartas.ts'

export type Centavos = number
export type Jogador = {
  id: string
  nome: string
  avatar: string
  tokenHash: string
  conectado: boolean
  vistoEm: number
  /** true = joga as mãos; false = só assiste (espectador). */
  sentado: boolean
  /** Foi tirado da mesa pelo anfitrião ou saiu de vez. */
  saiu: boolean
  entrouEm: number
}

export type Fase = 'valor' | 'escuro' | 'dobrar' | 'decidir' | 'jogo' | 'fim'
export type Reivindicacao = { carta: Carta; de: string; ordem: string[]; pedidos: string[]; prazo: number }

export type Mao = {
  numero: number
  fase: Fase
  abreId: string
  /** Jogador logo depois de quem abriu (o único que pode dobrar depois de olhar). */
  proximoId: string | null
  participantes: string[]
  valorInicial: Centavos | null
  valor: Centavos
  compradorId: string | null
  dobrouId: string | null
  recusaramEscuro: string[]
  decisoes: Record<string, 'jogar' | 'fora'>
  prazo: number | null
  // ---- jogo ----
  ordem: string[]
  vez: number
  etapa: 'comprar' | 'descartar' | 'reivindicar'
  monte: Carta[]
  lixo: Carta[]
  maos: Record<string, Carta[]>
  /** Carta que veio do lixo nesta jogada (não pode voltar para o lixo). */
  proibida: string | null
  /** Carta que a pessoa acabou de comprar (para a jogada automática). */
  comprada: string | null
  reivindicacao: Reivindicacao | null
  embaralhadas: number
  /** Quem saiu da mão durante o jogo (expulso) e paga como perdedor. */
  perdedoresAusentes: string[]
  /** Sala sem dicas: quem tocou em bater sem ter jogo. Nesta mão só bate com carta do monte. */
  castigados: string[]
  // ---- fim ----
  vencedorId: string | null
  via: 'propria' | 'lixo' | null
  jogosVencedor: Carta[][] | null
  cartaBatida: Carta | null
  pagamentos: Record<string, Centavos>
  motivoFim: string
  ultimaAcao: number
}

export type Rodada = {
  numero: number
  abreId: string
  valorInicial: Centavos
  valor: Centavos
  compradorId: string | null
  dobrouId: string | null
  jogadores: string[]
  fora: string[]
  multas: string[]
  vencedorId: string
  via: 'propria' | 'lixo' | 'sozinho'
  pagamentos: Record<string, Centavos>
  em: number
}

export type Ajuste = { jogadorId: string; centavos: Centavos; motivo: string; origem: 'foto' | 'manual'; em: number }

/** dicas: avisa batida e arruma as cartas. jogos: destaca os jogos já formados na mão (só vale com dicas). */
export type Opcoes = { tempoJogada: number; tempoDecisao: number; tempoEscuro: number; tempoBater: number; dicas: boolean; jogos: boolean }
export const OPCOES_PADRAO: Opcoes = { tempoJogada: 40, tempoDecisao: 30, tempoEscuro: 12, tempoBater: 5, dicas: true, jogos: true }

export type Mesa = {
  versao: 1
  codigo: string
  nome: string
  criadaEm: number
  anfitriaoId: string | null
  pinHash: string | null
  opcoes: Opcoes
  jogadores: Jogador[]
  proximoAbreId: string | null
  maoNumero: number
  mao: Mao | null
  rodadas: Rodada[]
  ajustes: Ajuste[]
  /** Saldos lidos da foto de outra mesa, de nomes que ainda não entraram nesta. */
  saldosPendentes: { nome: string; centavos: Centavos }[]
  encerrada: boolean
  encerradaEm: number | null
  log: { em: number; texto: string }[]
  ultimoValor: Centavos
}

export type Acao =
  | { tipo: 'valor'; centavos: number }
  | { tipo: 'escuro' }
  | { tipo: 'nao-escuro' }
  | { tipo: 'dobrar' }
  | { tipo: 'jogar' }
  | { tipo: 'fora' }
  | { tipo: 'comprar'; de: 'monte' | 'lixo' }
  | { tipo: 'descartar'; cartaId: string }
  | { tipo: 'bater' }
  | { tipo: 'bater-lixo'; cartaId?: string }
  | { tipo: 'nova-mao' }
  | { tipo: 'cancelar-mao' }
  | { tipo: 'sentar' }
  | { tipo: 'levantar' }
  | { tipo: 'avatar'; avatar: string }
  | { tipo: 'expulsar'; jogadorId: string }
  | { tipo: 'saldos-anteriores'; saldos: { nome: string; centavos: number }[] }
  | { tipo: 'opcoes'; opcoes: Partial<Opcoes> }
  | { tipo: 'encerrar' }

/** Eventos para a tela fazer animação/som (não mudam a mesa). */
export type Evento =
  | { tipo: 'embaralhou' }
  | { tipo: 'bateu'; jogadorId: string; via: 'propria' | 'lixo'; ganho: Centavos }
  | { tipo: 'comprou-escuro'; jogadorId: string; valor: Centavos }
  | { tipo: 'dobrou'; jogadorId: string; valor: Centavos }
  | { tipo: 'sua-vez'; jogadorId: string }
  | { tipo: 'mao-anulada'; motivo: string }
  | { tipo: 'errou-batida'; jogadorId: string }
  | { tipo: 'encerrou' }

export class ErroMesa extends Error {}
const falha = (msg: string): never => { throw new ErroMesa(msg) }

export const AVATARES = ['🙂', '😎', '🤠', '🦊', '🐯', '🐸', '🦁', '🐼', '👑', '🔥', '🍀', '🎩', '🦄', '🐙', '🌵', '⚡']
export const VALOR_MAXIMO: Centavos = 100_000_000 // 1.000.000 fichas
const MAX_JOGADORES = 10
const MAX_LOG = 120
const AUSENTE_MS = 30_000

/** Valores aparecem em FICHAS (nunca em dinheiro). Por dentro continua em centésimos: 100 = 1 ficha. */
export function fichas(c: Centavos) {
  const v = Math.round(c) / 100
  const txt = Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  return `${v < 0 ? '-' : ''}${txt} ${Math.abs(v) === 1 ? 'ficha' : 'fichas'}`
}

function novoId(): string {
  const b = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10)
}

const nomeDe = (m: Mesa, id: string | null | undefined) => m.jogadores.find((j) => j.id === id)?.nome ?? '?'
const jogador = (m: Mesa, id: string) => m.jogadores.find((j) => j.id === id) ?? falha('Jogador não está na mesa.')

function anotar(m: Mesa, agora: number, texto: string) {
  m.log.push({ em: agora, texto })
  if (m.log.length > MAX_LOG) m.log.splice(0, m.log.length - MAX_LOG)
}

export function normalizarNome(nome: string) {
  return nome.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

// ====================================================================== criar e entrar

export function criarMesa(codigo: string, agora: number, { nome = 'Mesa de Pif', pinHash = null as string | null, opcoes = {} as Partial<Opcoes> } = {}): Mesa {
  return {
    versao: 1, codigo, nome: limparTexto(nome, 40) || 'Mesa de Pif', criadaEm: agora, anfitriaoId: null, pinHash,
    opcoes: ajustarOpcoes({ ...OPCOES_PADRAO, ...opcoes }), jogadores: [], proximoAbreId: null, maoNumero: 0, mao: null,
    rodadas: [], ajustes: [], saldosPendentes: [], encerrada: false, encerradaEm: null, log: [], ultimoValor: 100,
  }
}

function limparTexto(t: unknown, max: number) {
  // eslint-disable-next-line no-control-regex
  return String(t ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function ajustarOpcoes(o: Opcoes): Opcoes {
  const faixa = (v: unknown, min: number, max: number, padrao: number) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : padrao)
  return {
    tempoJogada: faixa(o.tempoJogada, 15, 180, OPCOES_PADRAO.tempoJogada),
    tempoDecisao: faixa(o.tempoDecisao, 10, 120, OPCOES_PADRAO.tempoDecisao),
    tempoEscuro: faixa(o.tempoEscuro, 5, 30, OPCOES_PADRAO.tempoEscuro),
    tempoBater: faixa(o.tempoBater, 3, 15, OPCOES_PADRAO.tempoBater),
    dicas: o.dicas !== false,
    jogos: o.jogos !== false,
  }
}

/** Entra na mesa (ou volta, se o nome e o token baterem é o servidor que decide antes). Devolve o id. */
export function entrar(m: Mesa, dados: { nome: string; avatar?: string; tokenHash: string; espectador?: boolean }, agora: number): string {
  if (m.encerrada) falha('Essa mesa já foi encerrada.')
  const nome = limparTexto(dados.nome, 24)
  if (nome.length < 2) falha('Digite seu nome (pelo menos 2 letras).')
  const chave = normalizarNome(nome)
  const mesmo = m.jogadores.find((j) => !j.saiu && normalizarNome(j.nome) === chave)
  if (mesmo) falha('Já tem alguém com esse nome na mesa. Use um apelido.')
  if (!dados.espectador && m.jogadores.filter((j) => !j.saiu && j.sentado).length >= MAX_JOGADORES) falha(`A mesa já tem ${MAX_JOGADORES} jogadores. Entre como espectador.`)
  if (m.jogadores.length >= 40) falha('A mesa está cheia.')
  const avatar = dados.avatar && AVATARES.includes(dados.avatar) ? dados.avatar : AVATARES[m.jogadores.length % AVATARES.length]
  const j: Jogador = { id: novoId(), nome, avatar, tokenHash: dados.tokenHash, conectado: true, vistoEm: agora, sentado: !dados.espectador, saiu: false, entrouEm: agora }
  m.jogadores.push(j)
  if (!m.anfitriaoId) m.anfitriaoId = j.id
  anotar(m, agora, `${nome} ${dados.espectador ? 'entrou para assistir' : 'entrou na mesa'}.`)
  // Saldo da noite anterior (lido da foto) esperando por este nome.
  const pend = m.saldosPendentes.findIndex((p) => normalizarNome(p.nome) === chave)
  if (pend >= 0) {
    const p = m.saldosPendentes.splice(pend, 1)[0]
    m.ajustes.push({ jogadorId: j.id, centavos: p.centavos, motivo: 'Saldo da mesa anterior (foto)', origem: 'foto', em: agora })
    anotar(m, agora, `${nome} começa com o saldo da mesa anterior: ${fichas(p.centavos)}.`)
  }
  return j.id
}

export function marcarConexao(m: Mesa, id: string, conectado: boolean, agora: number) {
  const j = m.jogadores.find((x) => x.id === id)
  if (!j) return
  j.conectado = conectado
  j.vistoEm = agora
}

// ====================================================================== saldos

export function saldos(m: Mesa): Map<string, Centavos> {
  const s = new Map<string, Centavos>(m.jogadores.map((j) => [j.id, 0]))
  for (const r of m.rodadas) for (const [id, v] of Object.entries(r.pagamentos)) s.set(id, (s.get(id) ?? 0) + v)
  for (const a of m.ajustes) s.set(a.jogadorId, (s.get(a.jogadorId) ?? 0) + a.centavos)
  return s
}

/** Quem paga quem (só para anotar). */
export function acertos(m: Mesa) {
  const s = saldos(m)
  const devem = m.jogadores.map((j) => ({ j, v: s.get(j.id) ?? 0 })).filter((x) => x.v < 0).sort((a, b) => a.v - b.v)
  const recebem = m.jogadores.map((j) => ({ j, v: s.get(j.id) ?? 0 })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)
  const lista: { de: string; para: string; centavos: Centavos }[] = []
  let i = 0
  let k = 0
  while (i < devem.length && k < recebem.length) {
    const v = Math.min(-devem[i].v, recebem[k].v)
    if (v > 0) lista.push({ de: devem[i].j.nome, para: recebem[k].j.nome, centavos: v })
    devem[i].v += v
    recebem[k].v -= v
    if (devem[i].v === 0) i += 1
    if (recebem[k].v === 0) k += 1
  }
  return lista
}

/** Resumo do fim da noite. */
export function resumo(m: Mesa) {
  const s = saldos(m)
  const conta = (f: (r: Rodada) => string | null) => {
    const c = new Map<string, number>()
    for (const r of m.rodadas) { const id = f(r); if (id) c.set(id, (c.get(id) ?? 0) + 1) }
    const top = [...c.entries()].sort((a, b) => b[1] - a[1])[0]
    return top ? { nome: nomeDe(m, top[0]), vezes: top[1] } : null
  }
  const maior = [...m.rodadas].sort((a, b) => (b.pagamentos[b.vencedorId] ?? 0) - (a.pagamentos[a.vencedorId] ?? 0))[0]
  const comSaldo = m.jogadores.filter((j) => (s.get(j.id) ?? 0) !== 0 || m.rodadas.some((r) => r.jogadores.includes(j.id)))
  return {
    codigo: m.codigo,
    nome: m.nome,
    data: m.encerradaEm ?? Date.now(),
    maos: m.rodadas.length,
    saldos: comSaldo.map((j) => ({ nome: j.nome, avatar: j.avatar, centavos: s.get(j.id) ?? 0 })).sort((a, b) => b.centavos - a.centavos),
    acertos: acertos(m),
    maiorMao: maior ? { nome: nomeDe(m, maior.vencedorId), centavos: maior.pagamentos[maior.vencedorId] ?? 0, numero: maior.numero } : null,
    maisBateu: conta((r) => r.vencedorId),
    maisComprouEscuro: conta((r) => r.compradorId),
    maisDobrou: conta((r) => r.dobrouId),
  }
}

// ====================================================================== mão

const ativos = (m: Mesa) => m.jogadores.filter((j) => !j.saiu && j.sentado)

/** Próximo da lista `ids` depois de `id`, seguindo a ordem dos lugares na mesa. */
function seguinteNaMesa(m: Mesa, id: string, ids: string[]): string | null {
  const lugares = m.jogadores.map((j) => j.id)
  const i = lugares.indexOf(id)
  for (let p = 1; p <= lugares.length; p += 1) {
    const c = lugares[(i + p) % lugares.length]
    if (ids.includes(c) && c !== id) return c
  }
  return null
}

/** Ordena `ids` pelos lugares da mesa, começando em `primeiro`. */
function ordemDesde(m: Mesa, primeiro: string, ids: string[]): string[] {
  const lugares = m.jogadores.map((j) => j.id).filter((id) => ids.includes(id))
  const i = Math.max(0, lugares.indexOf(primeiro))
  return [...lugares.slice(i), ...lugares.slice(0, i)]
}

function presente(j: Jogador, agora: number) {
  return j.conectado || agora - j.vistoEm < AUSENTE_MS
}

function novaMao(m: Mesa, agora: number, aleatorio: () => number): Evento[] {
  const participantes = ativos(m).filter((j) => presente(j, agora)).map((j) => j.id)
  if (participantes.length < 2) falha('São necessários pelo menos 2 jogadores conectados e sentados.')
  let abre = m.proximoAbreId
  if (!abre || !m.jogadores.some((j) => j.id === abre && !j.saiu)) {
    abre = participantes[Math.floor(aleatorio() * participantes.length)]
    anotar(m, agora, `🎲 Sorteio: ${nomeDe(m, abre)} abre a primeira mão.`)
  }
  if (!participantes.includes(abre)) abre = seguinteNaMesa(m, abre, participantes) ?? participantes[0]
  m.maoNumero += 1
  m.mao = {
    numero: m.maoNumero, fase: 'valor', abreId: abre, proximoId: seguinteNaMesa(m, abre, participantes), participantes,
    valorInicial: null, valor: 0, compradorId: null, dobrouId: null, recusaramEscuro: [], decisoes: {},
    prazo: agora + m.opcoes.tempoDecisao * 1000,
    ordem: [], vez: 0, etapa: 'comprar', monte: [], lixo: [], maos: {}, proibida: null, comprada: null, reivindicacao: null, embaralhadas: 0, perdedoresAusentes: [], castigados: [],
    vencedorId: null, via: null, jogosVencedor: null, cartaBatida: null, pagamentos: {}, motivoFim: '', ultimaAcao: agora,
  }
  anotar(m, agora, `Mão ${m.maoNumero}: ${nomeDe(m, abre)} abre e escolhe o valor no escuro.`)
  return []
}

/** Quem pode comprar no escuro (antes de ver as cartas). */
function podeEscuro(mao: Mao) {
  return mao.participantes.filter((id) => id !== mao.abreId && id !== mao.proximoId)
}

function definirValor(m: Mesa, mao: Mao, centavos: number, agora: number) {
  mao.valorInicial = centavos
  mao.valor = centavos
  m.ultimoValor = centavos
  anotar(m, agora, `${nomeDe(m, mao.abreId)} pôs o jogo para ${fichas(centavos)}.`)
  if (podeEscuro(mao).length) {
    mao.fase = 'escuro'
    mao.prazo = agora + m.opcoes.tempoEscuro * 1000
  } else distribuir(m, mao, agora)
}

function comprarEscuro(m: Mesa, mao: Mao, id: string, agora: number): Evento[] {
  if (mao.valor * 2 > VALOR_MAXIMO) falha('Passaria do valor máximo da mesa.')
  mao.compradorId = id
  mao.valor *= 2
  anotar(m, agora, `🌑 ${nomeDe(m, id)} comprou no escuro: o jogo vai para ${fichas(mao.valor)}. ${nomeDe(m, id)} joga primeiro.`)
  distribuir(m, mao, agora)
  return [{ tipo: 'comprou-escuro', jogadorId: id, valor: mao.valor }]
}

function distribuir(m: Mesa, mao: Mao, agora: number) {
  const cartas = embaralhar(baralhos())
  for (const id of mao.participantes) mao.maos[id] = cartas.splice(0, 9)
  mao.lixo = [cartas.shift()!]
  mao.monte = cartas
  if (mao.compradorId) mao.decisoes[mao.compradorId] = 'jogar'
  if (mao.proximoId) {
    mao.fase = 'dobrar'
    mao.prazo = agora + m.opcoes.tempoDecisao * 1000
  } else abrirDecisoes(m, mao, agora)
}

/** Quem ainda precisa dizer se joga ou fica fora. */
function faltamDecidir(mao: Mao) {
  return mao.participantes.filter((id) => !mao.decisoes[id])
}

function abrirDecisoes(m: Mesa, mao: Mao, agora: number) {
  // Quem abriu só decide se o valor subiu; senão, joga.
  if (mao.valor === mao.valorInicial) mao.decisoes[mao.abreId] = 'jogar'
  mao.fase = 'decidir'
  mao.prazo = agora + m.opcoes.tempoDecisao * 1000
  if (!faltamDecidir(mao).length) comecarJogo(m, mao, agora)
}

function comecarJogo(m: Mesa, mao: Mao, agora: number): Evento[] {
  const jogando = mao.participantes.filter((id) => mao.decisoes[id] === 'jogar')
  if (jogando.length < 2) {
    if (jogando.length === 1) {
      const sozinho = jogando[0]
      const multas = mao.participantes.filter((id) => id === mao.abreId && mao.decisoes[id] === 'fora' && mao.valor > (mao.valorInicial ?? 0))
      if (multas.length) return terminar(m, mao, agora, sozinho, 'sozinho')
    }
    anularMao(m, mao, agora, 'Todo mundo saiu: a mão não teve jogo. Ninguém ganhou nem perdeu.')
    return [{ tipo: 'mao-anulada', motivo: 'Todos saíram.' }]
  }
  // Quem compra no escuro joga primeiro; senão quem abriu (se ficou); senão o próximo depois dele.
  let primeiro = mao.compradorId
  if (!primeiro) primeiro = jogando.includes(mao.abreId) ? mao.abreId : seguinteNaMesa(m, mao.abreId, jogando)
  mao.ordem = ordemDesde(m, primeiro!, jogando)
  mao.vez = 0
  mao.etapa = 'comprar'
  mao.fase = 'jogo'
  mao.prazo = prazoDaVez(m, mao, agora)
  // As cartas de quem ficou fora voltam para o fundo do monte.
  for (const id of mao.participantes) if (!jogando.includes(id)) { mao.monte.push(...(mao.maos[id] ?? [])); delete mao.maos[id] }
  anotar(m, agora, `Valendo ${fichas(mao.valor)} com ${jogando.length} jogadores. ${nomeDe(m, mao.ordem[0])} começa.`)
  return [{ tipo: 'sua-vez', jogadorId: mao.ordem[0] }]
}

function prazoDaVez(m: Mesa, mao: Mao, agora: number) {
  const id = mao.ordem[mao.vez]
  const j = m.jogadores.find((x) => x.id === id)
  // Quem está sem internet tem menos tempo: o app joga por ele mais rápido.
  return agora + (j && !j.conectado ? Math.min(12, m.opcoes.tempoJogada) : m.opcoes.tempoJogada) * 1000
}

function anularMao(m: Mesa, mao: Mao, agora: number, motivo: string) {
  mao.fase = 'fim'
  mao.prazo = null
  mao.vencedorId = null
  mao.motivoFim = motivo
  mao.pagamentos = {}
  anotar(m, agora, `Mão ${mao.numero}: ${motivo}`)
  passarAbertura(m, mao)
}

function passarAbertura(m: Mesa, mao: Mao) {
  const sentados = ativos(m).map((j) => j.id)
  m.proximoAbreId = seguinteNaMesa(m, mao.abreId, sentados) ?? sentados[0] ?? null
}

function terminar(m: Mesa, mao: Mao, agora: number, vencedor: string, via: 'propria' | 'lixo' | 'sozinho', jogos?: Carta[][], carta?: Carta): Evento[] {
  const jogando = mao.participantes.filter((id) => mao.decisoes[id] === 'jogar')
  const multas = mao.decisoes[mao.abreId] === 'fora' && mao.valor > (mao.valorInicial ?? 0) ? [mao.abreId] : []
  const pag: Record<string, Centavos> = {}
  let total = 0
  for (const id of jogando) if (id !== vencedor) { pag[id] = -mao.valor; total += mao.valor }
  for (const id of multas) { pag[id] = -(mao.valorInicial ?? 0); total += mao.valorInicial ?? 0 }
  pag[vencedor] = total
  mao.fase = 'fim'
  mao.prazo = null
  mao.vencedorId = vencedor
  mao.via = via === 'sozinho' ? null : via
  mao.jogosVencedor = jogos ?? null
  mao.cartaBatida = carta ?? null
  mao.pagamentos = pag
  mao.reivindicacao = null
  m.rodadas.push({
    numero: mao.numero, abreId: mao.abreId, valorInicial: mao.valorInicial ?? 0, valor: mao.valor, compradorId: mao.compradorId, dobrouId: mao.dobrouId,
    jogadores: jogando, fora: mao.participantes.filter((id) => mao.decisoes[id] === 'fora'), multas, vencedorId: vencedor, via, pagamentos: pag, em: agora,
  })
  const como = via === 'lixo' && carta ? ` com o ${nomeCarta(carta)} do lixo` : via === 'sozinho' ? ' (ficou sozinho na mão)' : ''
  mao.motivoFim = `${nomeDe(m, vencedor)} bateu${como} e leva ${fichas(total)}.`
  anotar(m, agora, `🏆 Mão ${mao.numero}: ${mao.motivoFim}`)
  passarAbertura(m, mao)
  return [{ tipo: 'bateu', jogadorId: vencedor, via: via === 'lixo' ? 'lixo' : 'propria', ganho: total }]
}

// ---------------------------------------------------------------------- jogo (comprar, descartar, bater)

function tirarDoMonte(mao: Mao): Carta | null {
  if (!mao.monte.length) {
    if (mao.lixo.length <= 1) return null
    const topo = mao.lixo[mao.lixo.length - 1]
    mao.monte = embaralhar(mao.lixo.slice(0, -1))
    mao.lixo = [topo]
    mao.embaralhadas += 1
  }
  return mao.monte.shift() ?? null
}

function comprar(m: Mesa, mao: Mao, id: string, de: 'monte' | 'lixo', agora: number): Evento[] {
  const eventos: Evento[] = []
  const antes = mao.embaralhadas
  if (de === 'lixo') {
    const topo = mao.lixo.pop()
    if (!topo) falha('O lixo está vazio.')
    mao.maos[id].push(topo!)
    mao.proibida = topo!.id
    mao.comprada = topo!.id
    anotar(m, agora, `${nomeDe(m, id)} pegou ${nomeCarta(topo!)} do lixo.`)
  } else {
    const c = tirarDoMonte(mao)
    if (!c) {
      anularMao(m, mao, agora, 'Acabaram as cartas e ninguém bateu. Ninguém ganhou nem perdeu.')
      return [{ tipo: 'mao-anulada', motivo: 'Acabaram as cartas.' }]
    }
    mao.maos[id].push(c)
    mao.proibida = null
    mao.comprada = c.id
    if (mao.embaralhadas > antes) eventos.push({ tipo: 'embaralhou' })
  }
  mao.etapa = 'descartar'
  mao.ultimaAcao = agora
  return eventos
}

function descartar(m: Mesa, mao: Mao, id: string, cartaId: string, agora: number): Evento[] {
  const mao10 = mao.maos[id]
  const carta = mao10.find((c) => c.id === cartaId) ?? falha('Escolha uma carta da sua mão.')
  if (carta.id === mao.proibida) falha('A carta que veio do lixo não pode voltar para o lixo agora.')
  mao.maos[id] = mao10.filter((c) => c.id !== cartaId)
  mao.lixo.push(carta)
  mao.proibida = null
  mao.comprada = null
  mao.ultimaAcao = agora
  // Agora qualquer um pode bater com essa carta (prioridade: quem vem depois na vez).
  const ordemBater: string[] = []
  const i = mao.ordem.indexOf(id)
  for (let p = 1; p < mao.ordem.length; p += 1) ordemBater.push(mao.ordem[(i + p) % mao.ordem.length])
  mao.reivindicacao = { carta, de: id, ordem: ordemBater, pedidos: [], prazo: agora + m.opcoes.tempoBater * 1000 }
  mao.etapa = 'reivindicar'
  mao.vez = (i + 1) % mao.ordem.length
  mao.prazo = mao.reivindicacao.prazo
  return []
}

/** Fecha a janela de bater com o descarte: o primeiro na ordem que pediu e consegue bater, bate. */
function resolverReivindicacao(m: Mesa, mao: Mao, agora: number): Evento[] | null {
  const r = mao.reivindicacao
  if (!r) return null
  mao.reivindicacao = null
  for (const id of r.ordem) {
    if (!r.pedidos.includes(id)) continue
    const b = bateCom(mao.maos[id], r.carta)
    if (!b) continue
    mao.lixo.pop()
    mao.maos[id] = [...mao.maos[id], r.carta].filter((c) => c.id !== b.descarte.id)
    mao.lixo.push(b.descarte)
    return terminar(m, mao, agora, id, 'lixo', b.jogos, r.carta)
  }
  mao.etapa = 'comprar'
  mao.prazo = prazoDaVez(m, mao, agora)
  return [{ tipo: 'sua-vez', jogadorId: mao.ordem[mao.vez] }]
}

const semDicas = (m: Mesa) => m.opcoes.dicas === false
const castigos = (mao: Mao) => (mao.castigados ??= [])

/** Sala sem dicas: tocou em bater sem ter jogo. Não perde a vez, mas fica de castigo nesta mão. */
function errouBatida(m: Mesa, mao: Mao, id: string, agora: number): Evento[] {
  if (!castigos(mao).includes(id)) castigos(mao).push(id)
  anotar(m, agora, `🙊 ${nomeDe(m, id)} tocou em bater sem ter jogo! Nesta mão, só pode bater com carta do monte.`)
  return [{ tipo: 'errou-batida', jogadorId: id }]
}

function bater(m: Mesa, mao: Mao, id: string, agora: number): Evento[] {
  if (castigos(mao).includes(id) && mao.proibida) falha('Você errou uma batida nesta mão: agora só pode bater com carta que comprou do monte.')
  const b = descarteParaBater(mao.maos[id], mao.proibida ?? undefined)
  if (!b) return semDicas(m) ? errouBatida(m, mao, id, agora) : falha('Ainda não dá para bater: precisa de 3 jogos de 3 cartas.')
  mao.maos[id] = mao.maos[id].filter((c) => c.id !== b.descarte.id)
  mao.lixo.push(b.descarte)
  return terminar(m, mao, agora, id, 'propria', b.jogos)
}

/** O app joga por quem demorou: compra do monte e descarta a carta comprada (ou bate, se já der). */
function jogadaAutomatica(m: Mesa, mao: Mao, agora: number): Evento[] {
  const id = mao.ordem[mao.vez]
  const eventos: Evento[] = []
  if (mao.etapa === 'comprar') {
    eventos.push(...comprar(m, mao, id, 'monte', agora))
    if (mao.fase !== 'jogo') return eventos
  }
  // Na sala sem dicas o app não bate por ninguém: quem não viu o jogo, perdeu.
  if (!semDicas(m) && descarteParaBater(mao.maos[id], mao.proibida ?? undefined)) return [...eventos, ...bater(m, mao, id, agora)]
  const cartaId = mao.comprada && mao.comprada !== mao.proibida ? mao.comprada : melhorDescarte(mao.maos[id], mao.proibida ?? undefined).id
  anotar(m, agora, `⏱️ Acabou o tempo de ${nomeDe(m, id)}: o app jogou por ele.`)
  return [...eventos, ...descartar(m, mao, id, cartaId, agora)]
}

/** Tira alguém da mão em andamento (foi expulso). Se estava jogando, paga como perdedor. */
function tirarDaMao(m: Mesa, mao: Mao, id: string, agora: number): Evento[] {
  if (!mao.participantes.includes(id) || mao.fase === 'fim') return []
  if (mao.fase === 'jogo') {
    if (!mao.ordem.includes(id)) return []
    const eraVez = mao.ordem[mao.vez] === id
    mao.monte.push(...(mao.maos[id] ?? []))
    delete mao.maos[id]
    mao.perdedoresAusentes.push(id)
    const i = mao.ordem.indexOf(id)
    mao.ordem.splice(i, 1)
    if (mao.reivindicacao) mao.reivindicacao.ordem = mao.reivindicacao.ordem.filter((x) => x !== id)
    if (mao.vez > i || mao.vez >= mao.ordem.length) mao.vez = mao.vez > i ? mao.vez - 1 : 0
    if (mao.ordem.length === 1) return terminar(m, mao, agora, mao.ordem[0], 'sozinho')
    if (eraVez && mao.etapa !== 'reivindicar') { mao.etapa = 'comprar'; mao.proibida = null; mao.comprada = null; mao.prazo = prazoDaVez(m, mao, agora) }
    return []
  }
  // Antes de começar o jogo: se era quem abriu, quem comprou no escuro ou quem dobrou, a mão é cancelada;
  // senão a pessoa só sai da mão.
  if (id === mao.abreId || id === mao.compradorId || id === mao.dobrouId || mao.participantes.length <= 2) {
    anularMao(m, mao, agora, `A mão foi cancelada porque ${nomeDe(m, id)} saiu da mesa.`)
    return [{ tipo: 'mao-anulada', motivo: 'Jogador saiu.' }]
  }
  mao.participantes = mao.participantes.filter((x) => x !== id)
  if (mao.maos[id]) { mao.monte.push(...mao.maos[id]); delete mao.maos[id] }
  delete mao.decisoes[id]
  mao.recusaramEscuro = mao.recusaramEscuro.filter((x) => x !== id)
  if (id === mao.proximoId) {
    mao.proximoId = null
    if (mao.fase === 'dobrar') { abrirDecisoes(m, mao, agora); return (mao.fase as Fase) === 'jogo' ? [{ tipo: 'sua-vez', jogadorId: mao.ordem[0] }] : [] }
  }
  if (mao.fase === 'escuro' && podeEscuro(mao).every((x) => mao.recusaramEscuro.includes(x))) distribuir(m, mao, agora)
  else if (mao.fase === 'decidir' && !faltamDecidir(mao).length) return comecarJogo(m, mao, agora)
  return []
}

// ====================================================================== ações

export function acao(m: Mesa, quem: string, a: Acao, agora: number, aleatorio: () => number = Math.random): Evento[] {
  const eu = jogador(m, quem)
  if (eu.saiu) falha('Você foi tirado desta mesa.')
  const anfitriao = m.anfitriaoId === quem
  const so = (cond: boolean, msg: string) => { if (!cond) falha(msg) }
  eu.vistoEm = agora
  if (m.encerrada && a.tipo !== 'avatar') falha('Essa mesa já foi encerrada.')
  const mao = m.mao
  const emJogo = (fase: Fase) => { so(Boolean(mao && mao.fase === fase), 'Agora não é hora disso.') ; return mao! }

  switch (a.tipo) {
    case 'nova-mao': {
      so(!mao || mao.fase === 'fim', 'A mão atual ainda não terminou.')
      const proximo = m.proximoAbreId
      so(anfitriao || (Boolean(proximo) && proximo === quem), 'Quem começa a mão é o anfitrião ou quem vai abrir.')
      return novaMao(m, agora, aleatorio)
    }
    case 'cancelar-mao': {
      so(anfitriao, 'Só o anfitrião pode cancelar a mão.')
      so(Boolean(mao && mao.fase !== 'fim'), 'Não tem mão em andamento.')
      anularMao(m, mao!, agora, `O anfitrião cancelou a mão. Ninguém ganhou nem perdeu.`)
      return [{ tipo: 'mao-anulada', motivo: 'Cancelada pelo anfitrião.' }]
    }
    case 'valor': {
      const h = emJogo('valor')
      so(h.abreId === quem, 'Só quem abre escolhe o valor.')
      const c = Math.round(Number(a.centavos))
      so(Number.isFinite(c) && c >= 1 && c <= VALOR_MAXIMO, 'Escolha um valor válido.')
      definirValor(m, h, c, agora)
      return []
    }
    case 'escuro': {
      const h = emJogo('escuro')
      so(podeEscuro(h).includes(quem), quem === h.proximoId ? 'Você é o próximo depois de quem abriu: você pode dobrar depois de olhar as cartas.' : 'Você não pode comprar no escuro nesta mão.')
      so(!h.compradorId, 'Alguém já comprou no escuro.')
      return comprarEscuro(m, h, quem, agora)
    }
    case 'nao-escuro': {
      const h = emJogo('escuro')
      so(podeEscuro(h).includes(quem), 'Você não pode comprar no escuro nesta mão.')
      if (!h.recusaramEscuro.includes(quem)) h.recusaramEscuro.push(quem)
      if (podeEscuro(h).every((id) => h.recusaramEscuro.includes(id))) distribuir(m, h, agora)
      return []
    }
    case 'dobrar':
    case 'jogar':
    case 'fora': {
      so(Boolean(mao && (mao.fase === 'dobrar' || mao.fase === 'decidir')), 'Agora não é hora disso.')
      const h = mao!
      so(h.participantes.includes(quem), 'Você não está nesta mão.')
      if (h.fase === 'dobrar') {
        so(quem === h.proximoId, `Espere ${nomeDe(m, h.proximoId)} decidir se dobra.`)
        if (a.tipo === 'dobrar') {
          so(h.valor * 2 <= VALOR_MAXIMO, 'Passaria do valor máximo da mesa.')
          h.valor *= 2
          h.dobrouId = quem
          h.decisoes[quem] = 'jogar'
          anotar(m, agora, `✌️ ${eu.nome} dobrou: o jogo vai para ${fichas(h.valor)}.`)
          abrirDecisoes(m, h, agora)
          return (h.fase as Fase) === 'jogo' ? [{ tipo: 'dobrou', jogadorId: quem, valor: h.valor }, { tipo: 'sua-vez', jogadorId: h.ordem[0] }] : [{ tipo: 'dobrou', jogadorId: quem, valor: h.valor }]
        }
        h.decisoes[quem] = a.tipo === 'jogar' ? 'jogar' : 'fora'
        if (a.tipo === 'fora') anotar(m, agora, `${eu.nome} ficou fora desta mão.`)
        abrirDecisoes(m, h, agora)
        return (h.fase as Fase) === 'jogo' ? [{ tipo: 'sua-vez', jogadorId: h.ordem[0] }] : []
      }
      so(a.tipo !== 'dobrar', 'Só o jogador logo depois de quem abriu pode dobrar, e só antes dos outros decidirem.')
      so(!h.decisoes[quem], quem === h.compradorId ? 'Quem comprou no escuro tem que jogar.' : quem === h.dobrouId ? 'Quem dobrou tem que jogar.' : quem === h.abreId ? 'Quem abre joga a mão (só pode sair se o valor subir).' : 'Você já decidiu.')
      h.decisoes[quem] = a.tipo === 'jogar' ? 'jogar' : 'fora'
      if (a.tipo === 'fora') anotar(m, agora, quem === h.abreId ? `${eu.nome} saiu e perde ${fichas(h.valorInicial ?? 0)} (o valor que ele pôs) para quem bater.` : `${eu.nome} ficou fora desta mão.`)
      if (!faltamDecidir(h).length) return comecarJogo(m, h, agora)
      return []
    }
    case 'comprar': {
      const h = emJogo('jogo')
      so(h.ordem[h.vez] === quem, `Não é sua vez. Vez de ${nomeDe(m, h.ordem[h.vez])}.`)
      so(a.de === 'monte' || a.de === 'lixo', 'Compre do monte ou do lixo.')
      const eventos: Evento[] = []
      if (h.etapa === 'reivindicar') {
        // Quem é o próximo pode comprar sem esperar; os pedidos para bater feitos antes valem primeiro.
        const r = resolverReivindicacao(m, h, agora)
        if (h.fase !== 'jogo') return r ?? []
      }
      so(h.etapa === 'comprar', 'Você já comprou: agora descarte uma carta ou bata.')
      eventos.push(...comprar(m, h, quem, a.de, agora))
      if (h.fase === 'jogo') h.prazo = prazoDaVez(m, h, agora)
      return eventos
    }
    case 'descartar': {
      const h = emJogo('jogo')
      so(typeof a.cartaId === 'string', 'Escolha uma carta da sua mão.')
      so(h.ordem[h.vez] === quem && h.etapa === 'descartar', 'Primeiro compre uma carta.')
      return descartar(m, h, quem, a.cartaId, agora)
    }
    case 'bater': {
      const h = emJogo('jogo')
      so(h.ordem[h.vez] === quem && h.etapa === 'descartar', 'Para bater, compre uma carta primeiro (ou use o lixo de outra pessoa).')
      return bater(m, h, quem, agora)
    }
    case 'bater-lixo': {
      const h = emJogo('jogo')
      const r = h.reivindicacao
      so(Boolean(r && h.etapa === 'reivindicar'), 'Não tem carta no lixo para bater agora.')
      // A pessoa tocou em "bater" numa carta que já saiu do lixo (outro descarte chegou no meio).
      so(!a.cartaId || a.cartaId === r!.carta.id, 'Essa carta já saiu do lixo. Veja a carta nova.')
      so(r!.de !== quem, 'Você não pode bater com a carta que você mesmo jogou fora.')
      so(h.ordem.includes(quem), 'Você não está jogando esta mão.')
      so(!castigos(h).includes(quem), 'Você errou uma batida nesta mão: agora só pode bater com carta que comprou do monte.')
      if (!bateCom(h.maos[quem], r!.carta)) return semDicas(m) ? errouBatida(m, h, quem, agora) : falha(`Com o ${nomeCarta(r!.carta)} ainda não dá para bater.`)
      if (!r!.pedidos.includes(quem)) r!.pedidos.push(quem)
      // O primeiro na ordem não precisa esperar ninguém; os outros esperam o fim da janela.
      if (r!.ordem[0] === quem) return resolverReivindicacao(m, h, agora) ?? []
      return []
    }
    case 'sentar':
    case 'levantar': {
      so(!mao || mao.fase === 'fim' || !mao.participantes.includes(quem), 'Espere a mão terminar.')
      if (a.tipo === 'sentar') so(ativos(m).length < MAX_JOGADORES, `A mesa já tem ${MAX_JOGADORES} jogadores.`)
      eu.sentado = a.tipo === 'sentar'
      anotar(m, agora, `${eu.nome} ${eu.sentado ? 'sentou para jogar' : 'levantou e está só assistindo'}.`)
      return []
    }
    case 'avatar': {
      so(typeof a.avatar === 'string' && AVATARES.includes(a.avatar), 'Avatar inválido.')
      eu.avatar = a.avatar
      return []
    }
    case 'expulsar': {
      so(anfitriao, 'Só o anfitrião pode tirar alguém da mesa.')
      so(typeof a.jogadorId === 'string', 'Escolha quem vai sair.')
      so(a.jogadorId !== quem, 'Você não pode tirar você mesmo.')
      const alvo = jogador(m, a.jogadorId)
      so(!alvo.saiu, 'Essa pessoa já saiu.')
      alvo.saiu = true
      alvo.sentado = false
      anotar(m, agora, `${alvo.nome} foi tirado da mesa pelo anfitrião.`)
      const ev = mao ? tirarDaMao(m, mao, alvo.id, agora) : []
      if (m.proximoAbreId === alvo.id) m.proximoAbreId = seguinteNaMesa(m, alvo.id, ativos(m).map((j) => j.id))
      return ev
    }
    case 'saldos-anteriores': {
      so(anfitriao, 'Só o anfitrião coloca os saldos da foto.')
      so(Array.isArray(a.saldos) && a.saldos.length > 0 && a.saldos.length <= 40, 'A foto não tem saldos válidos.')
      // Troca os saldos de foto anteriores (se colocou a foto errada, é só colocar a certa).
      m.ajustes = m.ajustes.filter((x) => x.origem !== 'foto')
      m.saldosPendentes = []
      let aplicados = 0
      for (const s of a.saldos) {
        if (!s || typeof s !== 'object') continue
        const nome = limparTexto(s.nome, 24)
        const c = Math.round(Number(s.centavos))
        if (!nome || !Number.isFinite(c) || Math.abs(c) > VALOR_MAXIMO * 100) continue
        const j = m.jogadores.find((x) => !x.saiu && normalizarNome(x.nome) === normalizarNome(nome))
        if (j) { m.ajustes.push({ jogadorId: j.id, centavos: c, motivo: 'Saldo da mesa anterior (foto)', origem: 'foto', em: agora }); aplicados += 1 }
        else m.saldosPendentes.push({ nome, centavos: c })
      }
      anotar(m, agora, `📷 Saldos da mesa anterior colocados: ${aplicados} já na mesa${m.saldosPendentes.length ? `, ${m.saldosPendentes.length} esperando entrar` : ''}.`)
      return []
    }
    case 'opcoes': {
      so(anfitriao, 'Só o anfitrião muda as opções.')
      so(Boolean(a.opcoes) && typeof a.opcoes === 'object', 'Opções inválidas.')
      if (a.opcoes.dicas !== undefined && a.opcoes.dicas !== m.opcoes.dicas) so(!mao || mao.fase === 'fim', 'Dá para trocar as dicas só entre uma mão e outra.')
      const jogosAntes = m.opcoes.jogos !== false
      m.opcoes = ajustarOpcoes({ ...m.opcoes, ...a.opcoes })
      if (a.opcoes.jogos !== undefined && m.opcoes.jogos !== jogosAntes) anotar(m, agora, a.opcoes.jogos ? '🃏 Jogos formados destacados na mão.' : '🃏 Jogos formados sem destaque (só as cartas).')
      if (a.opcoes.dicas !== undefined) anotar(m, agora, m.opcoes.dicas ? '💡 O anfitrião ligou as dicas.' : '🙈 O anfitrião desligou as dicas: jogo limpo, com blefe.')
      return []
    }
    case 'encerrar': {
      so(anfitriao, 'Só o anfitrião encerra a mesa.')
      so(!mao || mao.fase === 'fim', 'Termine ou cancele a mão antes de encerrar.')
      m.encerrada = true
      m.encerradaEm = agora
      anotar(m, agora, 'A mesa foi encerrada. Veja o resumo da noite.')
      return [{ tipo: 'encerrou' }]
    }
  }
  return falha('Ação desconhecida.')
}

// ====================================================================== relógio

/** Quando o servidor precisa acordar de novo (prazos). */
export function proximoPrazo(m: Mesa): number | null {
  const datas: number[] = []
  if (m.mao?.prazo) datas.push(m.mao.prazo)
  // Troca de anfitrião se ele sumir.
  const anf = m.jogadores.find((j) => j.id === m.anfitriaoId)
  if (anf && !anf.conectado && !m.encerrada) datas.push(anf.vistoEm + 120_000)
  return datas.length ? Math.min(...datas) : null
}

/** Faz o que venceu o prazo. Chamado pelo alarme do servidor. */
export function relogio(m: Mesa, agora: number): Evento[] {
  const eventos: Evento[] = []
  // Anfitrião sumiu há 2 min: o próximo conectado vira anfitrião.
  const anf = m.jogadores.find((j) => j.id === m.anfitriaoId)
  if (anf && !anf.conectado && agora - anf.vistoEm >= 120_000) {
    const novo = m.jogadores.find((j) => !j.saiu && j.conectado && j.id !== anf.id)
    if (novo) { m.anfitriaoId = novo.id; anotar(m, agora, `${novo.nome} agora é o anfitrião (o anterior ficou sem internet).`) }
  }
  for (let passo = 0; passo < 20; passo += 1) {
    const h = m.mao
    if (!h || !h.prazo || h.prazo > agora + 250) break
    switch (h.fase) {
      case 'valor':
        anotar(m, agora, `⏱️ ${nomeDe(m, h.abreId)} não escolheu a tempo: vale o último valor da mesa.`)
        definirValor(m, h, m.ultimoValor, agora)
        break
      case 'escuro':
        distribuir(m, h, agora)
        break
      case 'dobrar':
        if (h.proximoId && !h.decisoes[h.proximoId]) { h.decisoes[h.proximoId] = 'fora'; anotar(m, agora, `⏱️ ${nomeDe(m, h.proximoId)} não respondeu e ficou fora.`) }
        abrirDecisoes(m, h, agora)
        break
      case 'decidir': {
        const falta = faltamDecidir(h)
        for (const id of falta) h.decisoes[id] = id === h.abreId ? 'jogar' : 'fora'
        if (falta.length) anotar(m, agora, `⏱️ Acabou o tempo: ${falta.filter((id) => id !== h.abreId).map((id) => nomeDe(m, id)).join(', ') || 'ninguém'} ficou fora.`)
        eventos.push(...comecarJogo(m, h, agora))
        break
      }
      case 'jogo': {
        // Ninguém da mão conectado há 3 min: cancela para não ficar rodando sozinho.
        const algum = h.ordem.some((id) => { const j = m.jogadores.find((x) => x.id === id); return j && (j.conectado || agora - j.vistoEm < 180_000) })
        if (!algum) { anularMao(m, h, agora, 'Ninguém da mão estava conectado: a mão foi cancelada.'); eventos.push({ tipo: 'mao-anulada', motivo: 'Sem jogadores.' }); break }
        if (h.etapa === 'reivindicar') eventos.push(...(resolverReivindicacao(m, h, agora) ?? []))
        else eventos.push(...jogadaAutomatica(m, h, agora))
        break
      }
      default:
        h.prazo = null
    }
  }
  return eventos
}

// ====================================================================== o que cada celular vê

/** A mesa vista por um jogador: só as cartas DELE aparecem. */
export function visao(m: Mesa, quem: string | null, agora: number) {
  const s = saldos(m)
  const h = m.mao
  const minha = quem && h?.maos[quem] ? h.maos[quem] : null
  const verCartas = Boolean(minha && h && ['dobrar', 'decidir', 'jogo', 'fim'].includes(h.fase))
  const eu = m.jogadores.find((j) => j.id === quem) ?? null
  return {
    codigo: m.codigo,
    nome: m.nome,
    agora,
    anfitriaoId: m.anfitriaoId,
    temPin: Boolean(m.pinHash),
    opcoes: { ...OPCOES_PADRAO, ...m.opcoes },
    encerrada: m.encerrada,
    proximoAbreId: m.proximoAbreId,
    ultimoValor: m.ultimoValor,
    eu: eu ? { id: eu.id, nome: eu.nome, avatar: eu.avatar, sentado: eu.sentado, anfitriao: m.anfitriaoId === eu.id } : null,
    jogadores: m.jogadores.filter((j) => !j.saiu).map((j) => ({
      id: j.id, nome: j.nome, avatar: j.avatar, conectado: j.conectado, sentado: j.sentado, saldo: s.get(j.id) ?? 0,
      cartas: h && h.fase !== 'fim' && h.maos[j.id] && ['dobrar', 'decidir', 'jogo'].includes(h.fase) ? h.maos[j.id].length : null,
    })),
    mao: h && {
      numero: h.numero, fase: h.fase, abreId: h.abreId, proximoId: h.proximoId, participantes: h.participantes,
      valorInicial: h.valorInicial, valor: h.valor, compradorId: h.compradorId, dobrouId: h.dobrouId,
      podeEscuro: h.fase === 'escuro' ? podeEscuro(h).filter((id) => !h.recusaramEscuro.includes(id)) : [],
      decisoes: h.decisoes, faltamDecidir: h.fase === 'decidir' ? faltamDecidir(h) : h.fase === 'dobrar' && h.proximoId ? [h.proximoId] : [],
      prazo: h.prazo, ordem: h.ordem, vez: h.vez, daVez: h.fase === 'jogo' ? h.ordem[h.vez] : null, etapa: h.etapa,
      lixoTopo: h.lixo[h.lixo.length - 1] ?? null, lixoQtd: h.lixo.length, monteQtd: h.monte.length, embaralhadas: h.embaralhadas,
      reivindicacao: h.reivindicacao ? { carta: h.reivindicacao.carta, de: h.reivindicacao.de, prazo: h.reivindicacao.prazo, pediu: quem ? h.reivindicacao.pedidos.includes(quem) : false } : null,
      vencedorId: h.vencedorId, via: h.via, jogosVencedor: h.fase === 'fim' ? h.jogosVencedor : null, cartaBatida: h.cartaBatida,
      pagamentos: h.pagamentos, motivoFim: h.motivoFim, castigados: h.castigados ?? [],
    },
    minhasCartas: verCartas ? minha : null,
    proibida: h && quem && h.ordem[h.vez] === quem ? h.proibida : null,
    comprada: h && quem && h.ordem[h.vez] === quem ? h.comprada : null,
    saldosPendentes: m.saldosPendentes,
    ajustes: m.ajustes.map((a) => ({ nome: nomeDe(m, a.jogadorId), centavos: a.centavos, motivo: a.motivo })),
    rodadas: m.rodadas.slice(-30).map((r) => ({ numero: r.numero, vencedor: nomeDe(m, r.vencedorId), valor: r.valor, ganho: r.pagamentos[r.vencedorId] ?? 0, jogadores: r.jogadores.length, comprador: r.compradorId ? nomeDe(m, r.compradorId) : null, dobrou: r.dobrouId ? nomeDe(m, r.dobrouId) : null })),
    log: m.log.slice(-40),
    resumo: m.encerrada ? resumo(m) : null,
  }
}

export type Visao = ReturnType<typeof visao>

/** Confere se a mesa continua certa (usado nos testes): soma dos saldos é zero e nenhuma carta some. */
export function conferir(m: Mesa): string[] {
  const erros: string[] = []
  const somaRodadas = m.rodadas.reduce((t, r) => t + Object.values(r.pagamentos).reduce((a, b) => a + b, 0), 0)
  if (somaRodadas !== 0) erros.push(`soma das rodadas = ${somaRodadas}`)
  const h = m.mao
  if (h && Object.keys(h.maos).length) {
    const todas = [...h.monte, ...h.lixo, ...Object.values(h.maos).flat()]
    if (todas.length !== 104) erros.push(`cartas na mesa = ${todas.length}`)
    if (new Set(todas.map((c) => c.id)).size !== todas.length) erros.push('carta repetida')
    if (h.fase === 'jogo') for (const id of h.ordem) {
      const n = h.maos[id]?.length ?? 0
      const esperado = h.ordem[h.vez] === id && h.etapa === 'descartar' ? 10 : 9
      if (n !== esperado) erros.push(`${id} tem ${n} cartas`)
    }
  }
  return erros
}

export { acharBatida }
