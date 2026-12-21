// Pif da Mesa 1.8.0 — continuar os saldos de uma mesa anterior pela foto do resultado.
//
// 1. A foto do resultado (a imagem que o app gera no fim) ganha um QR code no rodapé com os saldos.
//    O QR aguenta a foto ser mandada pelo WhatsApp (que diminui e comprime a imagem).
// 2. Na mesa nova, o anfitrião toca em "📷 Saldos da foto", escolhe a foto e o app lança um acerto
//    para cada jogador com o saldo que ele tinha. Só registra os valores: não cobra nem paga nada.
(function () {
  var PREFIXO = 'PIFDAMESA1:'

  function paraBase64(texto) {
    var bytes = new TextEncoder().encode(texto), bin = ''
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    return btoa(bin)
  }
  function deBase64(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length)
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new TextDecoder().decode(bytes)
  }
  function normal(nome) { return String(nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '') }
  function dinheiro(centavos) { return (centavos < 0 ? '-' : '') + 'R$ ' + (Math.abs(centavos) / 100).toFixed(2).replace('.', ',') }
  function diaMes(iso) { var d = new Date(iso); return isNaN(d) ? '' : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') }
  function etiqueta(texto) { var h = 0; for (var i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0; return h.toString(36).slice(0, 5) }

  // ---------- 1. QR code na foto do resultado ----------
  // canvas: a imagem pronta; room: a mesa; jogadores: os da foto; saldos: Map(id → reais)
  window.pifComQr = function (canvas, room, jogadores, saldos) {
    try {
      if (!window.PifQrcode || !jogadores || !jogadores.length) return canvas
      var dados = {
        v: 1,
        n: String(room.name || '').slice(0, 40),
        d: room.finishedAt || room.startedAt || room.createdAt || new Date().toISOString(),
        c: room.code,
        j: jogadores.slice(0, 20).map(function (p) { return [String(p.name).slice(0, 24), Math.round((saldos.get(p.id) || 0) * 100), p.avatar || ''] }),
      }
      var qr = window.PifQrcode(0, 'M')
      qr.addData(PREFIXO + paraBase64(JSON.stringify(dados)), 'Byte')
      qr.make()
      var n = qr.getModuleCount(), lado = 300, cel = Math.floor(lado / (n + 8)), tam = cel * (n + 8)
      var extra = tam + 110
      var novo = document.createElement('canvas')
      novo.width = canvas.width; novo.height = canvas.height + extra
      var g = novo.getContext('2d')
      g.fillStyle = '#f4f5f1'; g.fillRect(0, 0, novo.width, novo.height)
      g.drawImage(canvas, 0, 0)
      var x0 = 64, y0 = canvas.height + 10
      g.fillStyle = '#ffffff'; g.fillRect(x0, y0, tam, tam)
      g.fillStyle = '#000000'
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(x0 + (c + 4) * cel, y0 + (r + 4) * cel, cel, cel)
      var tx = x0 + tam + 36, fonte = '"Trebuchet MS", "Segoe UI", Roboto, sans-serif'
      g.fillStyle = '#1b402d'; g.font = 'bold 32px ' + fonte
      g.fillText('Continuar numa mesa nova', tx, y0 + 70)
      g.fillStyle = '#5b6b5f'; g.font = '26px ' + fonte
      g.fillText('Na mesa nova, o anfitrião toca em', tx, y0 + 120)
      g.fillText('📷 Saldos da foto e escolhe esta', tx, y0 + 158)
      g.fillText('imagem. Os saldos entram como', tx, y0 + 196)
      g.fillText('acerto de cada jogador.', tx, y0 + 234)
      return novo
    } catch (e) {
      return canvas
    }
  }

  // ---------- 2. Ler a foto ----------
  function lerQr(arquivo) {
    return new Promise(function (ok, erro) {
      var img = new Image(), url = URL.createObjectURL(arquivo)
      img.onload = function () {
        URL.revokeObjectURL(url)
        var tentativas = [1, 1400 / Math.max(img.width, img.height), 900 / Math.max(img.width, img.height)]
        for (var t = 0; t < tentativas.length; t++) {
          var esc = Math.min(1, tentativas[t])
          var w = Math.max(1, Math.round(img.width * esc)), h = Math.max(1, Math.round(img.height * esc))
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h
          var g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h)
          // o QR fica no rodapé: procura primeiro na parte de baixo (mais rápido e mais certeiro)
          var partes = [[Math.floor(h * 0.6), h], [0, h]]
          for (var p = 0; p < partes.length; p++) {
            var y = partes[p][0], alt = partes[p][1] - y
            var achou = window.PifJsQR(g.getImageData(0, y, w, alt).data, w, alt, { inversionAttempts: 'dontInvert' })
            if (achou && achou.data && achou.data.indexOf(PREFIXO) === 0) {
              try { return ok(JSON.parse(deBase64(achou.data.slice(PREFIXO.length)))) } catch (e) { return erro(new Error('O QR code da foto está estragado.')) }
            }
          }
        }
        erro(new Error('Não achei o QR code do Pif da Mesa nesta foto. Use a foto do resultado gerada pelo app (versão 1.8.0 ou mais nova).'))
      }
      img.onerror = function () { URL.revokeObjectURL(url); erro(new Error('Não consegui abrir essa imagem.')) }
      img.src = url
    })
  }

  // ---------- 3. Botão e painel na mesa ----------
  function meuId() { try { return localStorage.getItem('pif-device-id') || '' } catch (e) { return '' } }
  function mesaAtual() {
    var c = window.__pifCache, hash = (location.hash || '').replace('#', '')
    if (!c || !c.room || !hash) return null
    var codigo = window.pifLongo ? window.pifLongo(hash) : hash.toUpperCase()
    return c.room.code === codigo ? c.room : null
  }

  var botao = null, painel = null
  function atualizarBotao() {
    var room = mesaAtual()
    var mostrar = !!room && room.status !== 'finished' && room.hostUserId === meuId() && !painel
    if (!mostrar) { if (botao) botao.style.display = 'none'; return }
    if (!botao) {
      botao = document.createElement('button')
      botao.type = 'button'
      botao.textContent = '📷 Saldos da foto'
      botao.style.cssText = 'position:fixed;left:12px;bottom:78px;z-index:9998;border:0;border-radius:999px;padding:9px 14px;background:#1b402d;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 2px 10px #0005'
      botao.onclick = abrirPainel
      document.body.appendChild(botao)
    }
    botao.style.display = 'block'
  }

  function el(tag, css, texto) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (texto != null) e.textContent = texto; return e }

  function abrirPainel() {
    if (painel) return
    if (botao) botao.style.display = 'none'
    painel = el('div', 'position:fixed;inset:0;z-index:99998;background:#000a;display:flex;align-items:flex-end;justify-content:center')
    var caixa = el('div', 'background:#fff;color:#202c24;width:100%;max-width:520px;max-height:88vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px;font:15px system-ui,sans-serif')
    painel.appendChild(caixa)
    document.body.appendChild(painel)
    caixa.appendChild(el('h3', 'margin:0 0 6px;font-size:18px', '📷 Trazer saldos de uma foto'))
    caixa.appendChild(el('p', 'margin:0 0 12px;color:#5b6b5f', 'Escolha a foto do resultado da mesa anterior. Cada jogador recebe um acerto com o saldo que tinha. Só registra os valores: ninguém paga nada pelo app.'))
    var corpo = el('div'); caixa.appendChild(corpo)
    var msg = el('p', 'color:#b3402a;font-weight:600;min-height:1em;margin:8px 0'); caixa.appendChild(msg)
    var linhaBotoes = el('div', 'display:flex;gap:8px;margin-top:10px'); caixa.appendChild(linhaBotoes)
    var fechar = el('button', 'flex:1;padding:11px;border-radius:10px;border:1px solid #c9d2cb;background:#fff;font-weight:600', 'Fechar')
    fechar.type = 'button'
    fechar.onclick = function () { painel.remove(); painel = null; atualizarBotao() }
    linhaBotoes.appendChild(fechar)
    var escolher = el('button', 'flex:2;padding:11px;border-radius:10px;border:0;background:#1b402d;color:#fff;font-weight:600', 'Escolher a foto')
    escolher.type = 'button'
    linhaBotoes.appendChild(escolher)
    var entrada = el('input'); entrada.type = 'file'; entrada.accept = 'image/*'; entrada.style.display = 'none'; caixa.appendChild(entrada)
    escolher.onclick = function () { entrada.click() }
    painel.onclick = function (e) { if (e.target === painel) fechar.onclick() }
    entrada.onchange = function () {
      var arq = entrada.files && entrada.files[0]
      if (!arq) return
      msg.textContent = 'Lendo a foto…'; msg.style.color = '#5b6b5f'
      lerQr(arq).then(function (dados) { msg.textContent = ''; mostrarSaldos(dados, corpo, msg, escolher) }, function (e) { msg.style.color = '#b3402a'; msg.textContent = e.message })
      entrada.value = ''
    }
  }

  function mostrarSaldos(dados, corpo, msg, escolher) {
    var room = mesaAtual()
    if (!room) { msg.textContent = 'Abra a mesa nova antes.'; return }
    corpo.innerHTML = ''
    var tag = etiqueta(JSON.stringify(dados.j) + dados.d)
    corpo.appendChild(el('p', 'margin:0 0 10px;font-weight:600', 'Mesa “' + (dados.n || 'anterior') + '” de ' + diaMes(dados.d) + ':'))
    var jogadores = (room.players || []).filter(function (p) { return p.inGame && !p.bot })
    var linhas = []
    dados.j.forEach(function (j) {
      var nome = j[0], centavos = Number(j[1]) || 0
      var linha = el('div', 'display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid #eef0ec')
      var info = el('div', 'flex:1;min-width:0')
      info.appendChild(el('div', 'font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', (j[2] ? j[2] + ' ' : '') + nome))
      info.appendChild(el('div', 'font-weight:700;color:' + (centavos > 0 ? '#24764a' : centavos < 0 ? '#b3402a' : '#5b6b5f'), dinheiro(centavos)))
      linha.appendChild(info)
      var sel = el('select', 'max-width:48%;padding:7px;border-radius:8px;border:1px solid #c9d2cb;font-size:14px')
      var nenhum = el('option', null, 'Ainda não entrou'); nenhum.value = ''; sel.appendChild(nenhum)
      jogadores.forEach(function (p) { var o = el('option', null, p.name); o.value = p.id; sel.appendChild(o) })
      var igual = jogadores.find(function (p) { return normal(p.name) === normal(nome) })
      if (igual) sel.value = igual.id
      var feito = (room.entries || []).some(function (e) { return e.description && e.description.indexOf('#' + tag) >= 0 && normal(e.description).indexOf(normal(nome)) >= 0 })
      if (feito) { sel.disabled = true; var ok = el('option', null, '✓ já lançado'); ok.value = '__feito'; sel.appendChild(ok); sel.value = '__feito' }
      linha.appendChild(sel)
      corpo.appendChild(linha)
      linhas.push({ nome: nome, centavos: centavos, sel: sel })
    })
    corpo.appendChild(el('p', 'margin:10px 0 0;color:#5b6b5f;font-size:13px', 'Confira quem é quem. Quem ainda não entrou na mesa pode ser lançado depois: é só abrir a foto de novo (o que já foi lançado não repete). A mesa só fecha quando os acertos somam zero, então lance o saldo de todo mundo da foto.'))
    escolher.textContent = 'Lançar saldos'
    escolher.onclick = function () { lancar(dados, tag, linhas, msg, escolher, corpo) }
  }

  function lancar(dados, tag, linhas, msg, botaoLancar, corpo) {
    var room = mesaAtual()
    if (!room) { msg.textContent = 'Abra a mesa nova antes.'; return }
    if (room.status !== 'playing') { msg.style.color = '#b3402a'; msg.textContent = 'Comece a partida primeiro (os acertos só podem ser lançados com a partida em andamento).'; return }
    if (room.activeRound) { msg.style.color = '#b3402a'; msg.textContent = 'Espere a rodada acabar: acertos só entram entre as rodadas.'; return }
    if (!window.pifAcao) { msg.textContent = 'Atualize o app.'; return }
    var usados = {}
    var fila = linhas.filter(function (l) { return l.sel.value && l.sel.value !== '__feito' && l.centavos !== 0 })
    for (var i = 0; i < fila.length; i++) {
      if (usados[fila[i].sel.value]) { msg.style.color = '#b3402a'; msg.textContent = 'Tem dois saldos para o mesmo jogador. Confira os nomes.'; return }
      usados[fila[i].sel.value] = true
    }
    if (!fila.length) { msg.style.color = '#5b6b5f'; msg.textContent = 'Nada para lançar agora.'; return }
    // confirmação na própria tela: o primeiro toque mostra o resumo, o segundo lança
    if (!botaoLancar.dataset.confirmar) {
      botaoLancar.dataset.confirmar = '1'
      botaoLancar.textContent = 'Confirmar ' + fila.length + (fila.length === 1 ? ' saldo' : ' saldos')
      msg.style.color = '#202c24'
      msg.textContent = 'Vai lançar: ' + fila.map(function (l) { return l.nome + ' ' + dinheiro(l.centavos) }).join(' · ') + '. Toque de novo para confirmar.'
      return
    }
    delete botaoLancar.dataset.confirmar
    botaoLancar.textContent = 'Lançar saldos'
    botaoLancar.disabled = true
    msg.style.color = '#5b6b5f'; msg.textContent = 'Lançando…'
    var feitos = 0
    var proximo = function (k) {
      if (k >= fila.length) {
        msg.style.color = '#24764a'; msg.textContent = '✓ ' + feitos + (feitos === 1 ? ' saldo lançado.' : ' saldos lançados.')
        botaoLancar.disabled = false
        setTimeout(function () { if (mesaAtual() && painel) mostrarSaldos(dados, corpo, msg, botaoLancar) }, 1500)
        return
      }
      var l = fila[k]
      var desc = ('Saldo anterior ' + l.nome + ' (' + (dados.n ? dados.n.slice(0, 30) + ', ' : '') + diaMes(dados.d) + ') #' + tag).slice(0, 160)
      window.pifAcao(room.code, { type: 'entry', playerId: l.sel.value, amount: l.centavos / 100, description: desc })
        .then(function () { feitos++; proximo(k + 1) }, function (e) { botaoLancar.disabled = false; msg.style.color = '#b3402a'; msg.textContent = (e && e.message) || 'Não deu para lançar.' })
    }
    proximo(0)
  }

  setInterval(function () { if (document.body) atualizarBotao() }, 1000)
  window.addEventListener('hashchange', function () { if (document.body) atualizarBotao() })
})()
