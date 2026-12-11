# Versão 1.7.8

Novidade: **abrir e embaralhar os baralhos** antes de cada partida (treino e mesa com cartas virtuais).

1. As 104 cartas (2 baralhos, sem coringa) aparecem viradas pra cima, separadas por baralho e naipe.
2. O app confere na tela: 52 cartas diferentes, 2 de cada.
3. As cartas viram, juntam num monte e são embaralhadas 3 vezes (corta e intercala).
4. Tem botão **Pular**.

O sorteio de verdade não mudou: o jogo monta os 2 baralhos uma vez só (cada carta tem uma
identidade própria) e só troca a ordem delas com o sorteio seguro do celular. Por isso nunca
aparece carta a mais, como um terceiro ás de espadas.

## Como foi feito

O código-fonte da 1.7.7 não estava no GitHub, então a 1.7.8 foi feita em cima do APK 1.7.7:

- `embaralhar.js` — a animação (entra no `index.html` do app).
- `build_apk.py` — troca o `index.html`, sobe a versão (1.7.7 → 1.7.8, código 16), monta e assina o APK.

O APK pronto está em `apk/PifDaMesa-1.7.8.apk`.

**Atenção:** a 1.7.8 tem uma assinatura nova. Quem tem a 1.7.7 instalada precisa desinstalar
antes de instalar a 1.7.8. A chave de assinatura não fica neste repositório.
