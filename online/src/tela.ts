/**
 * Tamanho da letra e da tela.
 * - "Automático": ajusta sozinho pelo celular (tela estreita diminui um pouco, tablet aumenta,
 *   e dentro do app respeita o tamanho de fonte escolhido no Android).
 * - A pessoa também escolhe: 85% até 150%.
 *
 * Como aplica:
 * - Dentro do app Android: muda só o tamanho das LETRAS (textZoom do Android). As telas de jogo
 *   continuam do mesmo tamanho, então nada sai da tela.
 * - No navegador (mesa pela internet sem o app): aumenta a página da mesa online inteira (ela se ajusta).
 */
const CHAVE = 'pif-letra'
export const NIVEIS = [0.85, 0.92, 1, 1.08, 1.16, 1.25, 1.35, 1.5]

type Ponte = { tamanhoLetra?: (p: number) => void; fonteDoSistema?: () => number }
const ponte = (): Ponte | null => (window as unknown as { PifAndroid?: Ponte }).PifAndroid ?? null
export const noApp = () => typeof ponte()?.tamanhoLetra === 'function'

function lerEscolha(): number | 'auto' {
  try {
    const v = localStorage.getItem(CHAVE)
    if (!v || v === 'auto') return 'auto'
    const n = Number(v)
    return n >= 0.8 && n <= 1.6 ? n : 'auto'
  } catch { return 'auto' }
}

/** Zoom automático pelo tamanho da tela (já em "pontos" do Android, então vale para qualquer DPI). */
export function zoomAutomatico(): number {
  const w = Math.min(window.screen?.width || window.innerWidth, window.innerWidth || 9999)
  let z = 1
  if (w < 330) z = 0.88
  else if (w < 360) z = 0.94
  else if (w >= 900) z = 1.2
  else if (w >= 700) z = 1.12
  // No app: soma com a fonte que a pessoa escolheu nas configurações do Android (com limite).
  if (noApp()) {
    let f = 1
    try { f = Number(ponte()!.fonteDoSistema?.()) || 1 } catch { /* sem ponte */ }
    z = z * Math.max(0.85, Math.min(1.4, f))
  }
  return Math.round(z * 100) / 100
}

const ouvintes = new Set<() => void>()
let escolha = lerEscolha()

export function zoomAtual(): number { return escolha === 'auto' ? zoomAutomatico() : escolha }
export function escolhaAtual(): number | 'auto' { return escolha }

/** Página só da mesa online (aberta no navegador, fora do app). */
const paginaSozinha = () => Boolean((window as unknown as { PIF_SOZINHA?: boolean }).PIF_SOZINHA)

export function aplicar() {
  const z = zoomAtual()
  const html = document.documentElement
  html.dataset.pifZoom = String(z)
  if (noApp()) {
    html.style.removeProperty('zoom')
    try { ponte()!.tamanhoLetra!(Math.round(z * 100)) } catch { /* ponte antiga */ }
  } else if (paginaSozinha() || z <= 1) {
    // A mesa online se ajusta a qualquer tamanho; diminuir também é seguro nas telas antigas.
    html.style.setProperty('zoom', String(z))
  } else {
    // Tela antiga aberta no navegador (convidado do Wi-Fi): aumenta só a mesa online, se estiver aberta.
    html.style.removeProperty('zoom')
  }
  const online = document.getElementById('pif-online')
  if (online) {
    if (!noApp() && !paginaSozinha() && z > 1) online.style.setProperty('zoom', String(z))
    else online.style.removeProperty('zoom')
  }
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
  ;(window as unknown as { PifTela: unknown }).PifTela = { mudar, escolher, zoomAtual, escolhaAtual, ouvir, aplicar, noApp, NIVEIS }
}
