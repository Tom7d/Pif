// Ajustes da tela antiga do app:
// - conserto do modo escuro;
// - estilo do botão "← Voltar";
// - opção de tamanho da letra nas Configurações (usa window.PifTela, que vem do online.js).
// Conserto do modo escuro do app antigo.
// 1) Regras de CSS para os casos conhecidos (botão principal com letra cinza, números verde-escuros).
// 2) Uma rede de segurança: no modo escuro, qualquer texto que ficar quase da cor do fundo
//    ganha uma cor clara. Assim telas que ninguém testou também ficam legíveis.
// Fichas: o app mostra valores em fichas, nunca em dinheiro. 1 = "1 ficha", 2.5 = "2,5 fichas".
window.pifFichas = function (n) {
  var v = Math.round((Number(n) || 0) * 100) / 100
  var txt = Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  return (v < 0 ? '-' : '') + txt + (Math.abs(v) === 1 ? ' ficha' : ' fichas')
}
;(function () {
  var css = [
    '[data-theme=escuro] .button-primary,[data-theme=escuro] .button-primary *{color:#f3f8f4!important}',
    '[data-theme=escuro] .button-primary:hover{background:color-mix(in srgb,var(--forest) 78%,#ffffff)!important}',
    '[data-theme=escuro] .button-primary:disabled,[data-theme=escuro] .button-primary:disabled *{color:#f3f8f4b3!important}',
    '[data-theme=escuro] .brand-light{color:#a9b4ab}',
    // O tamanho agora é escolhido em "Tamanho da letra"; o antigo "Letra maior" sai de cena.
    '.pif-app[data-size=grande] #root{zoom:1!important}',
    '.pif-voltar{display:inline-flex;align-items:center;gap:6px;margin:4px 0 10px;padding:10px 14px;border-radius:999px;border:1px solid #1b402d33;background:#ffffffcc;color:#1b402d;font:700 15px system-ui,sans-serif;cursor:pointer}',
    '[data-theme=escuro] .pif-voltar{background:#232c25;color:#e6eee8;border-color:#ffffff22}',
    '.pif-letra{margin:10px 0 4px;padding:12px;border-radius:14px;border:1px solid #1b402d22;background:#ffffff99;font:600 15px system-ui,sans-serif;color:inherit}',
    '[data-theme=escuro] .pif-letra{background:#1f2620;border-color:#ffffff1f}',
    '.pif-letra b{display:block;margin-bottom:4px}.pif-letra small{display:block;opacity:.75;margin-bottom:8px;font-weight:400}',
    '.pif-letra .l{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.pif-letra button{min-width:48px;padding:8px 12px;border-radius:10px;border:1px solid #1b402d44;background:#fff;color:#1b402d;font:800 16px system-ui,sans-serif}',
    '[data-theme=escuro] .pif-letra button{background:#2a332b;color:#e6eee8;border-color:#ffffff2a}',
    '.pif-letra button.on{background:#1b402d;color:#fff}',
    '.pif-letra span{min-width:52px;text-align:center;font-weight:800}',
    '.pif-credito{display:block;margin:10px auto 0;border:0;background:none;color:inherit;opacity:.7;font:600 12px system-ui,sans-serif;text-decoration:underline dotted;cursor:pointer}',
    '.pif-sobre-config{margin-top:14px}'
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


  // ---------- tamanho da letra nas Configurações ----------
  function caixaLetra() {
    var T = window.PifTela
    var d = document.createElement('div')
    d.className = 'pif-letra'
    d.innerHTML = '<b>Tamanho da letra e da tela</b><small>No automático o app se ajusta ao tamanho do celular. Use A− e A+ para escolher.</small>' +
      '<div class="l"><button type="button" data-a="-1" aria-label="Diminuir letra">A−</button><span></span><button type="button" data-a="1" aria-label="Aumentar letra">A+</button><button type="button" data-a="auto">Automático</button></div>'
    function mostrar() {
      d.querySelector('span').textContent = Math.round(T.zoomAtual() * 100) + '%'
      d.querySelector('[data-a=auto]').className = T.escolhaAtual() === 'auto' ? 'on' : ''
    }
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('button')
      if (!a) return
      var v = a.getAttribute('data-a')
      if (v === 'auto') T.escolher('auto'); else T.mudar(Number(v))
      mostrar()
    })
    T.ouvir(mostrar)
    mostrar()
    return d
  }
  function porLetraNasConfig() {
    // Só dentro do app Android (lá a letra muda sem quebrar as telas). No navegador fica o "Letra maior" de sempre.
    if (!window.PifTela || !window.PifTela.noApp() || document.querySelector('.pif-letra')) return
    document.documentElement.classList.add('pif-app')
    var alvo = null
    var tudo = document.querySelectorAll('strong,span,b,label,p,div')
    for (var i = 0; i < tudo.length; i++) {
      if (tudo[i].childElementCount === 0 && tudo[i].textContent.trim() === 'Letra maior') { alvo = tudo[i]; break }
    }
    if (!alvo) return
    var linha = alvo.closest('label') || alvo.parentElement
    if (!linha || !linha.parentElement) return
    linha.style.display = 'none'
    linha.parentElement.insertBefore(caixaLetra(), linha)
  }

  // (O voltar do Android/navegador agora fica em online/src/voltar.ts: window.pifVoltar)

  // ---------- crédito e "Sobre" (criado por Tom7D) ----------
  function botaoSobre(classe, texto) {
    var b = document.createElement('button')
    b.type = 'button'
    b.className = classe
    b.textContent = texto
    b.addEventListener('click', function () { if (window.PifOnline && window.PifOnline.sobre) window.PifOnline.sobre() })
    return b
  }
  // Logo do Pif Royale (da época) no lugar do naipe do topo do app. Só CSS: não mexe nas telas.
  function porLogoNoTopo() {
    if (document.getElementById('pif-logo-topo') || !window.PifOnline || !window.PifOnline.logo) return
    var st = document.createElement('style')
    st.id = 'pif-logo-topo'
    st.textContent = '.brand-mark{background:url(' + window.PifOnline.logo() + ') center/cover no-repeat!important;border-radius:8px!important;overflow:hidden;box-shadow:0 2px 6px #0006}.brand-mark>*{visibility:hidden}'
    document.head.appendChild(st)
  }
  function porCreditos() {
    if (!window.PifOnline || !window.PifOnline.sobre) return
    porLogoNoTopo()
    // Configurações: botão "Sobre" no fim do painel
    var painel = document.querySelector('.settings-panel')
    if (painel && !painel.querySelector('.pif-sobre-config')) painel.appendChild(botaoSobre('button button-secondary full-button pif-sobre-config', 'ℹ️ Sobre o Pif Royale · criado por Tom7D'))
    // Tela inicial: crédito discreto no rodapé
    var tudo = document.querySelectorAll('p,small,span,div')
    for (var i = 0; i < tudo.length; i++) {
      var el = tudo[i]
      if (el.childElementCount === 0 && /ficam salvos no celular do anfitri/.test(el.textContent || '') && !(el.nextElementSibling && el.nextElementSibling.classList.contains('pif-credito'))) {
        el.parentElement.insertBefore(botaoSobre('pif-credito', '♠ Pif Royale · criado por Tom7D · ℹ️ Sobre'), el.nextSibling)
        break
      }
    }
  }

  var agendado = false
  function agendar() {
    if (agendado) return
    agendado = true
    setTimeout(function () { agendado = false; limpar(); conferir(); porLetraNasConfig(); porCreditos() }, 250)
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
