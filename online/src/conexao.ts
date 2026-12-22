// Ligação com o servidor da mesa pela internet. Se a internet cair, tenta de novo sozinho
// e volta para a mesma mesa (mesmo lugar, mesmas cartas) usando o "token" guardado no celular.
import type { Acao, Evento, Visao } from '../../compartilhado/mesa.ts'

export const SERVIDOR: string = (() => {
  const embutido = (globalThis as { PIF_SERVIDOR?: string }).PIF_SERVIDOR || __PIF_SERVIDOR__
  if (embutido) return embutido.replace(/\/$/, '')
  // Página aberta pelo próprio servidor (amigo jogando pelo navegador).
  if ((globalThis as { PIF_SOZINHA?: boolean }).PIF_SOZINHA && /^https?:$/.test(location.protocol)) return location.origin
  return ''
})()

declare const __PIF_SERVIDOR__: string

export type Salva = { codigo: string; token: string; jogadorId: string; nome: string; em: number }
const CHAVE = 'pif-online-mesas'

export function mesasSalvas(): Salva[] {
  try { return (JSON.parse(localStorage.getItem(CHAVE) ?? '[]') as Salva[]).filter((m) => Date.now() - m.em < 7 * 86400_000) } catch { return [] }
}
function salvar(s: Salva) {
  const lista = [s, ...mesasSalvas().filter((m) => m.codigo !== s.codigo)].slice(0, 8)
  try { localStorage.setItem(CHAVE, JSON.stringify(lista)) } catch { /* sem espaço */ }
}
export function esquecer(codigo: string) {
  try { localStorage.setItem(CHAVE, JSON.stringify(mesasSalvas().filter((m) => m.codigo !== codigo))) } catch { /* nada */ }
}
export const tokenDe = (codigo: string) => mesasSalvas().find((m) => m.codigo === codigo)?.token ?? null

export function normalizarCodigo(t: string) {
  const d = String(t ?? '').replace(/\D/g, '').slice(-4)
  return d.length === 4 ? `PIF-${d}` : ''
}

async function api<T>(caminho: string, corpo?: unknown): Promise<T> {
  if (!SERVIDOR) throw new Error('O endereço do servidor não está configurado neste app.')
  const r = await fetch(`${SERVIDOR}${caminho}`, corpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) } : undefined)
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((dados as { erro?: string }).erro ?? 'Não foi possível falar com o servidor.')
  return dados as T
}

export const criarMesa = (dados: { nome?: string; pin?: string; opcoes?: Record<string, number | boolean> }) => api<{ codigo: string }>('/api/mesas', dados)
export const infoMesa = (codigo: string) => api<{ existe: boolean; nome?: string; temPin?: boolean; encerrada?: boolean; emJogo?: boolean; opcoes?: { tempoJogada: number; dicas: boolean; jogos?: boolean }; jogadores?: { nome: string; avatar: string }[] }>(`/api/mesas/${encodeURIComponent(codigo)}`)

export type Estado = 'conectando' | 'conectado' | 'caiu' | 'erro'

export type Ouvintes = {
  estado: (v: Visao, eventos: Evento[]) => void
  conexao: (e: Estado, msg?: string) => void
  erro: (msg: string, fatal: boolean) => void
  reacao: (de: string, r: string) => void
  precisaNome?: () => void
  /** Treino: o robô professor explica uma jogada. */
  professor?: (texto: string) => void
}

/** Abre a conexão e mantém ligada até `fechar()`. */
export function conectar(codigo: string, entrada: { nome?: string; avatar?: string; pin?: string; espectador?: boolean }, o: Ouvintes) {
  let ws: WebSocket | null = null
  let fechado = false
  let tentativas = 0
  let ping: ReturnType<typeof setInterval> | undefined
  let relogioDiff = 0
  let nome = entrada.nome ?? ''
  let religar: ReturnType<typeof setTimeout> | undefined

  const abrir = () => {
    if (fechado) return
    clearTimeout(religar)
    // Nunca deixa duas conexões abertas ao mesmo tempo.
    if (ws && ws.readyState <= 1) { const velho = ws; ws = null; try { velho.close() } catch { /* nada */ } }
    o.conexao(tentativas ? 'caiu' : 'conectando')
    const este = new WebSocket(`${SERVIDOR.replace(/^http/, 'ws')}/api/mesas/${encodeURIComponent(codigo)}/ws`)
    ws = este
    este.onopen = () => {
      if (ws !== este) return
      const token = tokenDe(codigo)
      ws!.send(JSON.stringify(token ? { t: 'ola', token } : { t: 'ola', ...entrada }))
      clearInterval(ping)
      ping = setInterval(() => ws?.readyState === 1 && ws.send('{"t":"ping"}'), 20_000)
    }
    este.onmessage = (ev) => {
      if (ws !== este) return
      let m: Record<string, any>
      try { m = JSON.parse(String(ev.data)) } catch { return }
      if (m.t === 'bemvindo') {
        tentativas = 0
        const antigo = mesasSalvas().find((s) => s.codigo === codigo)
        salvar({ codigo, token: m.token ?? antigo?.token, jogadorId: m.jogadorId, nome: nome || antigo?.nome || '', em: Date.now() })
        o.conexao('conectado')
      } else if (m.t === 'estado') {
        relogioDiff = Date.now() - m.v.agora
        if (m.v.eu?.nome) nome = m.v.eu.nome
        o.estado(m.v, m.eventos ?? [])
      } else if (m.t === 'erro') {
        if (m.fatal) { fechado = true; esquecerSe(m.msg); ws?.close() }
        o.erro(m.msg, Boolean(m.fatal))
      } else if (m.t === 'reacao') o.reacao(m.de, m.r)
      else if (m.t === 'precisa-nome') {
        esquecer(codigo)
        if (entrada.nome) ws!.send(JSON.stringify({ t: 'ola', ...entrada }))
        else { fechado = true; ws?.close(); o.precisaNome?.() }
      }
    }
    este.onclose = () => {
      if (ws !== este) return // conexão velha, já trocada por uma nova
      clearInterval(ping)
      if (fechado) return
      tentativas += 1
      o.conexao('caiu')
      religar = setTimeout(abrir, Math.min(8000, 600 * tentativas))
    }
    este.onerror = () => { try { este.close() } catch { /* nada */ } }
  }
  const esquecerSe = (msg: string) => { if (/tirado/.test(msg)) esquecer(codigo) }

  // Ao voltar para o app (tela ligou de novo), reconecta na hora.
  const aoVoltar = () => { if (document.visibilityState === 'visible' && ws && ws.readyState > 1 && !fechado) { tentativas = 0; abrir() } }
  document.addEventListener('visibilitychange', aoVoltar)
  abrir()

  return {
    acao: (a: Acao) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'acao', acao: a })); else o.erro('Sem conexão. Tentando de novo…', false) },
    reagir: (r: string) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'reacao', r })),
    /** Hora do servidor (para o relógio da jogada). */
    agora: () => Date.now() - relogioDiff,
    fechar: () => { fechado = true; clearInterval(ping); clearTimeout(religar); document.removeEventListener('visibilitychange', aoVoltar); ws?.close() },
  }
}

export type Conexao = ReturnType<typeof conectar>
