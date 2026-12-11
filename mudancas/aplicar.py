#!/usr/bin/env python3
"""Aplica as mudanças da 1.7.9 no index.html original da 1.7.7."""
import sys

s = open('original-1.7.7.html', encoding='utf8').read()
js = open('embaralhar.js', encoding='utf8').read() + ';\n' + open('extras.js', encoding='utf8').read()

T = [
    # --- 1.7.8: animação de abrir e embaralhar ---
    ('function Je(){if(ae(!0),u.sound)for(let e=0;e<6;e+=1)window.setTimeout(()=>bo.draw(),120+e*110);window.setTimeout(()=>ae(!1),1300)}',
     'function Je(){Promise.resolve(window.pifEmbaralhar&&window.pifEmbaralhar()).then(()=>{if(ae(!0),u.sound)for(let e=0;e<6;e+=1)window.setTimeout(()=>bo.draw(),120+e*110);window.setTimeout(()=>ae(!1),1300)})}'),
    ('(0,_.useEffect)(()=>{D([]),k(null)},[C==null?void 0:C.id])',
     '(0,_.useEffect)(()=>{D([]),k(null),C&&C.draws===0&&C.history&&C.history.length<=1&&window.pifEmbaralhar&&window.pifEmbaralhar()},[C==null?void 0:C.id])'),
    # treino com fichas também embaralha
    ('P({game:i,bet:rs(i,t),key:Date.now()})}else',
     'P({game:i,bet:rs(i,t),key:Date.now()}),window.pifEmbaralhar&&window.pifEmbaralhar()}else'),

    # --- versão ---
    ('Esta versão: 1.7.7`', 'Esta versão: 1.7.9`'),
    ('var Aa=`2026-12-04T08:32:13.116Z`', 'var Aa=`2026-12-11T18:00:00.000Z`'),

    # --- organizar a mão: junta trinca e sequência ---
    ('i=Mn(e.filter(e=>!n.has(e.id)),`naipe`),a=[];for(let e=0;e<i.length;e+=1){let t=i.findIndex((t,n)=>n>e&&vn(i[e],t));t>0&&(a.push(i[e],i[t]),i=i.filter((n,r)=>r!==e&&r!==t),--e)}return[...r,...a,...i]}',
     'i=Mn(e.filter(e=>!n.has(e.id)),`naipe`);return[...r,...window.pifAgrupar(i,vn)]}'),

    # --- quem abre escolhe o valor no escuro (mesa online) ---
    ('looked:c.filter((e,t)=>t===0||l(e)).map(e=>e.id)}',
     'looked:c.filter(e=>l(e)).map(e=>e.id)}'),
    ('!c&&(0,G.jsx)(`button`,{type:`button`,className:`button button-secondary`,disabled:r,onClick:()=>void i({type:`v-look`},!0),children:`👀 Ver minhas cartas`})',
     '!c&&!(s&&z.value===null)&&(0,G.jsx)(`button`,{type:`button`,className:`button button-secondary`,disabled:r,onClick:()=>void i({type:`v-look`},!0),children:`👀 Ver minhas cartas`})'),
    ('`Você abre: veja suas cartas e escolha o valor. Quem abre joga a mão e não dobra.`',
     '`Você abre: escolha o valor no escuro, antes de ver as cartas. Depois toque em Ver minhas cartas. Quem abre joga a mão e não dobra.`'),
    ('escolhe o valor desta mão;', 'escolhe o valor desta mão no escuro, antes de ver as cartas;'),
    ('escolhe o valor por pessoa e joga primeiro.', 'escolhe o valor por pessoa no escuro, antes de ver as cartas, e joga primeiro.'),
    # --- quem abre escolhe o valor no escuro (treino com fichas) ---
    ('looked:t===0,said:', 'looked:!1,said:'),
    ('!c.looked&&(0,G.jsxs)(`button`,{type:`button`,className:`button button-secondary`,onClick:()=>l({...c,looked:!0})',
     '!c.looked&&!(x&&c.value===null)&&(0,G.jsxs)(`button`,{type:`button`,className:`button button-secondary`,onClick:()=>l({...c,looked:!0})'),
    ('`Você abre: escolhe o valor, joga a mão e não dobra.`',
     '`Você abre: escolha o valor no escuro, antes de ver as cartas. Quem abre joga a mão e não dobra.`'),

    # --- código curto da sala ---
    ('function yr(){let e=crypto.getRandomValues(new Uint8Array(8));return Array.from(e,e=>_r[e%32]).join(``)}',
     'function yr(){return window.pifNovoCodigo()}'),
    ('let e=window.location.hash.replace(`#`,``).trim().toUpperCase();if(/^[2-9A-HJ-NP-Z]{8}$/.test(e))return e;',
     'let e=window.pifLongo(window.location.hash.replace(`#`,``));if(/^[2-9A-HJ-NP-Z]{8}$/.test(e))return e;'),
    ('.get(`mesa`))==null?void 0:n.trim().toUpperCase())==null?``:t}',
     '.get(`mesa`))==null?void 0:n.trim().toUpperCase())==null?``:window.pifLongo(t)}'),
    ('function vc(e){try{window.history.replaceState({},``,e?`${window.location.pathname}${window.location.search}#${e}`:`${window.location.pathname}${window.location.search}`)}catch{}}',
     'function vc(e){try{window.history.replaceState({},``,e?`${window.location.pathname}#${window.pifCurto(e)}`:`${window.location.pathname}`)}catch{}}'),
    ('function Fe(e){e.preventDefault(),t(ee)}', 'function Fe(e){e.preventDefault(),t(window.pifLongo(ee))}'),
    ('placeholder:`Ex.: 8H2K7Q9M`', 'placeholder:`Ex.: K7Q9`'),
    ('[`Sala `,e.code]', '[`Sala `,window.pifCurto(e.code)]'),
    ('[`♠ PIF DA MESA · SALA `,e.code]', '[`♠ PIF DA MESA · SALA `,window.pifCurto(e.code)]'),
    ('title:`CONVITE · SALA ${e.code}`', 'title:`CONVITE · SALA ${window.pifCurto(e.code)}`'),
    ('[`Código da sala `,(0,G.jsx)(`strong`,{children:t})]', '[`Código da sala `,(0,G.jsx)(`strong`,{children:window.pifCurto(t)})]'),

    # --- link clicável (WhatsApp) ---
    ('let a=e?`${n}/#${e}`:`${n}/`;', 'let a=e?`${n}/?mesa=${window.pifCurto(e)}`:`${n}/`;'),
    ('let t=`${e}/#${f.code}`,n=await dc(`Bora jogar Pif! Entra no Wi-Fi/roteador do anfitrião e abre ${t}`);',
     'let t=`${e}/?mesa=${window.pifCurto(f.code)}`,n=await dc(`🃏 Bora jogar Pif! Mesa ${window.pifCurto(f.code)}\\n\\nConecta no mesmo Wi-Fi ou no roteador do meu celular (não precisa de internet) e toca no link:\\n\\n${t}\\n`);'),
    ('Os amigos precisam estar no mesmo Wi-Fi ou no roteador deste celular. Podem ler o QR code com a câmera.',
     'Não precisa de internet: os amigos só precisam estar no mesmo Wi-Fi (mesmo sem internet) ou no roteador deste celular. Se o celular avisar “Wi-Fi sem internet”, escolham manter conectado. Podem ler o QR code com a câmera.'),

    # --- menos lag ---
    ('t!==e&&(e=t,n(s.room));continue}', 't!==e&&(e=t,window.pifGuardaMesa(t,s.room),n(s.room));continue}'),
    ('async function si(e,t,n){for(let r=0;r<8;r+=1){let{version:r,room:i}=await ei(t),',
     'async function si(e,t,n){for(let q=0;q<8;q+=1){let{version:r,room:i}=(q===0?window.pifMesaGuardada(t):null)||await ei(t),'),
    ('if(o===200)return ni(a,r+1),a;if(o!==409)throw Error(`Não foi possível salvar. Tente de novo.`);await Zr(60+Math.random()*140)',
     'if(o===200)return window.pifGuardaMesa(r+1,a),window.pifDepois(t,()=>ni(a,r+1)),a;if(o!==409)throw Error(`Não foi possível salvar. Tente de novo.`);await Zr(q===0?0:60+Math.random()*140)'),

    # --- script com as ajudas ---
    ('</head>', '<script>' + js + '</script></head>'),
]

for a, b in T:
    n = s.count(a)
    if n != 1:
        print('FALHOU (%d):' % n, a[:90]); sys.exit(1)
    s = s.replace(a, b)
open('index.html', 'w', encoding='utf8').write(s)
print('ok', len(T), 'mudanças')
