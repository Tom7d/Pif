// Testes das regras da mesa pela internet. Rodar: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { acharBatida, bateCom, baralhos, descarteParaBater, ehSequencia, ehTrinca, melhorDescarte, type Carta } from '../compartilhado/cartas.ts'
import { acao, conferir, criarMesa, entrar, relogio, resumo, saldos, visao, ErroMesa, type Mesa } from '../compartilhado/mesa.ts'

const c = (id: string): Carta => {
  // '7C' = 7 de copas do baralho 0; '7C1' = do baralho 1
  const m = /^(A|J|Q|K|\d+)([ECOP])(\d?)$/.exec(id)!
  const valor = m[1] === 'A' ? 1 : m[1] === 'J' ? 11 : m[1] === 'Q' ? 12 : m[1] === 'K' ? 13 : Number(m[1])
  return { id: `${m[3] || 0}${m[2]}${valor}`, valor, naipe: m[2] as Carta['naipe'] }
}
const cs = (t: string) => t.split(' ').map(c)

function mesaCom(nomes: string[], t0 = 1_000_000) {
  const m = criarMesa('PIF-0001', t0)
  const ids = nomes.map((n) => entrar(m, { nome: n, tokenHash: `h-${n}` }, t0))
  return { m, ids }
}

/** Começa a mão com quem abre definido. */
function comecar(m: Mesa, abre: string, t: number) {
  m.proximoAbreId = abre
  acao(m, m.anfitriaoId!, { tipo: 'nova-mao' }, t)
}

test('cartas: trinca, sequência (com Q-K-A, sem K-A-2) e batida', () => {
  assert.ok(ehTrinca(cs('7C 7E 7O')))
  assert.ok(!ehTrinca(cs('7C 7C1 7O')), 'trinca precisa de 3 naipes diferentes')
  assert.ok(ehSequencia(cs('QC KC AC')))
  assert.ok(!ehSequencia(cs('KC AC 2C')))
  assert.ok(ehSequencia(cs('AC 2C 3C')))
  assert.ok(acharBatida(cs('7C 7E 7O 2P 3P 4P QC KC AC')))
  assert.equal(acharBatida(cs('7C 7E 7O 2P 3P 4P QC KC 2C')), null)
  assert.equal(baralhos().length, 104)
  const b = bateCom(cs('7C 7E 2P 3P 4P QC KC AC 9O'), c('7O'))
  assert.ok(b && b.descarte.id === c('9O').id)
  assert.ok(descarteParaBater(cs('7C 7E 7O 2P 3P 4P QC KC AC 9O')))
})

test('quem abre escolhe o valor no escuro: ninguém tem cartas antes', () => {
  const { m, ids: [a, b, c3] } = mesaCom(['Ana', 'Bia', 'Caio'])
  comecar(m, a, 1)
  assert.equal(m.mao!.fase, 'valor')
  assert.equal(visao(m, a, 1).minhasCartas, null)
  assert.throws(() => acao(m, b, { tipo: 'valor', centavos: 500 }, 2), ErroMesa)
  acao(m, a, { tipo: 'valor', centavos: 500 }, 2)
  assert.equal(m.mao!.fase, 'escuro')
  assert.equal(visao(m, c3, 2).minhasCartas, null, 'ainda no escuro: ninguém vê cartas')
})

test('comprar no escuro: só 1 pessoa, a primeira; não vale para quem abre nem para o próximo; joga primeiro', () => {
  const { m, ids: [a, b, c3, d] } = mesaCom(['Ana', 'Bia', 'Caio', 'Duda'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 1000 }, 2)
  assert.throws(() => acao(m, a, { tipo: 'escuro' }, 3), /não pode/)
  assert.throws(() => acao(m, b, { tipo: 'escuro' }, 3), /dobrar depois de olhar/)
  acao(m, c3, { tipo: 'escuro' }, 3)
  assert.equal(m.mao!.valor, 2000)
  assert.equal(m.mao!.compradorId, c3)
  assert.throws(() => acao(m, d, { tipo: 'escuro' }, 4), ErroMesa, 'só 1 compra no escuro')
  assert.equal(m.mao!.fase, 'dobrar', 'agora todos veem as cartas e o próximo decide se dobra')
  assert.equal(visao(m, d, 4).minhasCartas!.length, 9)
  // Bia (próxima) dobra: vai para 4000. Quem comprou no escuro continua jogando primeiro.
  acao(m, b, { tipo: 'dobrar' }, 5)
  assert.equal(m.mao!.valor, 4000)
  assert.throws(() => acao(m, c3, { tipo: 'fora' }, 6), /comprou no escuro tem que jogar/)
  assert.throws(() => acao(m, b, { tipo: 'fora' }, 6), /dobrou tem que jogar/)
  acao(m, d, { tipo: 'fora' }, 6)
  acao(m, a, { tipo: 'jogar' }, 7)
  assert.equal(m.mao!.fase, 'jogo')
  assert.deepEqual(m.mao!.ordem, [c3, a, b], 'quem comprou no escuro começa, depois segue a mesa')
  assert.deepEqual(conferir(m), [])
})

test('dobrar: só o próximo depois de quem abriu, depois de olhar; quem abre continua primeiro', () => {
  const { m, ids: [a, b, c3] } = mesaCom(['Ana', 'Bia', 'Caio'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 500 }, 2)
  acao(m, c3, { tipo: 'nao-escuro' }, 3)
  assert.equal(m.mao!.fase, 'dobrar')
  assert.throws(() => acao(m, c3, { tipo: 'dobrar' }, 4), ErroMesa)
  acao(m, b, { tipo: 'dobrar' }, 4)
  assert.equal(m.mao!.valor, 1000)
  assert.throws(() => acao(m, c3, { tipo: 'dobrar' }, 5), /Só o jogador logo depois/)
  acao(m, c3, { tipo: 'jogar' }, 5)
  acao(m, a, { tipo: 'jogar' }, 6)
  assert.equal(m.mao!.ordem[0], a)
})

test('quem abre não sai se o valor não subiu; os outros saem sem pagar', () => {
  const { m, ids: [a, b, c3] } = mesaCom(['Ana', 'Bia', 'Caio'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 500 }, 2)
  acao(m, c3, { tipo: 'nao-escuro' }, 3)
  acao(m, b, { tipo: 'jogar' }, 4)
  assert.equal(m.mao!.decisoes[a], 'jogar', 'sem aumento, quem abre joga direto')
  acao(m, c3, { tipo: 'fora' }, 5)
  assert.equal(m.mao!.fase, 'jogo')
  assert.deepEqual(m.mao!.ordem, [a, b])
  // Bia bate: Ana paga 5, Caio (fora) não paga nada.
  forcarBatida(m, b)
  const s = saldos(m)
  assert.equal(s.get(b), 500)
  assert.equal(s.get(a), -500)
  assert.equal(s.get(c3), 0)
})

test('quem abre sai depois que o valor subiu: perde só o que ele pôs, e vai para quem bater', () => {
  const { m, ids: [a, b, c3, d] } = mesaCom(['Ana', 'Bia', 'Caio', 'Duda'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 500 }, 2)
  acao(m, d, { tipo: 'escuro' }, 3) // vai para 10
  acao(m, b, { tipo: 'jogar' }, 4)
  acao(m, a, { tipo: 'fora' }, 5)
  acao(m, c3, { tipo: 'jogar' }, 6)
  assert.deepEqual(m.mao!.ordem, [d, b, c3])
  forcarBatida(m, c3)
  const s = saldos(m)
  assert.equal(s.get(a), -500, 'quem abriu perde só os 5')
  assert.equal(s.get(b), -1000)
  assert.equal(s.get(d), -1000)
  assert.equal(s.get(c3), 2500)
})

test('quem abre sai e todo mundo sai, só fica quem comprou no escuro: ele leva os 5', () => {
  const { m, ids: [a, b, c3] } = mesaCom(['Ana', 'Bia', 'Caio'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 500 }, 2)
  acao(m, c3, { tipo: 'escuro' }, 3)
  acao(m, b, { tipo: 'fora' }, 4)
  acao(m, a, { tipo: 'fora' }, 5)
  assert.equal(m.mao!.fase, 'fim')
  assert.equal(saldos(m).get(c3), 500)
  assert.equal(saldos(m).get(a), -500)
})

test('acabou o tempo da jogada: o app compra do monte e descarta a carta comprada', () => {
  const { m, ids: [a, b] } = mesaCom(['Ana', 'Bia'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 100 }, 2)
  acao(m, b, { tipo: 'jogar' }, 3)
  const h = m.mao!
  assert.equal(h.fase, 'jogo')
  // mão de Ana que não bate com nada fácil
  darMao(m, a, cs('2C 5E 8O JP 3C1 6E1 9O1 QP1 KC'))
  const topoMonte = h.monte[0]
  const antes = h.maos[a].map((x) => x.id).sort()
  relogio(m, h.prazo! + 1)
  assert.equal(h.lixo[h.lixo.length - 1].id, topoMonte.id, 'a carta comprada foi para o lixo')
  assert.deepEqual(h.maos[a].map((x) => x.id).sort(), antes)
  assert.equal(h.etapa, 'reivindicar')
  assert.deepEqual(conferir(m), [])
})

test('bater com o descarte de qualquer um: vale a ordem depois de quem descartou', () => {
  const { m, ids: [a, b, c3] } = mesaCom(['Ana', 'Bia', 'Caio'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 100 }, 2)
  acao(m, c3, { tipo: 'nao-escuro' }, 3)
  acao(m, b, { tipo: 'jogar' }, 4)
  acao(m, c3, { tipo: 'jogar' }, 5)
  const h = m.mao!
  // Bia e Caio estão pifados esperando um 7♦ (Bia vem antes de Caio depois de Ana).
  const usadas = new Set<string>()
  const pega = (t: string) => cs(t).map((x) => { usadas.add(x.id); return x })
  h.maos[b] = pega('7C 7E 2P 3P 4P QC KC AC 9O')
  h.maos[c3] = pega('7C1 7E1 2P1 3P1 4P1 QC1 KC1 AC1 9O1')
  h.maos[a] = pega('5E 8E JE 5C1 8C1 JC1 6P 10P 7O 9C')
  h.etapa = 'descartar'
  const resto = baralhos().filter((x) => !usadas.has(x.id))
  h.lixo = [resto.shift()!]
  h.monte = resto
  assert.deepEqual(conferir(m), [])
  acao(m, a, { tipo: 'descartar', cartaId: c('7O').id }, 6)
  // Tocar em "bater" numa carta antiga (que já saiu do lixo) é recusado com aviso claro.
  assert.throws(() => acao(m, b, { tipo: 'bater-lixo', cartaId: c('9C').id }, 7), /já saiu do lixo/)
  // Caio pede primeiro, mas tem que esperar a Bia (que vem antes).
  acao(m, c3, { tipo: 'bater-lixo', cartaId: c('7O').id }, 7)
  assert.equal(h.fase, 'jogo')
  acao(m, b, { tipo: 'bater-lixo' }, 8)
  assert.equal(h.fase, 'fim')
  assert.equal(h.vencedorId, b)
  assert.equal(h.via, 'lixo')
  assert.equal(saldos(m).get(b), 200)
})

test('cada celular só vê as próprias cartas', () => {
  const { m, ids: [a, b] } = mesaCom(['Ana', 'Bia'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 100 }, 2)
  acao(m, b, { tipo: 'jogar' }, 3)
  const va = JSON.stringify(visao(m, a, 4))
  const minhasB = m.mao!.maos[b]
  for (const carta of minhasB) assert.ok(!va.includes(`"id":"${carta.id}"`) || m.mao!.maos[a].some((x) => x.id === carta.id) || m.mao!.lixo.some((x) => x.id === carta.id), `Ana não pode ver ${carta.id} da Bia`)
  assert.equal(visao(m, null, 4).minhasCartas, null, 'espectador não vê cartas')
})

test('saldos da foto: quem já está recebe na hora, quem entrar depois recebe ao entrar', () => {
  const { m, ids: [a] } = mesaCom(['Ana', 'Bia'])
  acao(m, a, { tipo: 'saldos-anteriores', saldos: [{ nome: 'Ana', centavos: 1500 }, { nome: 'bia', centavos: -500 }, { nome: 'Caio', centavos: -1000 }] }, 2)
  assert.equal(m.saldosPendentes.length, 1)
  const c3 = entrar(m, { nome: 'Caio', tokenHash: 'x' }, 3)
  const s = saldos(m)
  assert.equal(s.get(a), 1500)
  assert.equal(s.get(c3), -1000)
  assert.equal(m.saldosPendentes.length, 0)
  // Colocar a foto de novo troca (não soma duas vezes).
  acao(m, a, { tipo: 'saldos-anteriores', saldos: [{ nome: 'Ana', centavos: 100 }] }, 4)
  assert.equal(saldos(m).get(a), 100)
})

test('anfitrião tira alguém no meio do jogo: ele paga como perdedor e a mão continua', () => {
  const { m, ids: [a, b, c3] } = mesaCom(['Ana', 'Bia', 'Caio'])
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 100 }, 2)
  acao(m, c3, { tipo: 'nao-escuro' }, 3)
  acao(m, b, { tipo: 'jogar' }, 4)
  acao(m, c3, { tipo: 'jogar' }, 5)
  acao(m, a, { tipo: 'expulsar', jogadorId: c3 }, 6)
  assert.deepEqual(m.mao!.ordem, [a, b])
  assert.throws(() => acao(m, c3, { tipo: 'comprar', de: 'monte' }, 7), /tirado/)
  forcarBatida(m, b)
  assert.equal(saldos(m).get(c3), -100)
  assert.equal(saldos(m).get(b), 200)
})

/** Troca a mão de alguém por estas cartas, sem duplicar nenhuma (as antigas vão para o monte). */
function darMao(m: Mesa, quem: string, cartas: Carta[]) {
  const h = m.mao!
  const ids = new Set(cartas.map((x) => x.id))
  for (const k of Object.keys(h.maos)) h.maos[k] = h.maos[k].filter((x) => !ids.has(x.id))
  h.lixo = h.lixo.filter((x) => !ids.has(x.id))
  h.monte = h.monte.filter((x) => !ids.has(x.id))
  h.monte.push(...h.maos[quem])
  h.maos[quem] = [...cartas]
  for (const k of Object.keys(h.maos)) while (h.maos[k].length < 9) h.maos[k].push(h.monte.pop()!)
  if (!h.lixo.length) h.lixo.push(h.monte.pop()!)
}

/** Coloca uma mão de batida para `quem` e faz ele bater na vez dele. */
function forcarBatida(m: Mesa, quem: string) {
  const h = m.mao!
  let t = 100
  // passa a vez (o app joga sozinho) até chegar em `quem`
  for (let i = 0; i < 20 && h.ordem[h.vez] !== quem; i += 1) { t = Math.max(t, h.prazo!) + 1; relogio(m, t) }
  if (h.etapa === 'reivindicar') { t = h.prazo! + 1; relogio(m, t) }
  assert.equal(h.ordem[h.vez], quem)
  const ganha = cs('7C 7E 7O 2P 3P 4P QC KC AC')
  const ids = new Set(ganha.map((x) => x.id))
  // troca as cartas: as que saem da mão vão para o monte, as da batida saem de onde estiverem
  for (const k of Object.keys(h.maos)) h.maos[k] = h.maos[k].filter((x) => !ids.has(x.id))
  h.lixo = h.lixo.filter((x) => !ids.has(x.id))
  h.monte = h.monte.filter((x) => !ids.has(x.id))
  h.monte.push(...h.maos[quem])
  h.maos[quem] = ganha
  // os outros completam 9 cartas com o monte
  for (const k of h.ordem) while (h.maos[k].length < 9) h.maos[k].push(h.monte.pop()!)
  if (!h.lixo.length) h.lixo.push(h.monte.pop()!)
  assert.deepEqual(conferir(m), [])
  acao(m, quem, { tipo: 'comprar', de: 'monte' }, t + 1)
  acao(m, quem, { tipo: 'bater' }, t + 2)
  assert.equal(h.fase, 'fim')
}

test('partida completa simulada: 5 jogadores, 40 mãos, todas as regras, saldos sempre fecham em zero', () => {
  let t = 10_000
  const { m, ids } = mesaCom(['Ana', 'Bia', 'Caio', 'Duda', 'Edu'], t)
  let aleat = 12345
  const r = () => { aleat = (aleat * 1103515245 + 12345) % 2 ** 31; return aleat / 2 ** 31 }
  let batidasLixo = 0
  let escuros = 0
  let dobros = 0
  let saidasAbre = 0
  let automaticas = 0
  let anuladas = 0
  for (let n = 0; n < 40; n += 1) {
    const quemComeca = m.proximoAbreId ?? m.anfitriaoId!
    acao(m, quemComeca, { tipo: 'nova-mao' }, t, r)
    const h = m.mao!
    for (let passo = 0; passo < 3000 && h.fase !== 'fim'; passo += 1) {
      t += 500
      assert.deepEqual(conferir(m), [], `mão ${h.numero}, passo ${passo}`)
      if (h.fase === 'valor') { acao(m, h.abreId, { tipo: 'valor', centavos: [100, 200, 500][Math.floor(r() * 3)] }, t); continue }
      if (h.fase === 'escuro') {
        const pode = visao(m, null, t).mao!.podeEscuro
        const quem = pode[Math.floor(r() * pode.length)]
        if (r() < 0.3) { acao(m, quem, { tipo: 'escuro' }, t); escuros += 1 } else for (const id of pode) acao(m, id, { tipo: 'nao-escuro' }, t)
        continue
      }
      if (h.fase === 'dobrar') {
        const x = r()
        acao(m, h.proximoId!, { tipo: x < 0.25 ? 'dobrar' : x < 0.85 ? 'jogar' : 'fora' }, t)
        if (x < 0.25) dobros += 1
        continue
      }
      if (h.fase === 'decidir') {
        const falta = visao(m, null, t).mao!.faltamDecidir
        for (const id of falta) {
          const sai = id === h.abreId ? r() < 0.3 : r() < 0.2
          if (sai && id === h.abreId) saidasAbre += 1
          acao(m, id, { tipo: sai ? 'fora' : 'jogar' }, t)
          if ((h.fase as string) !== 'decidir') break
        }
        continue
      }
      // jogo
      if (h.etapa === 'reivindicar' && h.reivindicacao) {
        const pedem = h.reivindicacao.ordem.filter((id) => bateCom(h.maos[id], h.reivindicacao!.carta))
        if (pedem.length) { acao(m, pedem[pedem.length - 1], { tipo: 'bater-lixo' }, t); if ((h.fase as string) === 'fim') { batidasLixo += 1; break } }
        if (r() < 0.5) { relogio(m, h.prazo! + 1); continue }
      }
      const vez = h.ordem[h.vez]
      if (r() < 0.05) { relogio(m, Math.max(t, h.prazo!) + 1); automaticas += 1; continue } // demorou: o app joga
      const topo = h.lixo[h.lixo.length - 1]
      const querLixo = topo && h.etapa !== 'descartar' && descarteParaBater([...h.maos[vez], topo], topo.id)
      acao(m, vez, { tipo: 'comprar', de: querLixo ? 'lixo' : 'monte' }, t)
      if ((h.fase as string) !== 'jogo') break
      if (descarteParaBater(h.maos[vez], h.proibida ?? undefined)) { acao(m, vez, { tipo: 'bater' }, t); break }
      acao(m, vez, { tipo: 'descartar', cartaId: melhorDescarte(h.maos[vez], h.proibida ?? undefined).id }, t)
    }
    assert.equal(h.fase, 'fim', `a mão ${h.numero} terminou`)
    if (!h.vencedorId) anuladas += 1
    const soma = [...saldos(m).values()].reduce((x, y) => x + y, 0)
    assert.equal(soma, 0, 'saldos somam zero')
    t += 1000
  }
  const res = resumo(m)
  assert.equal(res.maos + anuladas, 40)
  assert.ok(escuros > 0 && dobros > 0 && saidasAbre > 0 && automaticas > 0, `escuros=${escuros} dobros=${dobros} saídas=${saidasAbre} auto=${automaticas}`)
  // A abertura girou entre todos.
  const abriram = new Set(m.rodadas.map((x) => x.abreId))
  assert.equal(abriram.size, ids.length)
  console.log(`  ${res.maos} mãos com vencedor, ${anuladas} sem jogo, ${batidasLixo} batidas com o lixo, ${escuros} compras no escuro, ${dobros} dobros, ${saidasAbre} vezes quem abriu saiu, ${automaticas} jogadas automáticas`)
})

test('sala sem dicas: bater sem jogo é blefe, não dá erro, mas deixa de castigo (só bate com carta do monte)', () => {
  const t0 = 1_000_000
  const m = criarMesa('PIF-0002', t0, { opcoes: { dicas: false } })
  const [a, b, c3] = ['Ana', 'Bia', 'Caio'].map((n) => entrar(m, { nome: n, tokenHash: n }, t0))
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 100 }, 2)
  acao(m, c3, { tipo: 'nao-escuro' }, 3)
  acao(m, b, { tipo: 'jogar' }, 4)
  acao(m, c3, { tipo: 'jogar' }, 5)
  const h = m.mao!
  darMao(m, b, cs('7C 7E 2P 3P 4P QC KC AC 9O')) // Bia espera um 7 de ouros ou paus
  darMao(m, c3, cs('2C 5E 8O JP 3C1 6E1 9O1 QP1 KE'))
  darMao(m, a, cs('5O 8E JE 5C1 8C1 JC1 6P 10P 9C'))
  // Ana compra e joga fora um 5 de ouros: Caio toca em bater sem ter jogo -> castigo, sem erro.
  acao(m, a, { tipo: 'comprar', de: 'monte' }, 6)
  acao(m, a, { tipo: 'descartar', cartaId: c('5O').id }, 7)
  const ev = acao(m, c3, { tipo: 'bater-lixo', cartaId: c('5O').id }, 8)
  assert.equal(ev[0].tipo, 'errou-batida')
  assert.deepEqual(h.castigados, [c3])
  assert.equal(h.fase, 'jogo', 'a mão continua')
  assert.throws(() => acao(m, c3, { tipo: 'bater-lixo', cartaId: c('5O').id }, 9), /só pode bater com carta que comprou do monte/)
  // Bia (na vez) toca em BATER sem ter 10 cartas certas -> também castigo, e continua na vez dela.
  acao(m, b, { tipo: 'comprar', de: 'lixo' }, 10)
  assert.equal(acao(m, b, { tipo: 'bater' }, 11)[0].tipo, 'errou-batida')
  assert.ok(h.castigados.includes(b))
  assert.equal(h.etapa, 'descartar', 'continua na vez dela')
  // Agora castigada e com carta do lixo na mão: bater nem é aceito.
  assert.throws(() => acao(m, b, { tipo: 'bater' }, 12), /só pode bater com carta que comprou do monte/)
  assert.deepEqual(conferir(m), [])
})

test('sala sem dicas: castigado bate com carta do monte; o app não bate sozinho por ninguém', () => {
  const t0 = 1_000_000
  const m = criarMesa('PIF-0003', t0, { opcoes: { dicas: false } })
  const [a, b] = ['Ana', 'Bia'].map((n) => entrar(m, { nome: n, tokenHash: n }, t0))
  comecar(m, a, 1)
  acao(m, a, { tipo: 'valor', centavos: 100 }, 2)
  acao(m, b, { tipo: 'jogar' }, 3)
  const h = m.mao!
  // Ana (na vez) blefa: compra e toca em bater sem jogo.
  darMao(m, a, cs('2C 5E 8O JP 3C1 6E1 9O1 QP1 KE'))
  acao(m, a, { tipo: 'comprar', de: 'monte' }, 4)
  if (!descarteParaBater(h.maos[a])) {
    const ev = acao(m, a, { tipo: 'bater' }, 5)
    assert.equal(ev[0].tipo, 'errou-batida')
    assert.equal(h.etapa, 'descartar', 'continua na vez dela, ainda precisa descartar')
  }
  acao(m, a, { tipo: 'descartar', cartaId: h.maos[a][0].id }, 6)
  // Na vez de Bia, ela tem jogo pronto mas demora: o app NÃO bate por ela.
  relogio(m, h.prazo! + 1)
  darMao(m, b, cs('7C 7E 7O 2P 3P 4P QC KC AC'))
  const id = h.monte[0].id
  relogio(m, h.prazo! + 1)
  assert.equal(h.fase, 'jogo', 'sem dicas, o tempo acabar não faz ninguém bater')
  assert.equal(h.lixo[h.lixo.length - 1].id, id, 'descartou a carta que comprou')
  // Ana castigada: compra do monte e, se fechar jogo, pode bater.
  for (let i = 0; i < 6 && h.ordem[h.vez] !== a; i += 1) relogio(m, h.prazo! + 1)
  if (h.etapa === 'reivindicar') relogio(m, h.prazo! + 1)
  darMao(m, a, cs('7C1 7E1 7O1 2P1 3P1 4P1 QC1 KC1 9E'))
  const ac = baralhos().find((x) => x.id === c('AC1').id)!
  for (const k of Object.keys(h.maos)) h.maos[k] = h.maos[k].filter((x) => x.id !== ac.id)
  h.lixo = h.lixo.filter((x) => x.id !== ac.id)
  h.monte = [ac, ...h.monte.filter((x) => x.id !== ac.id)]
  for (const k of Object.keys(h.maos)) while (h.maos[k].length < 9) h.maos[k].push(h.monte.pop()!)
  acao(m, a, { tipo: 'comprar', de: 'monte' }, 20)
  acao(m, a, { tipo: 'bater' }, 21)
  assert.equal(h.fase, 'fim')
  assert.equal(h.vencedorId, a)
  assert.deepEqual(conferir(m), [])
})

test('jogos formados: acha trinca e sequência sem repetir carta', async () => {
  const { jogosFormados } = await import('../compartilhado/cartas.ts')
  const c = (id: string, valor: number, naipe: 'E' | 'C' | 'O' | 'P') => ({ id, valor, naipe })
  const mao = [c('a', 7, 'C'), c('b', 7, 'E'), c('c', 7, 'P'), c('d', 4, 'O'), c('e', 5, 'O'), c('f', 6, 'O'), c('g', 13, 'E'), c('h', 2, 'C'), c('i', 9, 'P')]
  const g = jogosFormados(mao)
  assert.equal(g.length, 2)
  assert.equal(new Set(g.flat().map((x) => x.id)).size, 6)
  assert.equal(jogosFormados([c('x', 1, 'E'), c('y', 12, 'E'), c('z', 13, 'E')]).length, 1, 'Q-K-A vale')
  assert.equal(jogosFormados([c('x', 1, 'E'), c('y', 2, 'E'), c('z', 13, 'E')]).length, 0, 'K-A-2 não vale')
})

test('fichas: mostra em fichas, nunca em dinheiro', async () => {
  const { fichas } = await import('../compartilhado/mesa.ts')
  assert.equal(fichas(100), '1 ficha')
  assert.equal(fichas(1000), '10 fichas')
  assert.equal(fichas(-250), '-2,5 fichas')
  assert.ok(!fichas(123456).includes('R$'))
})
