// Botão VOLTAR (do Android e do navegador) para o app todo: tela antiga e mesa pela internet.
//
// Regra combinada com o Tom: todo voltar que SAI de uma tela pergunta antes.
// - Janela, menu, ajuda, tutorial ou painel aberto: só fecha (não sai de lugar nenhum).
// - Sair de uma tela (mesa, histórico, configurações, treino...): pergunta "Voltar para ...?".
// - Na tela inicial: o app pergunta se quer sair do Pif da Mesa.
//
// window.pifVoltar() devolve:
//   'ok'                 → já fez (fechou algo)
//   'perguntar|<texto>'  → o app mostra a pergunta; se a pessoa disser sim, chama window.pifVoltarSim()
//   ''                   → está na tela inicial (o app pergunta se quer sair)

type Acao = () => void
let pendente: Acao | null = null

const visivel = (el: Element | null): el is HTMLElement => Boolean(el && (el as HTMLElement).offsetParent !== null)
const clicar = (el: Element | null) => { (el as HTMLElement | null)?.click() }
const texto = (el: Element) => (el.textContent || '').replace(/\s+/g, ' ').trim()

function perguntar(pergunta: string, acao: Acao) {
  pendente = acao
  return `perguntar|${pergunta}`
}

/** Mesa pela internet (aberta por cima do app ou no navegador). */
function voltarOnline(po: HTMLElement): string | null {
  // coisas abertas por cima: só fecham
  const tut = po.querySelector('.po-tut')
  if (tut) { clicar(tut.querySelector('button')); return 'ok' } // "Pular tutorial"
  const modais = po.querySelectorAll('.po-fundo')
  if (modais.length) { clicar(modais[modais.length - 1]); return 'ok' }
  const prof = po.querySelector('.po-professor')
  if (prof) { clicar(prof); return 'ok' }
  if (po.querySelector('[data-pif-fechar]')) { clicar(po.querySelector('.po-rodape button')); return 'ok' }
  const volta = po.querySelector('[data-pif-voltar]')
  if (visivel(volta)) { clicar(volta); return 'ok' }
  // sair de uma tela: pergunta
  const x = po.querySelector('.po-topo .po-x')
  if (!x) return null // página do navegador, na tela inicial
  if (po.querySelector('.po-mesa')) {
    const treino = /Treino/.test(texto(po.querySelector('.po-topo b') ?? po))
    return perguntar(treino ? 'Sair do treino?' : 'Sair da mesa? Você pode voltar depois com o mesmo código.', () => clicar(x))
  }
  return perguntar('Fechar o Pif pela internet e voltar para o início?', () => clicar(x))
}

/** Telas antigas do app (mesa do Wi-Fi, histórico, configurações, treino com cartas...). */
function voltarApp(): string {
  // janelas abertas: fecham
  const modais = document.querySelectorAll('.modal-backdrop')
  if (modais.length) {
    const m = modais[modais.length - 1]
    const fechar = m.querySelector('[aria-label="Fechar"],.modal-close,.icon-button')
    clicar(fechar ?? m)
    return 'ok'
  }
  // botão "← Voltar para a mesa" (Rodadas, Acertos, Histórico da mesa)
  const marcado = document.querySelector('[data-pif-voltar]')
  if (visivel(marcado)) return perguntar('Voltar para a mesa?', () => clicar(marcado))
  // botões de voltar das telas antigas
  const botoes = Array.from(document.querySelectorAll('button,a')).filter(visivel)
  const voltar = botoes.find((b) => /^(←\s*)?Voltar( ao início| para a mesa)?$/.test(texto(b)))
  if (voltar) return perguntar(/mesa/.test(texto(voltar)) ? 'Voltar para a mesa?' : 'Voltar para o início?', () => clicar(voltar))
  // dentro de uma mesa do Wi-Fi: o botão "Sair" do topo
  const sair = botoes.find((b) => texto(b) === 'Sair' || b.getAttribute('aria-label') === 'Sair')
  if (sair) return perguntar('Sair da mesa e voltar para o início?', () => clicar(sair))
  return ''
}

export function pifVoltar(): string {
  try {
    const po = document.getElementById('pif-online')
    if (po) {
      const r = voltarOnline(po)
      if (r !== null) return r
    }
    return voltarApp()
  } catch {
    return ''
  }
}

export function pifVoltarSim() {
  const a = pendente
  pendente = null
  try { a?.() } catch { /* nada */ }
}

/** No navegador (sem o app): segura o botão voltar e faz a mesma coisa, perguntando com confirm(). */
function prenderVoltarDoNavegador() {
  if ((window as unknown as { PifAndroid?: unknown }).PifAndroid) return // no app, quem cuida é o Android
  try { history.pushState({ pif: 1 }, '') } catch { return }
  window.addEventListener('popstate', () => {
    const r = pifVoltar()
    if (r.startsWith('perguntar|')) {
      if (window.confirm(r.slice('perguntar|'.length))) pifVoltarSim()
      else pendente = null
    } else if (r === '') {
      if (window.confirm('Sair do Pif da Mesa?')) { history.back(); return }
    }
    try { history.pushState({ pif: 1 }, '') } catch { /* nada */ }
  })
}

let iniciado = false
export function iniciarVoltar() {
  if (iniciado) return
  iniciado = true
  Object.assign(window, { pifVoltar, pifVoltarSim })
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prenderVoltarDoNavegador)
  else prenderVoltarDoNavegador()
}
