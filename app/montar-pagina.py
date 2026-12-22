#!/usr/bin/env python3
"""Monta a página do app (assets/www/index.html) a partir da 1.7.9 + as novidades da 2.0.

A página da 1.7.9 só existe já pronta (o código-fonte dela se perdeu), então as mudanças
são feitas trocando trechos exatos. Se algum trecho não for encontrado, o script para com erro.

Uso: python3 app/montar-pagina.py VERSAO
  lê:   app/web/index-1.7.9.html, app/web/foto-wifi.js, app/web/ajustes-app.js, app/web/dados-app.js, online/dist/online.js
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
tema = ler('app', 'web', 'ajustes-app.js')
dados = ler('app', 'web', 'dados-app.js')
for parte in (online, foto, tema, dados):
    assert '</script' not in parte.lower(), 'script com </script> dentro'


# ======================================================================
# FICHAS no lugar de dinheiro (opção B, dez/2026): o app não mostra "R$" em lugar nenhum.
# 1 real da versão antiga = 1 ficha. Só muda o que aparece; as contas são as mesmas.
# ======================================================================
import re
import json
FICHAS_JS = 'window.pifFichas'
antes_fichas = s.count('R$')
# formatadores de moeda (Intl ... BRL)
s, n_intl = re.subn(r'new Intl\.NumberFormat\(`pt-BR`,\{style:`currency`,currency:`BRL`\}\)\.format\(', FICHAS_JS + '(', s)
assert n_intl >= 4, n_intl
# narrador: "Valendo 10 fichas" (antes tirava o R$ e falava "reais")
s = s.replace(".replace(`R$`,``).trim()} reais`", "}`")
# Or = e => `R$ 1,00`
s = s.replace('var Or=e=>`R$ ${e.toFixed(2).replace(`.`,`,`)}`', 'var Or=e=>' + FICHAS_JS + '(e)')
# textos com `R$ ${ algo .toFixed(2)}`  ->  `${pifFichas(algo)}`
s, n_tpl = re.subn(r'R\$ \$\{(.+?)\.toFixed\(2\)\}', lambda m: '${' + FICHAS_JS + '(' + m.group(1) + ')}', s)
# `... por R$ `+(valor).toFixed(2)
s = s.replace('vai jogar por R$ `+((D=e.value)==null?0:D).toFixed(2)', 'vai jogar valendo `+' + FICHAS_JS + '((D=e.value)==null?0:D)')
TROCAS_FICHAS = [
    ('R$ 10.000.000,00', '10.000.000 fichas'),
    ('Levou um pote de R$ 100 ou mais', 'Levou um pote de 100 fichas ou mais'),
    ('`Saldo (R$)`', '`Saldo (fichas)`'), ('`Valor por jogador (R$)`', '`Valor por jogador (fichas)`'),
    ('`Pote (R$)`', '`Pote (fichas)`'), ('`Valor (R$)`', '`Fichas`'),
    ('children:`R$`', 'children:`🪙`'),
    # palavras de aposta/dinheiro -> fichas
    ('Não tem aposta aberta agora.', 'Não tem valor aberto agora.'),
    ('A aposta máxima por jogador', 'O valor máximo por jogador'),
    ('A aposta só pode ser dobrada', 'O valor só pode ser dobrado'),
    ('pode dobrar a aposta', 'pode dobrar o valor'),
    ('dobrou a aposta para', 'dobrou o valor para'),
    ('Dinheiro que rodou', 'Fichas que rodaram'),
    ('outras jogadas com dinheiro', 'outras jogadas com fichas'),
    ('contra robôs ou sozinho, sem dinheiro.', 'contra robôs ou sozinho, só por diversão.'),
    ('para jogar contra robôs sem dinheiro.', 'para jogar contra robôs, só por diversão.'),
    ('Fichas de mentira e a aposta antes de cada mão', 'Fichas de mentira e o valor antes de cada mão'),
    ('o app marca as rodadas e apostas', 'o app marca as rodadas e as fichas'),
    ('Nenhuma dívida registrada.', 'Nenhuma ficha pendente.'),
    ('Dívidas das noites encerradas que ainda não foram pagas.', 'Fichas das noites encerradas que ainda não foram acertadas.'),
    ('O que ficou devendo de cada noite.', 'As fichas que ficaram pendentes de cada noite.'),
    ('registre rodadas e acertos combinados pela mesa.', 'registre as rodadas e as fichas de cada um.'),
]
for a, b in TROCAS_FICHAS:
    if a not in s:
        print('FALHOU (fichas, não achei): %s' % a[:80]); sys.exit(1)
    s = s.replace(a, b)
sobrou = [m.start() for m in re.finditer(r'R\$', s)]
if sobrou:
    for i in sobrou[:5]: print('R$ que sobrou:', s[max(0, i - 80):i + 40].replace('\n', ' '))
    sys.exit(1)
print('fichas: %d "R$" trocados (%d formatadores, %d textos)' % (antes_fichas, n_intl, n_tpl))


# ======================================================================
# NOME NOVO: "Pif Royale" (dez/2026). Só o que aparece para as pessoas; nomes internos ficam iguais.
# ======================================================================
s = s.replace('brand-light`,children:` da mesa`', 'brand-light`,children:` Royale`')
s = s.replace('Pif da Mesa', 'Pif Royale').replace('Pif da mesa', 'Pif Royale').replace('PIF DA MESA', 'PIF ROYALE')
s = re.sub(r'<title>[^<]*</title>', '<title>Pif Royale</title>', s, count=1)
# marca d'água na foto do fim da noite (mesa do Wi-Fi): "Gerado pelo Pif Royale" ganha o autor e o link
s = s.replace('`Gerado pelo Pif Royale`', '`Pif Royale · por Tom7D · pif-da-mesa.tom7d.workers.dev/baixar`')

T = [
    # --- botão da mesa pela internet na tela inicial ---
    ('(0,G.jsx)(`p`,{className:`gate-copy`,children:`Abra uma sala, convide os amigos e registre as rodadas e as fichas de cada um.`}),',
     '(0,G.jsx)(`p`,{className:`gate-copy`,children:`Abra uma sala, convide os amigos e registre as rodadas e as fichas de cada um.`}),'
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

    # --- sem Pix: o app só anota valores (tira a opção "Chave Pix no fechamento" e nunca mostra chave) ---
    ('i=t.pixEnabled?t.pix[Hi(e)]:void 0;', 'i=void 0;'),
    ('(0,G.jsx)(eo,{id:`set-pix`,checked:i.pixEnabled,onChange:e=>g({pixEnabled:e}),title:`Chave Pix no fechamento`,children:`No resultado aparece a chave Pix de quem vai receber, com botão de copiar.`}),'
     'i.pixEnabled&&(0,G.jsx)(`div`,{className:`setting-pix-list`,children:h.length?h.map(([e,t])=>{var n;return(0,G.jsxs)(`label`,{className:`setting-field`,children:[t,(0,G.jsx)(`input`,{id:`pix-${e}`,value:(n=i.pix[e])==null?``:n,placeholder:`Chave Pix (celular, e-mail, CPF...)`,maxLength:120,onChange:t=>g({pix:{...i.pix,[e]:t.target.value}})})]},e)}):(0,G.jsx)(`p`,{className:`form-hint`,children:`Os nomes aparecem aqui depois da primeira partida.`})}),',
     ''),
    ('`Valor padrão, Pix, enviar imagem e estatísticas valem para todos', '`Valor padrão, enviar imagem e estatísticas valem para todos'),

    # --- botão de voltar nas telas Rodadas / Acertos / Histórico da mesa (antes só dava pela barra de baixo) ---
    ('(0,G.jsxs)(`div`,{className:`page-heading`,children:[(0,G.jsxs)(`div`,{children:[(0,G.jsxs)(`div`,{className:`eyebrow`,children:[(0,G.jsx)(ve,{size:14}),` `,e.status===`waiting`?`CRIADA',
     'r!==`overview`&&(0,G.jsx)(`button`,{type:`button`,className:`pif-voltar`,"data-pif-voltar":`1`,onClick:()=>i(`overview`),children:`← Voltar para a mesa`}),'
     '(0,G.jsxs)(`div`,{className:`page-heading`,children:[(0,G.jsxs)(`div`,{children:[(0,G.jsxs)(`div`,{className:`eyebrow`,children:[(0,G.jsx)(ve,{size:14}),` `,e.status===`waiting`?`CRIADA'),

    # --- scripts novos: mesa pela internet (com o leitor/gerador de QR) e foto do Wi-Fi ---
    ('</head>', '<script>window.PIF_VERSAO=' + json.dumps(versao) + '</script><script>' + dados + '</script><script>' + online + '</script><script>' + foto + '</script><script>' + tema + '</script></head>'),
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
