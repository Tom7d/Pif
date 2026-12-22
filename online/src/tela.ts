/**
 * Tamanho da tela e da letra.
 * - "Automático": ajusta sozinho pelo tamanho do celular (tela pequena diminui um pouco, tablet aumenta).
 * - A pessoa também pode escolher: 85% até 150%.
 * Vale para o app todo (tela antiga e mesa pela internet), porque muda o zoom da página inteira.
 */
const CHAVE = 'pif-letra'
export const NIVEIS = [0.85, 0.92, 1, 1.08, 1.16, 1.25, 1.35, 1.5]

function lerEscolha(): number | 'auto' {
  try {
    const v = localStorage.getItem(CHAVE)
    if (!v || v === 'auto') return 'auto'
    const n = Number(v)
    return n >= 0.8 && n <= 1.6 ? n : 'auto'
  } catch { return 'auto' }
}

/** Zoom automático: celular estreito ou com DPI alto (tela "pequena") diminui; tablet aumenta. */
export function zoomAutomatico(): number {
  const w = Math.min(window.screen?.width || window.innerWidth, window.innerWidth || 9999)
  if (w < 330) return 0.88
  if (w < 360) return 0.94
  if (w >= 900) return 1.2
  if (w >= 700) return 1.12
  return 1
}

const ouvintes = new Set<() => void>()
let escolha = lerEscolha()

export function zoomAtual(): number { return escolha === 'auto' ? zoomAutomatico() : escolha }
export function escolhaAtual(): number | 'auto' { return escolha }

export function aplicar() {
  const z = zoomAtual()
  const html = document.documentElement
  html.style.setProperty('zoom', String(z))
  html.dataset.pifZoom = String(z)
  ouvintes.forEach((f) => f())
}

export function escolher(v: number | 'auto') {
  escolha = v
  try { localStorage.setItem(CHAVE, String(v)) } catch { /* sem armazenamento */ }
  aplicar()
}

/** +1 aumenta, -1 diminui um nível. */
export function mudar(passo: 1 | -1) {
  const z = zoomAtual()
  let i = NIVEIS.findIndex((n) => n >= z - 0.001)
  if (i < 0) i = NIVEIS.length - 1
  if (NIVEIS[i] > z + 0.001 && passo < 0) i += 1 // está entre dois níveis
  escolher(NIVEIS[Math.max(0, Math.min(NIVEIS.length - 1, i + passo))])
}

export function ouvir(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }

let iniciado = false
export function iniciarTela() {
  if (iniciado) return
  iniciado = true
  aplicar()
  window.addEventListener('resize', () => { if (escolha === 'auto') aplicar() })
  ;(window as unknown as { PifTela: unknown }).PifTela = { mudar, escolher, zoomAtual, escolhaAtual, ouvir, NIVEIS }
}
