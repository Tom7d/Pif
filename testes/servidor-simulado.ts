// Partida completa contra o servidor de verdade (rodando com `wrangler dev`), com vários jogadores simulados.
// Uso: SERVIDOR=http://127.0.0.1:8787 node --experimental-strip-types testes/servidor-simulado.ts
import { bateCom, descarteParaBater, melhorDescarte, type Carta } from '../compartilhado/cartas.ts'
import type { Visao } from '../compartilhado/mesa.ts'

const BASE = process.env.SERVIDOR ?? 'http://127.0.0.1:8787'
const WS = BASE.replace(/^http/, 'ws')
const MAOS = Number(process.env.MAOS ?? 12)
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
let falhas = 0
const ok = (cond: unknown, msg: string) => { if (!cond) { falhas += 1; console.log(`  ✖ ${msg}`) } else console.log(`  ✔ ${msg}`) }

let semente = 7
const r = () => { semente = (semente * 1103515245 + 12345) % 2 ** 31; return semente / 2 ** 31 }

type Bot = {
  nome: string
  ws: WebSocket
  id: string | null
  token: string | null
  v: Visao | null
  ultima: string
  erros: string[]
  reacoes: string[]
  vazou: number
  agir: boolean
  fechado: boolean
}

function conectar(codigo: string, nome: string, extra: Record<string, unknown> = {}): Promise<Bot> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS}/api/mesas/${codigo}/ws`)
    const bot: Bot = { nome, ws, id: null, token: (extra.token as string) ?? null, v: null, ultima: '', erros: [], reacoes: [], vazou: 0, agir: true, fechado: false }
    const t = setTimeout(() => reject(new Error(`${nome}: não conectou`)), 8000)
    ws.onopen = () => ws.send(JSON.stringify({ t: 'ola', nome, ...extra }))
    ws.onclose = () => { bot.fechado = true }
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data))
      if (msg.t === 'bemvindo') { bot.id = msg.jogadorId; if (msg.token) bot.token = msg.token }
      if (msg.t === 'erro') { bot.erros.push(msg.msg); if (msg.fatal) { clearTimeout(t); resolve(bot) } }
      if (msg.t === 'reacao') bot.reacoes.push(msg.r)
      if (msg.t === 'estado') {
        bot.v = msg.v
        // Privacidade: o único lugar com cartas de mão é "minhasCartas" (as dele).
        const v: Visao = msg.v
        const publicas = (v.mao?.lixoTopo ? 1 : 0) + (v.mao?.reivindicacao ? 1 : 0) + (v.mao?.cartaBatida ? 1 : 0) + (v.mao?.jogosVencedor?.flat().length ?? 0)
        const cartas = (String(ev.data).match(/"naipe"/g) ?? []).length
        if (cartas !== publicas + (v.minhasCartas?.length ?? 0)) bot.vazou += 1
        if (bot.id) { clearTimeout(t); resolve(bot) }
        if (bot.agir) jogar(bot)
      }
    }
  })
}

const mandar = (b: Bot, acao: Record<string, unknown>) => b.ws.readyState === 1 && b.ws.send(JSON.stringify({ t: 'acao', acao }))

function jogar(b: Bot) {
  const v = b.v
  if (!v || !b.id || !v.mao || v.encerrada) return
  const h = v.mao
  const eu = b.id
  const chave = `${h.numero}|${h.fase}|${h.vez}|${h.etapa}|${v.minhasCartas?.length ?? 0}|${h.reivindicacao?.carta.id ?? ''}|${h.faltamDecidir.join()}|${h.podeEscuro.join()}`
  if (chave === b.ultima) return
  const fazer = (acao: Record<string, unknown>) => { b.ultima = chave; setTimeout(() => mandar(b, acao), 30 + Math.floor(r() * 80)) }
  const minhas = (v.minhasCartas ?? []) as Carta[]
  if (h.fase === 'valor' && h.abreId === eu) return fazer({ tipo: 'valor', centavos: [100, 250, 500][Math.floor(r() * 3)] })
  if (h.fase === 'escuro' && h.podeEscuro.includes(eu)) return fazer({ tipo: r() < 0.25 ? 'escuro' : 'nao-escuro' })
  if (h.fase === 'dobrar' && h.proximoId === eu) { const x = r(); return fazer({ tipo: x < 0.2 ? 'dobrar' : x < 0.85 ? 'jogar' : 'fora' }) }
  if (h.fase === 'decidir' && h.faltamDecidir.includes(eu)) return fazer({ tipo: r() < (eu === h.abreId ? 0.3 : 0.15) ? 'fora' : 'jogar' })
  if (h.fase !== 'jogo' || !h.ordem.includes(eu)) return
  const rv = h.reivindicacao
  if (rv && rv.de !== eu && !rv.pediu && bateCom(minhas, rv.carta)) return fazer({ tipo: 'bater-lixo', cartaId: rv.carta.id })
  if (h.daVez !== eu) return
  if (h.etapa === 'comprar' || h.etapa === 'reivindicar') {
    const topo = h.lixoTopo as Carta | null
    const comLixo = topo && descarteParaBater([...minhas, topo], topo.id)
    return fazer({ tipo: 'comprar', de: comLixo ? 'lixo' : 'monte' })
  }
  if (h.etapa === 'descartar') {
    if (descarteParaBater(minhas, v.proibida ?? undefined)) return fazer({ tipo: 'bater' })
    return fazer({ tipo: 'descartar', cartaId: melhorDescarte(minhas, v.proibida ?? undefined).id })
  }
}

async function esperarQue(cond: () => boolean, ms: number, msg: string) {
  const fim = Date.now() + ms
  while (Date.now() < fim) { if (cond()) return true; await esperar(50) }
  throw new Error(`demorou demais: ${msg}`)
}

async function main() {
  console.log(`Servidor: ${BASE}`)
  const saude = await (await fetch(`${BASE}/api/saude`)).json()
  ok(saude.ok, 'servidor respondeu')

  // 1) Mesa com PIN
  const { codigo } = await (await fetch(`${BASE}/api/mesas`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome: 'Teste', pin: '4821' }) })).json()
  ok(/^PIF-\d{4}$/.test(codigo), `mesa criada com código ${codigo}`)
  const info = await (await fetch(`${BASE}/api/mesas/${codigo.replace('PIF-', '')}`)).json()
  ok(info.existe && info.temPin, 'código sem "PIF-" também acha a mesa, e ela tem PIN')

  const ana = await conectar(codigo, 'Ana', { pin: '4821', avatar: '🦊' })
  ok(ana.id && ana.v?.eu?.anfitriao, 'Ana entrou e é a anfitriã')
  const intruso = await conectar(codigo, 'Intruso', { pin: '0000' })
  ok(intruso.erros.some((e) => e.includes('PIN errado')), 'PIN errado não entra')
  const outros = await Promise.all(['Bia', 'Caio', 'Duda', 'Edu'].map((n) => conectar(codigo, n, { pin: '4821' })))
  const todos = [ana, ...outros]
  const visto = await conectar(codigo, 'Vovó', { pin: '4821', espectador: true })
  visto.agir = false
  ok(visto.v?.eu && !visto.v.eu.sentado, 'Vovó entrou só para assistir (espectadora)')
  const repetido = await conectar(codigo, 'ana', { pin: '4821' })
  ok(repetido.erros.some((e) => e.includes('mesmo nome') || e.includes('esse nome')), 'não deixa entrar com nome repetido')

  // 2) Saldos da foto (mesa anterior)
  mandar(ana, { tipo: 'saldos-anteriores', saldos: [{ nome: 'Ana', centavos: 1000 }, { nome: 'Bia', centavos: -1000 }] })
  await esperarQue(() => (ana.v?.jogadores.find((j) => j.nome === 'Ana')?.saldo ?? 0) === 1000, 3000, 'saldo da foto')
  ok(true, 'saldos da foto entraram (Ana +10, Bia -10)')

  // 3) Reação
  ana.ws.send(JSON.stringify({ t: 'reacao', r: '😂' }))
  await esperarQue(() => outros[0].reacoes.includes('😂'), 3000, 'reação')
  ok(true, 'reação chega para os outros')

  // 4) Várias mãos
  let maos = 0
  let reconectou = false
  let expulsou = false
  for (let n = 0; n < MAOS; n += 1) {
    await esperarQue(() => !ana.v?.mao || ana.v.mao.fase === 'fim', 60000, 'fim da mão anterior')
    mandar(ana, { tipo: 'nova-mao' })
    await esperarQue(() => ana.v?.mao?.numero === n + 1 + (expulsou ? 0 : 0) || (ana.v?.mao?.numero ?? 0) > n, 5000, 'mão começar')
    const numero = ana.v!.mao!.numero
    // No meio da 3ª mão, o Caio perde a internet e volta pelo token: mesmas cartas.
    if (n >= 2 && !reconectou) {
      const caio = todos.find((b) => b.nome === 'Caio')!
      // Espera o Caio estar jogando, com 9 cartas, fora da vez dele.
      await esperarQue(() => Boolean(caio.v?.mao?.fase === 'fim' || (caio.v?.mao?.fase === 'jogo' && caio.v.mao.ordem.includes(caio.id!) && caio.v.mao.daVez !== caio.id && caio.v.minhasCartas?.length === 9)), 30000, 'mão do Caio começar')
      if (caio.v?.mao?.fase === 'jogo' && caio.v.minhasCartas) {
        caio.agir = false
        const antes = (caio.v.minhasCartas as Carta[]).map((c) => c.id).sort().join()
        caio.ws.close()
        await esperar(400)
        const volta = await conectar(codigo, 'Caio', { token: caio.token })
        const depois = ((volta.v?.minhasCartas ?? []) as Carta[]).map((c) => c.id).sort().join()
        ok(volta.id === caio.id, 'Caio voltou para o mesmo lugar (mesmo jogador)')
        ok(depois === antes || volta.v?.mao?.fase === 'fim', 'Caio voltou com as mesmas cartas')
        todos[todos.indexOf(caio)] = volta
        reconectou = true
        jogar(volta)
      }
    }
    // Na 6ª mão, a anfitriã tira o Edu da mesa.
    if (n === 5 && !expulsou) {
      const edu = todos.find((b) => b.nome === 'Edu')!
      mandar(ana, { tipo: 'expulsar', jogadorId: edu.id })
      await esperarQue(() => edu.fechado || edu.erros.some((e) => e.includes('tirado')), 5000, 'Edu sair')
      ok(true, 'anfitriã tirou o Edu e ele foi desconectado')
      const volta = await conectar(codigo, 'Edu', { token: edu.token })
      ok(volta.erros.some((e) => e.includes('tirado')), 'Edu não consegue voltar com o mesmo token')
      todos.splice(todos.indexOf(edu), 1)
      expulsou = true
    }
    await esperarQue(() => ana.v?.mao?.numero === numero && ana.v.mao.fase === 'fim', 120000, `mão ${numero} terminar`)
    maos += 1
    const h = ana.v!.mao!
    const soma = ana.v!.jogadores.reduce((t, j) => t + j.saldo, 0)
    console.log(`    mão ${numero}: ${h.motivoFim} (soma dos saldos sem a foto: ${soma})`)
  }
  ok(maos === MAOS, `${MAOS} mãos jogadas até o fim`)
  ok(reconectou, 'teste de reconexão rodou')
  ok(todos.every((b) => b.vazou === 0) && visto.vazou === 0, 'ninguém recebeu cartas de outra pessoa')
  ok((visto.v?.minhasCartas ?? null) === null, 'espectadora não recebe cartas')

  // 5) Encerrar e resumo
  mandar(ana, { tipo: 'encerrar' })
  await esperarQue(() => Boolean(ana.v?.encerrada && ana.v.resumo), 5000, 'encerrar')
  const res = ana.v!.resumo!
  ok(res.saldos.reduce((t, s) => t + s.centavos, 0) === 0, 'resumo: saldos somam zero')
  console.log('    resumo:', res.saldos.map((s) => `${s.nome} ${(s.centavos / 100).toFixed(2)}`).join(' | '))
  console.log('    acertos:', res.acertos.map((a) => `${a.de} → ${a.para} ${(a.centavos / 100).toFixed(2)}`).join(' | '))
  for (const b of todos) if (b.erros.length) console.log(`    erros de ${b.nome}:`, [...new Set(b.erros)].join(' | '))
  // Os robôs agem rápido e às vezes em cima de uma tela velha: o servidor recusa (é o certo). Outros erros = problema.
  const corrida = /já saiu do lixo|hora disso|Não tem carta no lixo|já decidiu|Quem abre joga|Não é sua vez|Primeiro compre|Você já comprou|Calma/
  ok(todos.every((b) => b.erros.every((e) => corrida.test(e))), 'nenhum erro inesperado (só jogadas atrasadas que o servidor recusou)')
  for (const b of [...todos, visto, intruso, repetido]) b.ws.close()
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO')
  process.exit(falhas ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
