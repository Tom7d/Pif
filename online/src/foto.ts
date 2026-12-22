// Foto do resultado com QR code dos saldos, e leitura dessa foto numa mesa nova.
// O formato do QR é o mesmo da mesa no Wi-Fi (1.8.0), então a foto de uma serve na outra.
import qrcode from 'qrcode-generator'
import jsQR from 'jsqr'

export { qrcode, jsQR }
export const PREFIXO = 'PIFDAMESA1:'
export type DadosFoto = { v: 1; n: string; d: string; c: string; j: [string, number, string][] }
export type Resumo = {
  codigo: string; nome: string; data: number; maos: number
  saldos: { nome: string; avatar: string; centavos: number }[]
  acertos: { de: string; para: string; centavos: number }[]
  maiorMao: { nome: string; centavos: number; numero: number } | null
  maisBateu: { nome: string; vezes: number } | null
  maisComprouEscuro: { nome: string; vezes: number } | null
  maisDobrou: { nome: string; vezes: number } | null
}

const b64 = (t: string) => { const b = new TextEncoder().encode(t); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const deB64 = (t: string) => { const s = atob(t); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b) }
/** Mostra o valor em fichas (100 = 1 ficha). O nome antigo "dinheiro" ficou só no código. */
import { fichas as dinheiro } from '../../compartilhado/mesa.ts'
export { dinheiro }

export function textoQr(r: Resumo) {
  const dados: DadosFoto = { v: 1, n: r.nome.slice(0, 40), d: new Date(r.data).toISOString(), c: r.codigo, j: r.saldos.slice(0, 20).map((s) => [s.nome.slice(0, 24), s.centavos, s.avatar]) }
  return PREFIXO + b64(JSON.stringify(dados))
}

/** Desenha a imagem do fim da noite (para mandar no grupo), com o QR dos saldos no rodapé. */
export function gerarImagem(r: Resumo): string {
  const L = 1080
  const linhas = r.saldos.length
  const curiosidades = [
    r.maiorMao && `🪙 Maior mão: ${r.maiorMao.nome} levou ${dinheiro(r.maiorMao.centavos)}`,
    r.maisBateu && `🏆 Mais bateu: ${r.maisBateu.nome} (${r.maisBateu.vezes}x)`,
    r.maisComprouEscuro && `🌑 Mais comprou no escuro: ${r.maisComprouEscuro.nome} (${r.maisComprouEscuro.vezes}x)`,
  ].filter(Boolean) as string[]
  const altura = 300 + linhas * 92 + (r.acertos.length ? 90 + r.acertos.length * 56 : 0) + 20 + curiosidades.length * 48 + 480
  const cv = document.createElement('canvas')
  cv.width = L
  cv.height = altura
  const g = cv.getContext('2d')!
  const fonte = '"Trebuchet MS", "Segoe UI", Roboto, sans-serif'
  // feltro
  const grad = g.createLinearGradient(0, 0, 0, altura)
  grad.addColorStop(0, '#1f4a34'); grad.addColorStop(1, '#14301f')
  g.fillStyle = grad; g.fillRect(0, 0, L, altura)
  g.fillStyle = '#e9c46a'; g.font = `bold 64px ${fonte}`; g.textAlign = 'center'
  g.fillText('♠ Pif Royale', L / 2, 110)
  g.fillStyle = '#d9e6dc'; g.font = `32px ${fonte}`
  const quando = new Date(r.data)
  g.fillText(`${r.nome} · ${quando.toLocaleDateString('pt-BR')} · ${r.maos} mãos · mesa ${r.codigo}`, L / 2, 170)
  g.fillText('Placar de fichas da noite', L / 2, 220)
  let y = 300
  g.textAlign = 'left'
  r.saldos.forEach((s, i) => {
    g.fillStyle = i === 0 && s.centavos > 0 ? '#2f6b4a' : '#234d36'
    g.beginPath(); g.roundRect(60, y - 62, L - 120, 80, 18); g.fill()
    g.fillStyle = '#fff'; g.font = `bold 40px ${fonte}`
    const medalha = i === 0 && s.centavos > 0 ? '🥇 ' : i === 1 && s.centavos > 0 ? '🥈 ' : i === 2 && s.centavos > 0 ? '🥉 ' : ''
    g.fillText(`${medalha}${s.avatar} ${s.nome}`, 90, y)
    g.textAlign = 'right'
    g.fillStyle = s.centavos > 0 ? '#9be3a8' : s.centavos < 0 ? '#ffb4a2' : '#fff'
    g.fillText(dinheiro(s.centavos), L - 90, y)
    g.textAlign = 'left'
    y += 92
  })
  if (r.acertos.length) {
    y += 30
    g.fillStyle = '#e9c46a'; g.font = `bold 38px ${fonte}`; g.fillText('Quem passa fichas para quem', 70, y); y += 60
    g.fillStyle = '#fff'; g.font = `34px ${fonte}`
    for (const a of r.acertos) { g.fillText(`${a.de} → ${a.para}: ${dinheiro(a.centavos)}`, 90, y); y += 56 }
  }
  y += 20
  g.fillStyle = '#d9e6dc'; g.font = `30px ${fonte}`
  for (const t of curiosidades) { g.fillText(t, 70, y); y += 48 }
  // QR code dos saldos
  const qr = qrcode(0, 'M')
  qr.addData(textoQr(r), 'Byte')
  qr.make()
  const n = qr.getModuleCount()
  const cel = Math.floor(300 / (n + 8))
  const tam = cel * (n + 8)
  const qy = altura - tam - 100
  g.fillStyle = '#fff'; g.fillRect(60, qy, tam, tam)
  g.fillStyle = '#000'
  for (let a = 0; a < n; a += 1) for (let b = 0; b < n; b += 1) if (qr.isDark(a, b)) g.fillRect(60 + (b + 4) * cel, qy + (a + 4) * cel, cel, cel)
  g.fillStyle = '#e9c46a'; g.font = `bold 34px ${fonte}`
  g.fillText('Continuar numa mesa nova', 60 + tam + 40, qy + 70)
  g.fillStyle = '#d9e6dc'; g.font = `28px ${fonte}`
  ;['Na mesa nova, quem criou toca em', '📷 Saldos da foto e escolhe esta', 'imagem: cada um começa com o', 'saldo desta noite.'].forEach((t, i) => g.fillText(t, 60 + tam + 40, qy + 124 + i * 40))
  // marca d'água: nome do jogo, autor e onde baixar
  g.fillStyle = '#0c1611aa'; g.fillRect(0, altura - 64, L, 64)
  g.textAlign = 'center'; g.fillStyle = '#e9c46a'; g.font = `bold 28px ${fonte}`
  g.fillText('♠ Pif Royale · por Tom7D · pif-da-mesa.tom7d.workers.dev/baixar', L / 2, altura - 22)
  g.textAlign = 'left'
  return cv.toDataURL('image/png')
}

/** Lê o QR code da foto do resultado (aguenta a foto que passou pelo WhatsApp). */
export function lerFoto(arquivo: File): Promise<DadosFoto> {
  return new Promise((ok, erro) => {
    const img = new Image()
    const url = URL.createObjectURL(arquivo)
    img.onload = () => {
      URL.revokeObjectURL(url)
      for (const alvo of [0, 1600, 1000, 700]) {
        const esc = alvo ? Math.min(1, alvo / Math.max(img.width, img.height)) : 1
        const w = Math.max(1, Math.round(img.width * esc))
        const h = Math.max(1, Math.round(img.height * esc))
        const cv = document.createElement('canvas')
        cv.width = w; cv.height = h
        const g = cv.getContext('2d', { willReadFrequently: true })!
        g.drawImage(img, 0, 0, w, h)
        for (const [y0, y1] of [[Math.floor(h * 0.55), h], [0, h]]) {
          const achou = jsQR(g.getImageData(0, y0, w, y1 - y0).data, w, y1 - y0, { inversionAttempts: 'attemptBoth' })
          if (achou?.data?.startsWith(PREFIXO)) {
            try { return ok(JSON.parse(deB64(achou.data.slice(PREFIXO.length)))) } catch { return erro(new Error('O QR code da foto está estragado.')) }
          }
        }
      }
      erro(new Error('Não achei o QR code do Pif Royale nessa foto. Use a foto do resultado que o app gera no fim da mesa.'))
    }
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não consegui abrir essa imagem.')) }
    img.src = url
  })
}

/** Salva ou compartilha a imagem (no app usa a galeria do Android; no navegador, baixa). */
export function salvarImagem(dataUrl: string, nome: string, compartilhar = false): string {
  const and = (window as { PifAndroid?: { saveImage?: (b: string, n: string) => boolean; shareImage?: (b: string, n: string) => boolean } }).PifAndroid
  const base = dataUrl.split(',')[1] ?? ''
  if (compartilhar && and?.shareImage) return and.shareImage(base, nome) ? '' : 'Não abriu o envio. Salve a imagem e mande pela galeria.'
  if (and?.saveImage) return and.saveImage(base, nome) ? 'Imagem salva na galeria (pasta PifDaMesa).' : 'Não foi possível salvar a imagem.'
  const a = document.createElement('a')
  a.href = dataUrl; a.download = nome
  document.body.appendChild(a); a.click(); a.remove()
  return 'Se o download não começar, toque e segure na imagem para salvar.'
}
