// Pif da Mesa 1.7.9 — ajudas usadas pelas mudanças no app.
(function () {
  // ---------- Código curto da sala ----------
  // O celular do anfitrião só aceita códigos de 8 letras. A sala nova usa 4 letras
  // sorteadas + "2222" no fim; na tela e no link aparecem só as 4 primeiras.
  var LETRAS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  var FIM = '2222'
  window.pifNovoCodigo = function () {
    var b = crypto.getRandomValues(new Uint8Array(4))
    return Array.from(b, function (x) { return LETRAS[x % 32] }).join('') + FIM
  }
  window.pifLongo = function (c) {
    c = String(c == null ? '' : c).trim().toUpperCase()
    return /^[2-9A-HJ-NP-Z]{4}$/.test(c) ? c + FIM : c
  }
  window.pifCurto = function (c) {
    c = String(c == null ? '' : c)
    return c.length === 8 && c.slice(4) === FIM ? c.slice(0, 4) : c
  }

  // ---------- Menos lag na mesa online ----------
  // Guarda a última versão da mesa que chegou, pra ação não precisar ler de novo antes
  // de salvar (se alguém salvou antes, o servidor recusa e o app relê).
  window.pifGuardaMesa = function (versao, mesa) {
    window.__pifCache = { v: versao, room: mesa }
  }
  window.pifMesaGuardada = function (codigo) {
    var c = window.__pifCache
    if (!c || !c.room || c.room.code !== String(codigo).toUpperCase()) return null
    return { version: c.v, room: JSON.parse(JSON.stringify(c.room)) }
  }
  // O resumo da mesa (lista e histórico) é gravado no máximo a cada 2,5 s.
  var timers = {}
  window.pifDepois = function (chave, fn) {
    clearTimeout(timers[chave])
    timers[chave] = setTimeout(fn, 2500)
  }

  // ---------- Organizar a mão ----------
  // Junta as cartas soltas que podem virar jogo: mesmo número (trinca) e mesmo naipe
  // em sequência. Ex.: 5♠ 5♦ 6♦ — o 5♦ fica no meio, ligado aos dois.
  window.pifAgrupar = function (cartas, liga) {
    var n = cartas.length
    var viz = cartas.map(function () { return [] })
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      if (liga(cartas[i], cartas[j])) { viz[i].push(j); viz[j].push(i) }
    }
    var visto = new Array(n).fill(false)
    var grupos = []
    for (var s = 0; s < n; s++) {
      if (visto[s]) continue
      var comp = [], fila = [s]
      visto[s] = true
      while (fila.length) {
        var a = fila.shift(); comp.push(a)
        viz[a].forEach(function (b) { if (!visto[b]) { visto[b] = true; fila.push(b) } })
      }
      grupos.push(comp)
    }
    var mesmoNumero = function (a, b) { return cartas[a].rank === cartas[b].rank }
    function ordenar(comp) {
      if (comp.length === 1) return comp
      var dentro = {}
      comp.forEach(function (x) { dentro[x] = true })
      var usado = {}
      var livres = function (x) { return viz[x].filter(function (y) { return dentro[y] && !usado[y] }) }
      // começa pela ponta: a carta com menos ligações; empate: a que liga por número
      // (a trinca fica à esquerda e a sequência à direita).
      var inicio = comp.slice().sort(function (a, b) {
        var d = viz[a].length - viz[b].length
        if (d) return d
        var na = viz[a].some(function (y) { return mesmoNumero(a, y) }) ? 0 : 1
        var nb = viz[b].some(function (y) { return mesmoNumero(b, y) }) ? 0 : 1
        return na - nb || cartas[a].rank - cartas[b].rank
      })[0]
      var ordem = [inicio]
      usado[inicio] = true
      while (ordem.length < comp.length) {
        var atual = ordem[ordem.length - 1]
        var opcoes = livres(atual)
        if (!opcoes.length) {
          // volta até achar uma carta já posta que ainda tem vizinho livre
          for (var k = ordem.length - 1; k >= 0 && !opcoes.length; k--) opcoes = livres(ordem[k])
          if (!opcoes.length) opcoes = comp.filter(function (x) { return !usado[x] })
        }
        opcoes.sort(function (a, b) {
          var d = livres(a).length - livres(b).length
          if (d) return d
          var sa = mesmoNumero(atual, a) ? 0 : 1, sb = mesmoNumero(atual, b) ? 0 : 1
          return sa - sb || cartas[a].rank - cartas[b].rank
        })
        ordem.push(opcoes[0])
        usado[opcoes[0]] = true
      }
      // trinca (mesmo número) à esquerda, sequência (mesmo naipe) à direita
      var L = ordem.length
      if (L > 2 && !mesmoNumero(ordem[0], ordem[1]) && mesmoNumero(ordem[L - 2], ordem[L - 1])) ordem.reverse()
      return ordem
    }
    grupos = grupos.map(ordenar)
    // grupos maiores primeiro; as cartas sem ligação ficam no fim, na ordem de naipe
    grupos.sort(function (a, b) { return (b.length > 1) - (a.length > 1) || b.length - a.length })
    var saida = []
    grupos.forEach(function (g) { g.forEach(function (x) { saida.push(cartas[x]) }) })
    return saida
  }
})()
