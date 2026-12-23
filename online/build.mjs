// Monta a tela da mesa pela internet num arquivo só (dist/online.js) e a página para o navegador (dist/index.html).
// SERVIDOR_URL = endereço do servidor (ex.: https://pif-da-mesa.seunome.workers.dev). Vazio = mesmo endereço da página.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import qrcode from 'qrcode-generator'

const servidor = (process.env.SERVIDOR_URL ?? '').trim().replace(/\/$/, '')
mkdirSync('dist', { recursive: true })
await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020', 'chrome80'],
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.css': 'text', '.webp': 'dataurl' },
  define: { __PIF_SERVIDOR__: JSON.stringify(servidor) },
  outfile: 'dist/online.js',
  legalComments: 'none',
})
writeFileSync('dist/index.html', `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#1B402D"><title>Pif Royale · pela internet</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>♠</text></svg>">
<style>html,body{margin:0;background:#1b402d}</style>
</head><body><script>window.PIF_SOZINHA=true</script><script src="online.js"></script></body></html>
`)
// Página de download (/baixar) com o QR code já desenhado.
const qr = qrcode(0, 'M')
qr.addData('https://pif-da-mesa.tom7d.workers.dev/baixar')
qr.make()
mkdirSync('dist/baixar', { recursive: true })
mkdirSync('dist/painel', { recursive: true })
writeFileSync('dist/painel/index.html', readFileSync('painel.html', 'utf8'))
for (const f of ['logo.webp', 'logo-natal.webp', 'logo-ano-novo.webp', 'banner.webp', 'mesa-aberta.webp']) writeFileSync(`dist/${f}`, readFileSync(f))
writeFileSync('dist/baixar/index.html', readFileSync('baixar.html', 'utf8').replace('__QR__', qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })))
console.log('ok: dist/online.js', servidor ? `(servidor ${servidor})` : '(servidor = endereço da página)')
