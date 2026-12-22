// Conserto do modo escuro do app antigo.
// 1) Regras de CSS para os casos conhecidos (botão principal com letra cinza, números verde-escuros).
// 2) Uma rede de segurança: no modo escuro, qualquer texto que ficar quase da cor do fundo
//    ganha uma cor clara. Assim telas que ninguém testou também ficam legíveis.
;(function () {
  var css = [
    '[data-theme=escuro] .button-primary,[data-theme=escuro] .button-primary *{color:#f3f8f4!important}',
    '[data-theme=escuro] .button-primary:hover{background:color-mix(in srgb,var(--forest) 78%,#ffffff)!important}',
    '[data-theme=escuro] .button-primary:disabled,[data-theme=escuro] .button-primary:disabled *{color:#f3f8f4b3!important}',
    '[data-theme=escuro] .brand-light{color:#a9b4ab}'
  ].join('\n')
  function porCss() {
    if (document.getElementById('pif-tema-escuro')) return
    var s = document.createElement('style')
    s.id = 'pif-tema-escuro'
    s.textContent = css
    document.head.appendChild(s)
  }

  function lum(c) {
    var m = c.match(/[\d.]+/g)
    if (!m) return null
    if (m.length > 3 && Number(m[3]) < 0.3) return null
    var f = function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2])
  }
  function fundo(el) {
    for (var e = el; e && e !== document.documentElement; e = e.parentElement) {
      var s = getComputedStyle(e)
      var l = lum(s.backgroundColor)
      if (l !== null) return l
      if (s.backgroundImage !== 'none') return null // imagem/gradiente: não dá para saber, deixa como está
    }
    return lum(getComputedStyle(document.body).backgroundColor)
  }
  function temTexto(el) {
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i]
      if (n.nodeType === 3 && n.textContent.trim()) return true
    }
    return false
  }
  function conferir() {
    if (document.documentElement.dataset.theme !== 'escuro') return
    var todos = document.body ? document.body.getElementsByTagName('*') : []
    for (var i = 0; i < todos.length; i++) {
      var el = todos[i]
      if (el.dataset.pifCor || !temTexto(el) || el.closest('.po-raiz')) continue
      var s = getComputedStyle(el)
      var lt = lum(s.color)
      if (lt === null || lt > 0.18) continue // texto já é claro
      var lf = fundo(el)
      if (lf === null || lf > 0.12) continue // fundo claro (ex.: cartas brancas): letra escura está certa
      if ((Math.max(lt, lf) + 0.05) / (Math.min(lt, lf) + 0.05) >= 3) continue
      el.style.setProperty('color', '#e6eee8', 'important')
      el.dataset.pifCor = '1'
    }
  }
  // Se a pessoa voltar para o tema claro, tira os consertos.
  function limpar() {
    if (document.documentElement.dataset.theme === 'escuro') return
    var marcados = document.querySelectorAll('[data-pif-cor]')
    for (var i = 0; i < marcados.length; i++) { marcados[i].style.removeProperty('color'); delete marcados[i].dataset.pifCor }
  }

  var agendado = false
  function agendar() {
    if (agendado) return
    agendado = true
    setTimeout(function () { agendado = false; limpar(); conferir() }, 250)
  }
  function iniciar() {
    porCss()
    agendar()
    new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true })
    new MutationObserver(agendar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar)
  else iniciar()
})()
