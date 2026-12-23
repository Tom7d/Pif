// Servidor da mesa pela internet (Cloudflare Workers + Durable Objects, plano grátis).
// Cada mesa é uma "sala" (um Durable Object) com código tipo PIF-4821.
// O servidor embaralha, dá as cartas, controla a vez, confere as jogadas e a batida,
// e manda para cada celular SÓ as cartas dele. O app só anota valores: nada de pagamento.
import { DurableObject } from 'cloudflare:workers'
import { Estatisticas, ORIGENS, type Contador, type Origem } from './estatisticas.ts'
import { acao, criarMesa, entrar, ErroMesa, marcarConexao, proximoPrazo, relogio, visao, type Acao, type Evento, type Mesa } from '../../compartilhado/mesa.ts'

export interface Env {
  SALAS: DurableObjectNamespace<Sala>
  ESTATISTICAS?: DurableObjectNamespace<Estatisticas>
  ASSETS?: Fetcher
  /** Senha do painel (segredo salvo no Cloudflare pelo Tom). */
  PAINEL_SENHA?: string
}

export { Estatisticas }

/** Conta algo no painel sem atrapalhar o jogo (se der erro, ignora). */
function contar(env: Env, nome: Contador, esperar?: (p: Promise<unknown>) => void) {
  if (!env.ESTATISTICAS) return
  const p = env.ESTATISTICAS.get(env.ESTATISTICAS.idFromName('global')).contar(nome).catch(() => undefined)
  esperar?.(p)
}

const CODIGO = /^PIF-\d{4}$/
const LIMPAR_DEPOIS_MS = 7 * 24 * 3600_000 // mesa parada há 7 dias é apagada
const REACOES = ['😂', '😡', '👏', '😱', '🔥', '🙏', '😎', '💸', 'Dobro!', 'Tá blefando', 'Agora vai', 'Bate logo!', 'Que sorte!', 'Boa!']

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
}

function json(dados: unknown, status = 200) {
  return new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors } })
}

async function sha256(texto: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
}

function tokenNovo() {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function codigoNovo() {
  const b = crypto.getRandomValues(new Uint16Array(1))
  return `PIF-${String(b[0] % 10000).padStart(4, '0')}`
}

export function normalizarCodigo(t: string) {
  const d = String(t ?? '').replace(/\D/g, '').slice(-4)
  return d.length === 4 ? `PIF-${d}` : ''
}

export default {
  async fetch(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(req.url)
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (url.pathname === '/api/saude') return json({ ok: true, servico: 'pif-da-mesa', versao: 2 })

    if (url.pathname === '/api/mesas' && req.method === 'POST') {
      let corpo: { nome?: string; pin?: string; opcoes?: Record<string, number | boolean> } = {}
      try { corpo = await req.json() } catch { /* sem corpo */ }
      if (corpo.pin && !/^\d{4}$/.test(String(corpo.pin))) return json({ erro: 'O PIN precisa ter 4 números.' }, 400)
      for (let tentativa = 0; tentativa < 12; tentativa += 1) {
        const codigo = codigoNovo()
        const sala = env.SALAS.get(env.SALAS.idFromName(codigo))
        const r = await sala.criar(codigo, corpo)
        if (r.ok) { contar(env, 'mesas', (p) => ctx?.waitUntil(p)); return json({ codigo }) }
      }
      return json({ erro: 'Não achei um código livre. Tente de novo.' }, 503)
    }

    // ---- contador anônimo (painel do Tom) ----
    if (url.pathname === '/api/ping' && req.method === 'POST') {
      let c: { id?: unknown; origem?: unknown; versao?: unknown } = {}
      try { c = await req.json() } catch { /* sem corpo */ }
      const id = typeof c.id === 'string' && /^[a-z0-9-]{16,64}$/i.test(c.id) ? c.id : null
      const origem = ORIGENS.includes(c.origem as Origem) ? (c.origem as Origem) : null
      if (!id || !origem || !env.ESTATISTICAS) return json({ ok: false }, 400)
      const est = env.ESTATISTICAS.get(env.ESTATISTICAS.idFromName('global'))
      // o código do celular é embaralhado antes de guardar
      ctx?.waitUntil(sha256(`pif:${id}`).then((h) => est.aparelho(h.slice(0, 32), origem, typeof c.versao === 'string' ? c.versao : '?')).catch(() => undefined))
      return json({ ok: true })
    }
    if (url.pathname === '/api/evento' && req.method === 'POST') {
      let c: { tipo?: unknown } = {}
      try { c = await req.json() } catch { /* sem corpo */ }
      if (c.tipo !== 'treino') return json({ ok: false }, 400)
      contar(env, 'treinos', (p) => ctx?.waitUntil(p))
      return json({ ok: true })
    }
    if (url.pathname === '/api/painel') {
      if (!env.PAINEL_SENHA) return json({ erro: 'senha-nao-configurada' }, 503)
      const senha = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      if (!senha || (await sha256(senha)) !== (await sha256(env.PAINEL_SENHA))) return json({ erro: 'senha-errada' }, 401)
      if (!env.ESTATISTICAS) return json({ erro: 'sem-contador' }, 503)
      return json(await env.ESTATISTICAS.get(env.ESTATISTICAS.idFromName('global')).resumo())
    }

    const m = /^\/api\/mesas\/([^/]+)(\/ws)?$/.exec(url.pathname)
    if (m) {
      const codigo = normalizarCodigo(decodeURIComponent(m[1]))
      if (!CODIGO.test(codigo)) return json({ erro: 'Código inválido. Ex.: PIF-4821' }, 400)
      const sala = env.SALAS.get(env.SALAS.idFromName(codigo))
      if (m[2]) {
        if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ erro: 'Use WebSocket.' }, 426)
        return sala.fetch(req)
      }
      return json(await sala.info())
    }

    if (env.ASSETS) return env.ASSETS.fetch(req)
    return new Response('Pif Royale', { status: 404 })
  },
}

type Anexo = { jogadorId: string | null; acoes: number; janela: number; reacaoEm: number }

export class Sala extends DurableObject<Env> {
  mesa: Mesa | null = null
  carregada = false

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.mesa = (await ctx.storage.get<Mesa>('mesa')) ?? null
      this.carregada = true
    })
  }

  async salvar() {
    if (!this.mesa) return
    await this.ctx.storage.put('mesa', this.mesa)
    await this.ctx.storage.put('mexidaEm', Date.now())
    await this.agendar()
  }

  async agendar() {
    const prazo = this.mesa ? proximoPrazo(this.mesa) : null
    const limpar = Date.now() + LIMPAR_DEPOIS_MS
    await this.ctx.storage.setAlarm(prazo ? Math.min(prazo, limpar) : limpar)
  }

  /** Cria a mesa neste código (se o código estiver livre). */
  async criar(codigo: string, corpo: { nome?: string; pin?: string; opcoes?: Record<string, number | boolean> }) {
    if (this.mesa && !this.mesa.encerrada) return { ok: false }
    if (this.mesa?.encerrada && Date.now() - (this.mesa.encerradaEm ?? 0) < 24 * 3600_000) return { ok: false } // guarda o resumo por 1 dia
    const pinHash = corpo.pin ? await sha256(`${codigo}:${corpo.pin}`) : null
    this.mesa = criarMesa(codigo, Date.now(), { nome: corpo.nome, pinHash, opcoes: corpo.opcoes })
    await this.salvar()
    return { ok: true }
  }

  async info() {
    const m = this.mesa
    if (!m) return { existe: false }
    return { existe: true, codigo: m.codigo, nome: m.nome, temPin: Boolean(m.pinHash), encerrada: m.encerrada, opcoes: m.opcoes, emJogo: Boolean(m.mao && m.mao.fase !== 'fim'), jogadores: m.jogadores.filter((j) => !j.saiu).map((j) => ({ nome: j.nome, avatar: j.avatar })) }
  }

  async fetch(req: Request): Promise<Response> {
    if (!this.mesa) return json({ erro: 'Essa mesa não existe. Confira o código.' }, 404)
    const par = new WebSocketPair()
    const [cliente, servidor] = Object.values(par)
    this.ctx.acceptWebSocket(servidor)
    servidor.serializeAttachment({ jogadorId: null, acoes: 0, janela: Date.now(), reacaoEm: 0 } satisfies Anexo)
    return new Response(null, { status: 101, webSocket: cliente })
  }

  enviar(ws: WebSocket, dados: unknown) {
    try { ws.send(JSON.stringify(dados)) } catch { /* conexão fechou */ }
  }

  /** Manda o estado para todo mundo (cada um com as próprias cartas). */
  espalhar(eventos: Evento[] = []) {
    if (!this.mesa) return
    const agora = Date.now()
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Anexo | null
      if (!a?.jogadorId) continue
      this.enviar(ws, { t: 'estado', v: visao(this.mesa, a.jogadorId, agora), eventos })
    }
  }

  conectadosDe(id: string, exceto?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== exceto && (ws.deserializeAttachment() as Anexo | null)?.jogadorId === id)
  }

  async webSocketMessage(ws: WebSocket, bruto: string | ArrayBuffer) {
    if (!this.mesa) { ws.close(1011, 'mesa não existe'); return }
    if (typeof bruto !== 'string' || bruto.length > 8000) return
    let msg: Record<string, unknown>
    try { msg = JSON.parse(bruto) } catch { return }
    const a = (ws.deserializeAttachment() as Anexo) ?? { jogadorId: null, acoes: 0, janela: Date.now(), reacaoEm: 0 }
    const agora = Date.now()
    // Limite: até 30 mensagens a cada 5 s por celular.
    if (agora - a.janela > 5000) { a.janela = agora; a.acoes = 0 }
    a.acoes += 1
    if (a.acoes > 30) { ws.serializeAttachment(a); this.enviar(ws, { t: 'erro', msg: 'Calma: muitas jogadas seguidas.' }); return }
    ws.serializeAttachment(a)

    if (msg.t === 'ping') { this.enviar(ws, { t: 'pong', agora }); return }

    if (msg.t === 'ola') {
      const m = this.mesa
      try {
        let id: string | null = null
        let token: string | null = null
        if (typeof msg.token === 'string' && msg.token) {
          const h = await sha256(msg.token)
          const j = m.jogadores.find((x) => x.tokenHash === h)
          if (j?.saiu) throw new ErroMesa('Você foi tirado desta mesa pelo anfitrião.')
          if (j) id = j.id
        }
        if (!id) {
          if (typeof msg.nome !== 'string') { this.enviar(ws, { t: 'precisa-nome', info: await this.info() }); return }
          if (m.pinHash && (await sha256(`${m.codigo}:${String(msg.pin ?? '')}`)) !== m.pinHash) throw new ErroMesa('PIN errado. Peça os 4 números para quem criou a mesa.')
          token = tokenNovo()
          id = entrar(m, { nome: msg.nome, avatar: typeof msg.avatar === 'string' ? msg.avatar : undefined, tokenHash: await sha256(token), espectador: msg.espectador === true }, agora)
          if (msg.espectador !== true) contar(this.env, 'jogadores', (p) => this.ctx.waitUntil(p))
        }
        a.jogadorId = id
        ws.serializeAttachment(a)
        marcarConexao(m, id, true, agora)
        this.enviar(ws, { t: 'bemvindo', jogadorId: id, token, codigo: m.codigo })
        await this.salvar()
        this.espalhar()
      } catch (e) {
        this.enviar(ws, { t: 'erro', msg: e instanceof ErroMesa ? e.message : 'Não foi possível entrar.', fatal: true })
      }
      return
    }

    if (!a.jogadorId) { this.enviar(ws, { t: 'erro', msg: 'Entre na mesa primeiro.' }); return }

    if (msg.t === 'reacao') {
      const r = String(msg.r ?? '')
      if (!REACOES.includes(r) || agora - a.reacaoEm < 1500) return
      a.reacaoEm = agora
      ws.serializeAttachment(a)
      for (const outro of this.ctx.getWebSockets()) this.enviar(outro, { t: 'reacao', de: a.jogadorId, r })
      return
    }

    if (msg.t === 'acao' && msg.acao && typeof msg.acao === 'object') {
      // Se a jogada der erro no meio, a mesa volta a ser exatamente como era antes (nada fica pela metade).
      const antes = structuredClone(this.mesa)
      try {
        const eventos = acao(this.mesa, a.jogadorId, msg.acao as Acao, agora)
        if (eventos.some((e) => e.tipo === 'bateu')) contar(this.env, 'maos', (p) => this.ctx.waitUntil(p))
        marcarConexao(this.mesa, a.jogadorId, true, agora)
        await this.salvar()
        this.espalhar(eventos)
        // Quem foi tirado da mesa perde a conexão.
        if ((msg.acao as Acao).tipo === 'expulsar') {
          const alvo = (msg.acao as { jogadorId: string }).jogadorId
          for (const s of this.conectadosDe(alvo)) { this.enviar(s, { t: 'erro', msg: 'Você foi tirado da mesa pelo anfitrião.', fatal: true }); s.close(4001, 'expulso') }
        }
      } catch (e) {
        this.mesa = antes
        if (e instanceof ErroMesa) this.enviar(ws, { t: 'erro', msg: e.message })
        else { console.error(e); this.enviar(ws, { t: 'erro', msg: 'Algo deu errado no servidor. Tente de novo.' }) }
      }
    }
  }

  async webSocketClose(ws: WebSocket) {
    await this.saiu(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.saiu(ws)
  }

  async saiu(ws: WebSocket) {
    const a = ws.deserializeAttachment() as Anexo | null
    if (!this.mesa || !a?.jogadorId) return
    if (this.conectadosDe(a.jogadorId, ws).length) return
    marcarConexao(this.mesa, a.jogadorId, false, Date.now())
    await this.salvar()
    this.espalhar()
  }

  async alarm() {
    if (!this.mesa) return
    const agora = Date.now()
    const mexida = (await this.ctx.storage.get<number>('mexidaEm')) ?? agora
    if (agora - mexida >= LIMPAR_DEPOIS_MS && !this.ctx.getWebSockets().length) {
      await this.ctx.storage.deleteAll()
      this.mesa = null
      return
    }
    const antes = structuredClone(this.mesa)
    try {
      const eventos = relogio(this.mesa, agora)
      if (eventos.some((e) => e.tipo === 'bateu')) contar(this.env, 'maos', (p) => this.ctx.waitUntil(p))
      await this.salvar()
      this.espalhar(eventos)
    } catch (e) {
      // Nunca deixa a mesa travada por um erro no relógio: volta como estava e tenta de novo daqui a pouco.
      console.error(e)
      this.mesa = antes
      await this.ctx.storage.setAlarm(Date.now() + 5000)
    }
  }
}
