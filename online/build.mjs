// Monta a tela da mesa pela internet num arquivo só (dist/online.js) e a página para o navegador (dist/index.html).
// SERVIDOR_URL = endereço do servidor (ex.: https://pif-da-mesa.seunome.workers.dev). Vazio = mesmo endereço da página.
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'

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
  loader: { '.css': 'text' },
  define: { __PIF_SERVIDOR__: JSON.stringify(servidor) },
  outfile: 'dist/online.js',
  legalComments: 'none',
})
writeFileSync('dist/index.html', `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#1B402D"><title>Pif da Mesa · pela internet</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>♠</text></svg>">
<style>html,body{margin:0;background:#1b402d}</style>
</head><body><script>window.PIF_SOZINHA=true</script><script src="online.js"></script></body></html>
`)
console.log('ok: dist/online.js', servidor ? `(servidor ${servidor})` : '(servidor = endereço da página)')
