# Pif da Mesa 2.0

App Android para jogar Pif com os amigos e **anotar** quem ganhou e quem perdeu.
O app só anota valores: não tem Pix, cobrança nem pagamento.

## O que tem na 2.0

- **🌐 Jogar pela internet:** cada um na sua casa, no Wi-Fi ou nos dados móveis. Quem cria a mesa recebe
  um código (ex.: `PIF-4821`) e manda para os amigos. Quem tem o app toca em *Jogar pela internet* e
  digita o código. Quem não tem abre o link no navegador do celular.
- **O servidor cuida de tudo:** ele embaralha, dá as cartas, controla de quem é a vez, confere cada jogada
  e a batida. Cada celular recebe **só as próprias cartas**.
- **Caiu a internet?** O app volta sozinho para a mesma mesa, no mesmo lugar e com as mesmas cartas.
- **Tempo por jogada** (20, 40, 60 ou 90 s). Se acabar, o app joga sozinho: compra do monte e joga fora
  a carta comprada.
- **Reações** (😂 👏 "Dobro!", "Tá blefando"…), **modo espectador** (assistir sem jogar), **avatar**,
  **PIN** opcional, o anfitrião **tira alguém da mesa**, e o **resumo do fim da noite**
  (pódio, quem acerta com quem, maior mão, quem mais bateu e quem mais comprou no escuro).
- **Saldos da foto:** a imagem do resultado tem um QR code. Numa mesa nova, quem criou toca em
  ☰ → *📷 Saldos da foto*, escolhe a imagem (pode ser a que foi pelo WhatsApp) e cada um começa com o saldo
  da noite anterior. Funciona também na mesa do Wi-Fi. No fim da mesa pela internet tem o botão
  *Mesa nova continuando estes saldos*, que faz isso sem precisar da foto.
- A **mesa do Wi-Fi** (roteador do celular, sem internet), o modo solo, o treino com robôs e o histórico
  continuam iguais à 1.7.9. A opção de **chave Pix** foi tirada: o app só anota.

## Regras da casa (o servidor confere)

- 2 baralhos. Só bate com 3 jogos de 3 cartas. Qualquer um bate com o descarte de qualquer jogador
  (se dois puderem, vale quem vem primeiro na vez depois de quem jogou fora).
- O primeiro a abrir é sorteado; depois passa para o próximo, em sentido horário.
- Quem abre escolhe o valor **no escuro** (antes das cartas serem dadas) e joga primeiro.
- **Comprar no escuro:** antes de ver as cartas, **uma** pessoa (a primeira que pedir) dobra o valor. Ela pega
  as cartas e joga primeiro nesta mão, e não pode sair. Não vale para quem abre nem para o jogador logo depois dele.
- **Dobrar:** só o jogador logo depois de quem abriu, **depois** de olhar as cartas. Quem dobra não pode sair,
  e quem ia jogar primeiro continua primeiro.
- Depois de olhar, os outros podem ficar fora sem pagar. Quem abriu só pode sair se o valor subiu: aí perde
  só o valor que ele pôs, e esse valor vai para quem bater.
- Depois que o primeiro jogador compra carta, ninguém sai. Quem bate recebe o valor de cada um que jogou.

## Passo a passo (pelo celular) — o que só o Tom pode fazer

### 0. Destravar o GitHub Actions
O GitHub está recusando rodar o Actions com a mensagem **"your account is locked due to a billing issue"**
(conta travada por causa de cobrança). Sem isso, nada é gerado.
1. No navegador, abra **github.com/settings/billing** (logado como Tom7d).
2. Veja o aviso em vermelho. Normalmente é um pagamento que falhou (Copilot, plano pago etc.).
   Atualize o cartão **ou** cancele o que está cobrando. Repositório público usa o Actions de graça.
3. Pode levar alguns minutos para destravar.

**Sem dinheiro para pagar?** Repositório público usa o Actions de graça, então dá para resolver sem pagar:
- Se aparecer um plano pago (GitHub Pro, Copilot Pro…), cancele ou volte para o **Free**.
- Se ainda ficar travado, abra um chamado em **support.github.com** → *Billing and payments* e cole o texto
  em inglês do passo 0 da conversa com o Claude (pede para destravar uma conta Free).
- Enquanto isso, use o **plano B** (no fim deste arquivo): servidor pela própria Cloudflare e APK pelo Codemagic.

### 1. Chave do app (sempre a mesma)
Você recebeu o arquivo `segredos-do-github.txt` e o `pif-da-mesa-chave.keystore`. **Guarde os dois** (no Google
Drive, por exemplo). Se perder a chave, o app não atualiza mais por cima.
1. Abra **github.com/Tom7d/Pif** → **Settings** → **Secrets and variables** → **Actions**.
2. Toque em **New repository secret** e crie os 4 segredos do arquivo
   (`PIF_KEY_ALIAS`, `PIF_KEYSTORE_PASSWORD`, `PIF_KEY_PASSWORD`, `PIF_KEYSTORE_BASE64`).
   O nome vai em *Name* e o valor em *Secret*. O último é grande: copie a linha inteira.

### 2. Servidor da mesa pela internet (Cloudflare, grátis)
1. Crie uma conta grátis em **dash.cloudflare.com/sign-up** e confirme o e-mail.
2. No menu, abra **Workers & Pages** uma vez. Se pedir, escolha o seu subdomínio (ex.: `tom7d`).
   O endereço do servidor vai ficar `https://pif-da-mesa.tom7d.workers.dev`.
3. Copie o **Account ID**: fica na página de **Workers & Pages**, do lado direito (ou na página inicial da conta).
4. Crie o token: toque na sua foto → **My Profile** → **API Tokens** → **Create Token** →
   modelo **Edit Cloudflare Workers** → **Use template** → **Continue to summary** → **Create Token**. Copie o token
   (ele só aparece uma vez).
5. No GitHub (mesma tela do passo 1), crie mais 2 segredos: `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN`.

### 3. Gerar o app
1. No GitHub: aba **Actions** → **Pif da Mesa** → **Run workflow** → **Run workflow** (branch `main`).
2. Espere ficar verde (uns 5 a 10 minutos). Ele testa as regras, publica o servidor e gera o app.
3. Abra **Releases** (na página inicial do repositório) e baixe **PifDaMesa-2.0.N.apk** pelo celular.
   O `.aab` é só para a Play Store, caso um dia você vá para lá.

### 4. Instalar
1. **Antes**, no app antigo (1.7.9): **Configurações e backup** → **Exportar backup** (salva em Downloads).
   O app novo tem outro nome de pacote, então ele começa vazio. No app novo: **Configurações e backup** →
   **Importar backup** e escolha o arquivo.
2. Instale o APK. O app antigo continua instalado; pode desinstalar depois.
3. Na tela inicial, toque em **🌐 Jogar pela internet**.

### 5. Registro no Google (distribuição limitada)
Nome do pacote: `com.tom7d.pifdamesa`. A impressão digital SHA-256 da chave está no fim do
`segredos-do-github.txt`.

## Plano B: sem o GitHub Actions

### Servidor direto pela Cloudflare (Workers Builds)
1. Na Cloudflare: **Workers & Pages** → **Create** → **Import a repository** → conecte o GitHub e escolha **Tom7d/Pif**.
2. Nome do projeto: `pif-da-mesa`. Em **Advanced settings**:
   - **Root directory (Path):** `servidor`
   - **Build command:** `npm ci && npm ci --prefix ../online && npm run build --prefix ../online`
   - **Deploy command:** `npx wrangler deploy`
3. **Save and Deploy**. No fim aparece o endereço (ex.: `https://pif-da-mesa.tom7d.workers.dev`). Abra
   `endereço/api/saude`: tem que mostrar `"ok":true`. Toda mudança no GitHub publica sozinha de novo.

### APK pelo Codemagic (500 minutos grátis por mês, sem cartão)
1. Entre em **codemagic.io** com a conta do GitHub e adicione o app **Tom7d/Pif** (conta pessoal, não "team").
2. Em **Environment variables**, crie um grupo chamado `pif` com: `PIF_KEYSTORE_BASE64`, `PIF_KEYSTORE_PASSWORD`,
   `PIF_KEY_ALIAS`, `PIF_KEY_PASSWORD` (os mesmos valores do `segredos-do-github.txt`) e `SERVIDOR_URL`
   (o endereço do servidor do passo anterior). Marque como **Secure**.
3. **Start new build** → workflow **Pif da Mesa (APK e AAB)**. No fim, baixe o `.apk` em **Artifacts**.

## Para quem programa

| Pasta | O que é |
|---|---|
| `compartilhado/` | Regras do Pif e da mesa (cartas, aposta, vez, batida, saldos). Usadas pelo servidor e pela tela. |
| `servidor/` | Cloudflare Worker + Durable Object (uma sala por mesa). `npx wrangler dev` roda no PC. |
| `online/` | Tela da mesa pela internet (Preact). `npm run build` gera `dist/online.js`. |
| `app/android/` | App Android (pacote `com.tom7d.pifdamesa`, só a permissão de internet). |
| `app/web/index-1.7.9.html` | A página da 1.7.9 já pronta (o código-fonte dela se perdeu). `app/montar-pagina.py` coloca as novidades nela. |
| `testes/` | `npm test` (regras, com partida simulada de 40 mãos) e `npm run simular` (partida contra o servidor). |
| `.github/workflows/pif.yml` | Testa, publica o servidor e gera APK/AAB assinados em Releases. |
| `codemagic.yaml` | Plano B: gera o APK/AAB no Codemagic. |

Arquivos antigos (`pif-da-mesa-app.zip`, `mudancas/`, `apk/`) ficam só de histórico.
