// Guarda os dados da página também dentro do app Android.
// O navegador do app separa os dados salvos por endereço (porta). Se um dia a porta mudar
// (outro app usando a mesma), a página começaria vazia. Por isso:
// - ao abrir: se a cópia do app for mais nova que a da página, devolve tudo para a página;
// - sempre que algo é salvo: manda uma cópia para o app (com um pequeno atraso para juntar várias).
// Roda ANTES de todos os outros scripts, para o app já abrir com os dados certos.
;(function () {
  var ponte = window.PifAndroid
  if (!ponte || typeof ponte.guardarDados !== 'function' || typeof ponte.lerDados !== 'function') return
  var MARCA = '__pifCopiaEm'
  var ls
  try { ls = window.localStorage; ls.getItem(MARCA) } catch (e) { return }

  // 1) Recuperar
  try {
    var bruto = ponte.lerDados()
    if (bruto) {
      var copia = JSON.parse(bruto)
      var daPagina = Number(ls.getItem(MARCA) || 0)
      if (copia && copia.dados && Number(copia.em) > daPagina) {
        ls.clear()
        for (var k in copia.dados) if (Object.prototype.hasOwnProperty.call(copia.dados, k)) ls.setItem(k, copia.dados[k])
        ls.setItem(MARCA, String(copia.em))
      }
    }
  } catch (e) { /* cópia estragada: segue com o que a página tem */ }

  // 2) Guardar
  var setItem = Storage.prototype.setItem
  var removeItem = Storage.prototype.removeItem
  var clear = Storage.prototype.clear
  var timer = null
  var gravando = false
  function guardarAgora() {
    timer = null
    try {
      gravando = true
      var em = Date.now()
      setItem.call(ls, MARCA, String(em))
      var dados = {}
      for (var i = 0; i < ls.length; i++) { var c = ls.key(i); if (c !== MARCA) dados[c] = ls.getItem(c) }
      ponte.guardarDados(JSON.stringify({ em: em, dados: dados }))
    } catch (e) { /* sem espaço ou ponte antiga */ } finally { gravando = false }
  }
  function agendar() { if (gravando) return; if (timer) clearTimeout(timer); timer = setTimeout(guardarAgora, 1500) }
  Storage.prototype.setItem = function (k, v) { setItem.call(this, k, v); if (this === ls && k !== MARCA) agendar() }
  Storage.prototype.removeItem = function (k) { removeItem.call(this, k); if (this === ls) agendar() }
  Storage.prototype.clear = function () { clear.call(this); if (this === ls) agendar() }
  // Ao sair do app ou ir para o fundo, guarda na hora.
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && timer) guardarAgora() })
  window.addEventListener('pagehide', function () { if (timer) guardarAgora() })
  // Primeira cópia (para quem já tinha dados antes desta versão).
  if (!ls.getItem(MARCA)) agendar()
})()
