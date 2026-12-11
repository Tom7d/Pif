// Pif da Mesa — abertura do baralho e embaralhada antes de cada partida.
// Mostra as 104 cartas (2 baralhos, sem coringa) viradas pra cima, separadas por
// baralho e naipe, pra todo mundo conferir. Depois junta tudo num monte e embaralha.
// O sorteio de verdade continua no jogo (cada carta existe uma vez só e o app só
// troca a ordem delas com o sorteio seguro do celular). Isto aqui é a parte visual.
(function () {
  var NAIPES = [['S', '♠'], ['H', '♥'], ['D', '♦'], ['C', '♣']]
  var VALOR = function (r) { return r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r) }
  var ativo = null

  var css = document.createElement('style')
  css.textContent = [
    '.pifx{position:fixed;inset:0;z-index:99999;background:radial-gradient(circle at 50% 40%,#1f6b45,#0d3a24 75%);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--ui,system-ui,sans-serif);color:#fff;overflow:hidden;transition:opacity .35s}',
    '.pifx.sai{opacity:0}',
    '.pifx-titulo{font-size:18px;font-weight:800;margin:0 0 4px;text-shadow:0 2px 6px #0008}',
    '.pifx-sub{font-size:13px;opacity:.85;margin:0 0 10px;text-align:center;padding:0 16px}',
    '.pifx-mesa{position:relative;width:min(96vw,560px);height:min(62vh,440px)}',
    '.pifx-c{position:absolute;left:0;top:0;width:var(--w);height:calc(var(--w)*1.4);border-radius:4px;background:#fff;color:#1d1d1d;box-shadow:0 1px 3px #0007;font-weight:800;font-size:calc(var(--w)*.42);line-height:1;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:transform .7s cubic-bezier(.3,.8,.3,1);will-change:transform;backface-visibility:hidden}',
    '.pifx-c.v{color:#c0392b}',
    '.pifx-c i{font-style:normal;font-size:1.05em}',
    '.pifx-c.costas{background:repeating-linear-gradient(45deg,#8e2a2a 0 4px,#b33c3c 4px 8px);border:2px solid #fff;color:transparent}',
    '.pifx-c.costas *{visibility:hidden}',
    '.pifx-rot{position:absolute;font-size:11px;font-weight:700;opacity:.8;transition:opacity .4s}',
    '.pifx-cont{margin-top:10px;font-size:14px;font-weight:700;background:#0005;border-radius:999px;padding:6px 14px}',
    '.pifx-pular{margin-top:10px;background:#fff2;border:1px solid #fff6;color:#fff;border-radius:999px;padding:7px 16px;font-size:13px}'
  ].join('')
  document.head.appendChild(css)

  function espera(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }

  function fechar(raiz) {
    if (!raiz || !raiz.parentNode) return
    raiz.classList.add('sai')
    if (raiz.__fim) raiz.__fim()
    setTimeout(function () { raiz.remove() }, 350)
    if (ativo === raiz) ativo = null
  }

  // Embaralhada "de verdade" na tela: corta o monte em duas metades e intercala (riffle).
  function riffle(ordem) {
    var meio = Math.floor(ordem.length / 2) + Math.floor(Math.random() * 9) - 4
    var a = ordem.slice(0, meio), b = ordem.slice(meio), res = []
    while (a.length || b.length) {
      var pega = (!b.length || (a.length && Math.random() < a.length / (a.length + b.length))) ? a : b
      var n = 1 + Math.floor(Math.random() * 3)
      while (n-- && pega.length) res.push(pega.shift())
    }
    return res
  }

  // Devolve uma Promise que termina quando a animação acaba (ou quando tocam em Pular).
  // O jogo espera por ela antes de distribuir as cartas.
  window.pifEmbaralhar = function () {
    var terminou
    var pronto = new Promise(function (r) { terminou = r })
    try {
      if (ativo) fechar(ativo)
      var raiz = document.createElement('div')
      raiz.className = 'pifx'
      raiz.innerHTML = '<p class="pifx-titulo">Abrindo os baralhos</p>' +
        '<p class="pifx-sub">2 baralhos · 104 cartas · cada carta aparece só 2 vezes</p>' +
        '<div class="pifx-mesa"></div><div class="pifx-cont"></div>' +
        '<button type="button" class="pifx-pular">Pular</button>'
      document.body.appendChild(raiz)
      ativo = raiz
      raiz.__fim = terminou
      var mesa = raiz.querySelector('.pifx-mesa')
      var titulo = raiz.querySelector('.pifx-titulo')
      var sub = raiz.querySelector('.pifx-sub')
      var cont = raiz.querySelector('.pifx-cont')
      var cancelado = false
      raiz.querySelector('.pifx-pular').onclick = function () { cancelado = true; fechar(raiz) }

      var W = mesa.clientWidth, H = mesa.clientHeight
      // 13 colunas x 8 linhas (baralho 1: 4 naipes, baralho 2: 4 naipes).
      var cw = Math.min((W - 12 * 3) / 13, (H - 28 - 7 * 4) / 8 / 1.4)
      var gapX = (W - cw * 13) / 12, ch = cw * 1.4, gapY = 4
      var topo = (H - (ch * 8 + gapY * 7 + 14)) / 2
      mesa.style.setProperty('--w', cw + 'px')

      var cartas = []
      for (var b = 0; b < 2; b++) {
        var rot = document.createElement('span')
        rot.className = 'pifx-rot'
        rot.textContent = 'Baralho ' + (b + 1)
        rot.style.left = '0px'
        rot.style.top = (topo + b * (4 * (ch + gapY) + 14) - 13) + 'px'
        mesa.appendChild(rot)
        for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) {
          var el = document.createElement('div')
          var nai = NAIPES[s]
          el.className = 'pifx-c costas' + (nai[0] === 'H' || nai[0] === 'D' ? ' v' : '')
          el.innerHTML = VALOR(r) + '<i>' + nai[1] + '</i>'
          el.setAttribute('aria-label', VALOR(r) + nai[1] + ' do baralho ' + (b + 1))
          var linha = b * 4 + s
          var x = (r - 1) * (cw + gapX)
          var y = topo + linha * (ch + gapY) + (b ? 14 : 0)
          el.style.transform = 'translate(' + (W / 2 - cw / 2) + 'px,' + (H / 2 - ch / 2) + 'px)'
          mesa.appendChild(el)
          cartas.push({ el: el, x: x, y: y, chave: r + nai[0] })
        }
      }

            ;(async function () {
        await espera(60)
        // 1) Abre os baralhos: cada carta vai pro seu lugar e vira pra cima.
        cartas.forEach(function (c, i) {
          setTimeout(function () {
            if (cancelado) return
            c.el.classList.remove('costas')
            c.el.style.transitionDelay = '0ms'
            c.el.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px)'
            cont.textContent = (i + 1) + ' de 104 cartas'
          }, i * 14)
        })
        await espera(104 * 14 + 1500)
        if (cancelado) return
        // Conferência: mostra que cada carta existe exatamente 2 vezes.
        var conta = {}
        cartas.forEach(function (c) { conta[c.chave] = (conta[c.chave] || 0) + 1 })
        var ok = Object.keys(conta).length === 52 && Object.keys(conta).every(function (k) { return conta[k] === 2 })
        cont.textContent = ok ? '✔ 52 cartas diferentes, 2 de cada' : 'Conferindo...'
        await espera(1100)
        if (cancelado) return
        // 2) Vira e junta tudo num monte.
        titulo.textContent = 'Embaralhando'
        sub.textContent = 'As mesmas 104 cartas, só muda a ordem'
        Array.prototype.forEach.call(mesa.querySelectorAll('.pifx-rot'), function (e) { e.style.opacity = '0' })
        var Z = Math.min(2.4, 70 / cw)  // monte maior pra dar pra ver a embaralhada
        var ordem = cartas.slice()
        ordem.forEach(function (c, i) {
          c.el.classList.add('costas')
          c.el.style.zIndex = i
          c.el.style.transform = 'translate(' + (W / 2 - cw / 2) + 'px,' + (H / 2 - ch / 2 - i * 0.25 * Z) + 'px) scale(' + Z + ')'
        })
        await espera(800)
        // 3) Três embaralhadas (corta em duas metades e intercala).
        for (var vez = 1; vez <= 3 && !cancelado; vez++) {
          cont.textContent = 'Embaralhada ' + vez + ' de 3'
          var meio = Math.floor(ordem.length / 2)
          ordem.forEach(function (c, i) {
            var lado = i < meio ? -1 : 1
            c.el.style.transform = 'translate(' + (W / 2 - cw / 2 + lado * cw * 1.5 * Z) + 'px,' + (H / 2 - ch / 2 - (i % meio) * 0.25 * Z) + 'px) rotate(' + (lado * 10) + 'deg) scale(' + Z + ')'
          })
          await espera(500)
          ordem = riffle(ordem)
          ordem.forEach(function (c, i) {
            c.el.style.zIndex = i
            c.el.style.transform = 'translate(' + (W / 2 - cw / 2) + 'px,' + (H / 2 - ch / 2 - i * 0.25 * Z) + 'px) scale(' + Z + ')'
          })
          await espera(550)
        }
        if (cancelado) return
        cont.textContent = 'Pronto! Distribuindo...'
        await espera(450)
        fechar(raiz)
      })()
    } catch (e) {
      terminou()
    }
    return pronto
  }
})()
