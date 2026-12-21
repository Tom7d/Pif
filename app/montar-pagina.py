#!/usr/bin/env python3
"""Monta a página do app (assets/www/index.html) a partir da 1.7.9 + as novidades da 2.0.

A página da 1.7.9 só existe já pronta (o código-fonte dela se perdeu), então as mudanças
são feitas trocando trechos exatos. Se algum trecho não for encontrado, o script para com erro.

Uso: python3 app/montar-pagina.py VERSAO
  lê:   app/web/index-1.7.9.html, app/web/foto-wifi.js, online/dist/online.js
  grava: app/android/app/src/main/assets/www/index.html
"""
import datetime
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
versao = sys.argv[1] if len(sys.argv) > 1 else '2.0.0'
agora = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')


def ler(*partes):
    with open(os.path.join(RAIZ, *partes), encoding='utf8') as f:
        return f.read()


s = ler('app', 'web', 'index-1.7.9.html')
online = ler('online', 'dist', 'online.js')
foto = ler('app', 'web', 'foto-wifi.js')
for parte in (online, foto):
    assert '</script' not in parte.lower(), 'script com </script> dentro'

T = [
    # --- botão da mesa pela internet na tela inicial ---
    ('(0,G.jsx)(`p`,{className:`gate-copy`,children:`Abra uma sala, convide os amigos e registre rodadas e acertos combinados pela mesa.`}),',
     '(0,G.jsx)(`p`,{className:`gate-copy`,children:`Abra uma sala, convide os amigos e registre rodadas e acertos combinados pela mesa.`}),'
     '(0,G.jsx)(`button`,{type:`button`,className:`button button-primary`,style:{width:`100%`,margin:`4px 0 14px`,padding:`14px`,fontSize:`17px`},'
     'onClick:()=>{window.PifOnline&&window.PifOnline.abrir()},children:`🌐 Jogar pela internet (cada um na sua rede)`}),'),

    # --- foto do resultado (mesa do Wi-Fi) com QR code dos saldos ---
    ('T.getContext(`2d`).drawImage(f,0,0),T.toDataURL(`image/png`)}',
     'T.getContext(`2d`).drawImage(f,0,0),window.pifComQr(T,e,a,r).toDataURL(`image/png`)}'),
    # deixa o "Saldos da foto" lançar um acerto pela mesma porta que o app usa
    ('async function si(e,t,n){',
     'window.pifAcao=(c,a)=>si({userId:Jr()},c,a);async function si(e,t,n){'),

    # --- convite da mesa do Wi-Fi lembra da mesa pela internet ---
    ('Conecta no mesmo Wi-Fi ou no roteador do meu celular (não precisa de internet) e toca no link:\\n\\n${t}\\n`',
     'Conecta no mesmo Wi-Fi ou no roteador do meu celular (não precisa de internet) e toca no link:\\n\\n${t}\\n\\nCada um na sua casa? Abre o app e toca em 🌐 Jogar pela internet.\\n`'),

    # --- versão e aviso de atualização (agora olha o GitHub Tom7d/Pif e abre a página de Releases) ---
    ('Esta versão: 1.7.9`', 'Esta versão: %s`' % versao),
    ('var Aa=`2026-12-11T18:00:00.000Z`', 'var Aa=`%s`' % agora),
    ('updateRepo:`blogueirajosue-sys/Pif`', 'updateRepo:`Tom7d/Pif`'),
    ('new Date(`2026-12-04T08:32:13.116Z`).getTime()+9e5?{url:s.html_url,date:s.created_at}',
     'new Date(`%s`).getTime()+9e5?{url:`https://github.com/${e}/releases/latest`,date:s.created_at}' % agora),

    # --- scripts novos: mesa pela internet (com o leitor/gerador de QR) e foto do Wi-Fi ---
    ('</head>', '<script>' + online + '</script><script>' + foto + '</script></head>'),
]

for a, b in T:
    n = s.count(a)
    if n != 1:
        print('FALHOU (%d vezes): %s' % (n, a[:100]))
        sys.exit(1)
    s = s.replace(a, b)

destino = os.path.join(AQUI, 'android', 'app', 'src', 'main', 'assets', 'www')
os.makedirs(destino, exist_ok=True)
with open(os.path.join(destino, 'index.html'), 'w', encoding='utf8') as f:
    f.write(s)
print('ok: %d mudanças, versão %s, %d KB' % (len(T), versao, len(s.encode('utf8')) // 1024))
