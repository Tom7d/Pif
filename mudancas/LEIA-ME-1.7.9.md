# Versão 1.7.9

- **Embaralhar também na mesa online** (cartas virtuais) e no treino com fichas, não só contra os robôs.
  Aparece no celular de todo mundo quando as cartas são distribuídas.
- **Quem abre escolhe o valor no escuro.** Na mesa online e no treino com fichas, quem abre a mão
  só vê as próprias cartas depois de escolher o valor.
- **Organizar a mão (Por jogos):** além dos jogos prontos, junta as cartas que podem virar jogo.
  Ex.: 5♠ 5♦ 6♦ ficam lado a lado (trinca à esquerda, sequência à direita).
- **Código da sala com 4 letras** (ex.: `K7Q9`).
- **Link clicável no WhatsApp:** o convite agora é `http://IP:porta/?mesa=K7Q9`, numa linha só dele.
- **Menos lag na mesa online:** cada jogada faz 1 ida ao celular do anfitrião em vez de 3
  (o app usa a última versão da mesa que já chegou, e o resumo da mesa é gravado a cada 2,5 s).
- **Sem internet:** o convite explica que basta o mesmo Wi-Fi (mesmo sem internet) ou o roteador do
  celular do anfitrião.

## Arquivos

- `embaralhar.js` e `extras.js` — código novo que entra no `index.html` do app.
- `aplicar.py` — aplica as mudanças no `index.html` da 1.7.7.
- `build_apk.py` — monta e assina o APK: `build_apk.py PifDaMesa-1.7.7.apk index.html chave.pem cert.der saida.apk 1.7.9 17`.

A 1.7.9 usa a mesma chave da 1.7.8, então instala por cima dela. A chave não fica neste repositório.
