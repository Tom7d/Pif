// Contador anônimo: 1 vez por dia, cada celular avisa o servidor que abriu o Pif Royale.
// Vai só um código aleatório (sem nome, sem nada pessoal), de onde abriu (app, navegador ou
// convidado do Wi-Fi) e a versão. Serve só para o painel do Tom saber quantas pessoas jogam.
import { SERVIDOR } from './conexao.ts'

const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)

function codigoDoCelular(): string | null {
  try {
    let id = localStorage.getItem('pif-aparelho')
    if (!id) {
      id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
      localStorage.setItem('pif-aparelho', id)
    }
    return id
  } catch { return null }
}

function origem(): 'app' | 'navegador' | 'wifi' {
  const w = window as unknown as { PifAndroid?: unknown; PIF_SOZINHA?: boolean }
  if (w.PifAndroid) return 'app'
  if (w.PIF_SOZINHA) return 'navegador'
  return 'wifi' // página da mesa do Wi-Fi aberta no navegador de um convidado
}

export function avisarQueAbriu() {
  if (!SERVIDOR) return
  try {
    if (localStorage.getItem('pif-ping-dia') === hoje()) return
    const id = codigoDoCelular()
    if (!id) return
    const versao = (window as unknown as { PIF_VERSAO?: string }).PIF_VERSAO ?? 'web'
    fetch(`${SERVIDOR}/api/ping`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, origem: origem(), versao }), keepalive: true })
      .then((r) => { if (r.ok) localStorage.setItem('pif-ping-dia', hoje()) })
      .catch(() => { /* sem internet: tenta amanhã ou na próxima vez */ })
  } catch { /* nada */ }
}

export function avisarTreino() {
  if (!SERVIDOR) return
  fetch(`${SERVIDOR}/api/evento`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tipo: 'treino' }), keepalive: true }).catch(() => undefined)
}
