// Cartas do Pif: 2 baralhos sem coringa (104 cartas), 9 cartas por jogador.
// Jogo = 3 cartas: trinca (mesmo valor, 3 naipes diferentes) ou sequência
// (mesmo naipe, valores seguidos; o Ás vale antes do 2 e depois do K, mas K-A-2 não vale).
// Bate quem tiver as 9 cartas formando 3 jogos (as regras são as mesmas do modo treino do app).

export type Naipe = 'E' | 'C' | 'O' | 'P' // espadas, copas, ouros, paus
export type Carta = { id: string; valor: number; naipe: Naipe }

export const NAIPES: Naipe[] = ['E', 'C', 'O', 'P']
export const SIMBOLO: Record<Naipe, string> = { E: '♠', C: '♥', O: '♦', P: '♣' }
export const vermelha = (c: Carta) => c.naipe === 'C' || c.naipe === 'O'
export const nomeValor = (v: number) => (v === 1 ? 'A' : v === 11 ? 'J' : v === 12 ? 'Q' : v === 13 ? 'K' : String(v))
export const nomeCarta = (c: Carta) => `${nomeValor(c.valor)}${SIMBOLO[c.naipe]}`

/** Os 2 baralhos, em ordem. */
export function baralhos(): Carta[] {
  const cartas: Carta[] = []
  for (const b of [0, 1]) for (const naipe of NAIPES) for (let valor = 1; valor <= 13; valor += 1) cartas.push({ id: `${b}${naipe}${valor}`, valor, naipe })
  return cartas
}

/** Número aleatório seguro entre 0 (inclusive) e 1. */
export function aleatorioSeguro(): number {
  const b = new Uint32Array(1)
  crypto.getRandomValues(b)
  return b[0] / 2 ** 32
}

/** Embaralha (Fisher-Yates). */
export function embaralhar<T>(itens: T[], aleatorio: () => number = aleatorioSeguro): T[] {
  const c = [...itens]
  for (let i = c.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c
}

export function ehTrinca(c: Carta[]) {
  return c.length === 3 && c.every((x) => x.valor === c[0].valor) && new Set(c.map((x) => x.naipe)).size === 3
}

export function ehSequencia(c: Carta[]) {
  if (c.length !== 3 || !c.every((x) => x.naipe === c[0].naipe)) return false
  const v = c.map((x) => x.valor).sort((a, b) => a - b)
  if (v[1] === v[0] + 1 && v[2] === v[1] + 1) return true
  return v[0] === 1 && v[1] === 12 && v[2] === 13 // Q-K-A
}

export const ehJogo = (c: Carta[]) => ehTrinca(c) || ehSequencia(c)

/** Divide 9 cartas em 3 jogos, se der. */
export function acharBatida(mao: Carta[]): Carta[][] | null {
  if (mao.length !== 9) return null
  const busca = (resto: Carta[], achados: Carta[][]): Carta[][] | null => {
    if (!resto.length) return achados
    const [primeira, ...outras] = resto
    for (let i = 0; i < outras.length; i += 1) {
      for (let j = i + 1; j < outras.length; j += 1) {
        const tres = [primeira, outras[i], outras[j]]
        if (ehJogo(tres)) {
          const r = busca(outras.filter((_, k) => k !== i && k !== j), [...achados, tres])
          if (r) return r
        }
      }
    }
    return null
  }
  return busca(mao, [])
}

/** Com 10 cartas: qual descartar para bater (ou null). `proibida` = carta que não pode ir para o lixo. */
export function descarteParaBater(mao: Carta[], proibida?: string): { descarte: Carta; jogos: Carta[][] } | null {
  for (const c of mao) {
    if (c.id === proibida) continue
    const jogos = acharBatida(mao.filter((x) => x.id !== c.id))
    if (jogos) return { descarte: c, jogos }
  }
  return null
}

/** Com 9 cartas: bate pegando esta carta do lixo? (a carta pega não pode ser a descartada) */
export function bateCom(mao9: Carta[], carta: Carta): { descarte: Carta; jogos: Carta[][] } | null {
  if (mao9.length !== 9) return null
  return descarteParaBater([...mao9, carta], carta.id)
}

// ---------- jogada automática (quando acaba o tempo) ----------

export function quaseJogo(a: Carta, b: Carta) {
  if (a.valor === b.valor) return a.naipe !== b.naipe
  if (a.naipe !== b.naipe) return false
  const lo = Math.min(a.valor, b.valor)
  const hi = Math.max(a.valor, b.valor)
  return hi - lo <= 2 || (lo === 1 && hi >= 12)
}

/** Nota simples da mão: jogos prontos valem muito, pares que quase viram jogo valem um pouco. */
export function notaDaMao(mao: Carta[]): number {
  let melhor = 0
  let usadas = new Set<string>()
  const busca = (resto: Carta[], n: number, us: Set<string>) => {
    if (n > melhor) { melhor = n; usadas = us }
    if (melhor === 3) return
    for (let a = 0; a < resto.length; a += 1) for (let b = a + 1; b < resto.length; b += 1) for (let c = b + 1; c < resto.length; c += 1) {
      const t = [resto[a], resto[b], resto[c]]
      if (!ehJogo(t)) continue
      busca(resto.filter((_, i) => i > a && i !== b && i !== c), n + 1, new Set([...us, ...t.map((x) => x.id)]))
    }
  }
  busca(mao, 0, new Set())
  const soltas = mao.filter((c) => !usadas.has(c.id))
  let pares = 0
  for (let i = 0; i < soltas.length; i += 1) for (let j = i + 1; j < soltas.length; j += 1) if (quaseJogo(soltas[i], soltas[j])) pares += 1
  return melhor * 100 + Math.min(pares, 6) * 10
}

/** Melhor carta para jogar fora (a que deixa a mão com a maior nota). */
export function melhorDescarte(mao: Carta[], proibida?: string): Carta {
  let melhor = mao.find((c) => c.id !== proibida) ?? mao[0]
  let nota = -Infinity
  for (const c of mao) {
    if (c.id === proibida) continue
    const n = notaDaMao(mao.filter((x) => x.id !== c.id))
    if (n > nota || (n === nota && c.valor > melhor.valor)) { melhor = c; nota = n }
  }
  return melhor
}

const ordemSeq = (g: Carta[], c: Carta) => (c.valor === 1 && g.some((x) => x.valor === 13) ? 14 : c.valor)

/** Organiza a mão: jogos prontos primeiro, depois pares que quase viram jogo, depois as soltas. */
/** Os jogos de 3 cartas já prontos na mão (o máximo possível, sem repetir carta). */
export function jogosFormados(mao: Carta[]): Carta[][] {
  let melhor: Carta[][] = []
  const busca = (resto: Carta[], achados: Carta[][]) => {
    if (achados.length > melhor.length) melhor = achados
    if (melhor.length === 3) return
    for (let a = 0; a < resto.length; a += 1) for (let b = a + 1; b < resto.length; b += 1) for (let c = b + 1; c < resto.length; c += 1) {
      const t = [resto[a], resto[b], resto[c]]
      if (ehJogo(t)) busca(resto.filter((_, i) => i > a && i !== b && i !== c), [...achados, t])
      if (melhor.length === 3) return
    }
  }
  busca(mao, [])
  return melhor
}

export function organizar(mao: Carta[], modo: 'jogos' | 'naipe' | 'numero'): Carta[] {
  const ordemNaipe: Record<Naipe, number> = { E: 0, C: 1, P: 2, O: 3 }
  const porNaipe = (l: Carta[]) => [...l].sort((a, b) => ordemNaipe[a.naipe] - ordemNaipe[b.naipe] || a.valor - b.valor)
  if (modo === 'naipe') return porNaipe(mao)
  if (modo === 'numero') return [...mao].sort((a, b) => a.valor - b.valor || ordemNaipe[a.naipe] - ordemNaipe[b.naipe])
  const melhor = jogosFormados(mao)
  const usadas = new Set(melhor.flat().map((c) => c.id))
  let soltas = porNaipe(mao.filter((c) => !usadas.has(c.id)))
  const pares: Carta[] = []
  for (let i = 0; i < soltas.length; i += 1) {
    const j = soltas.findIndex((o, k) => k > i && quaseJogo(soltas[i], o))
    if (j > 0) { pares.push(soltas[i], soltas[j]); soltas = soltas.filter((_, k) => k !== i && k !== j); i -= 1 }
  }
  return [...melhor.flatMap((g) => (ehTrinca(g) ? porNaipe(g) : [...g].sort((a, b) => ordemSeq(g, a) - ordemSeq(g, b)))), ...pares, ...soltas]
}
