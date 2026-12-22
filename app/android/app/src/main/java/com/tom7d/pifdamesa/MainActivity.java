package com.tom7d.pifdamesa;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.graphics.drawable.GradientDrawable;
import android.widget.TextView;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Tela do app. Liga a mesa do Wi-Fi (servidor dentro do celular) e abre a página numa WebView.
 * A mesa pela internet fala direto com o servidor na nuvem (Cloudflare) de dentro da página.
 *
 * O app só pede a permissão de INTERNET. Por isso não há notificação nem serviço em segundo plano:
 * a mesa do Wi-Fi fica ligada enquanto o app estiver aberto.
 */
public class MainActivity extends Activity {
    private static final int PICK_FILE = 42;
    // Porta pouco usada por outros apps (a 8080 é muito comum). Se estiver ocupada, tenta as próximas;
    // os dados da página ficam guardados também no app (ImageBridge.guardarDados), então trocar de porta não perde nada.
    private static final int PRIMEIRA_PORTA = 47380;

    private static PifServer servidor;
    private static byte[] pagina;

    private WebView webView;
    private ImageBridge ponte;
    private ValueCallback<Uri[]> fileCallback;
    private int porta;

    /** Liga o servidor da mesa do Wi-Fi (se ainda não estiver ligado). Fora da thread principal. */
    private static synchronized PifServer ligarServidor(Context context) throws IOException {
        if (servidor != null && servidor.isRunning()) return servidor;
        final Context app = context.getApplicationContext();
        IOException ultimo = null;
        for (int p = PRIMEIRA_PORTA; p < PRIMEIRA_PORTA + 10; p++) {
            PifServer candidato = new PifServer(app.getFilesDir(), () -> pagina(app), p);
            candidato.setStatusSource(() -> bateria(app));
            try {
                candidato.start();
                servidor = candidato;
                return servidor;
            } catch (IOException erro) {
                ultimo = erro;
            }
        }
        throw ultimo != null ? ultimo : new IOException("Nenhuma porta livre");
    }

    private static synchronized byte[] pagina(Context context) throws IOException {
        if (pagina != null) return pagina;
        try (InputStream in = context.getAssets().open("www/index.html")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            int lidos;
            while ((lidos = in.read(buffer)) != -1) out.write(buffer, 0, lidos);
            pagina = out.toByteArray();
            return pagina;
        }
    }

    /** Bateria, sem pedir permissão (o aviso "bateria acabando" da mesa usa isso). */
    private static String bateria(Context context) {
        try {
            Intent b = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b == null) return "{}";
            int nivel = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int escala = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int estado = b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            boolean carregando = estado == BatteryManager.BATTERY_STATUS_CHARGING || estado == BatteryManager.BATTERY_STATUS_FULL;
            int pct = nivel < 0 || escala <= 0 ? -1 : Math.round(nivel * 100f / escala);
            return "{\"battery\":" + pct + ",\"charging\":" + carregando + "}";
        } catch (Exception erro) {
            return "{}";
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#163524"));
        getWindow().setNavigationBarColor(Color.parseColor("#0C1611"));

        // Tela de abertura: o logo do Pif Royale, o nome e "por Tom7D" enquanto a mesa liga.
        LinearLayout abertura = new LinearLayout(this);
        abertura.setOrientation(LinearLayout.VERTICAL);
        abertura.setGravity(Gravity.CENTER);
        abertura.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] { Color.parseColor("#163524"), Color.parseColor("#0C1611") }));
        float dp = getResources().getDisplayMetrics().density;

        ImageView logo = new ImageView(this);
        // Logo da época: Natal (1 a 26/12), Ano Novo (27/12 a 6/1), senão o normal.
        java.util.Calendar hoje = java.util.Calendar.getInstance();
        int mes = hoje.get(java.util.Calendar.MONTH) + 1, dia = hoje.get(java.util.Calendar.DAY_OF_MONTH);
        boolean natal = mes == 12 && dia <= 26;
        boolean anoNovo = (mes == 12 && dia >= 27) || (mes == 1 && dia <= 6);
        logo.setImageResource(natal ? R.drawable.logo_natal : anoNovo ? R.drawable.logo_ano_novo : R.drawable.logo_abertura);
        logo.setAdjustViewBounds(true);
        logo.setContentDescription("Pif Royale");
        abertura.addView(logo, new LinearLayout.LayoutParams((int) (170 * dp), (int) (246 * dp)));

        TextView nome = new TextView(this);
        nome.setText("Pif Royale");
        nome.setTextColor(Color.parseColor("#E9C46A"));
        nome.setTextSize(34);
        nome.setTypeface(Typeface.create(Typeface.SERIF, Typeface.BOLD));
        nome.setLetterSpacing(0.04f);
        nome.setGravity(Gravity.CENTER);
        abertura.addView(nome);

        TextView autor = new TextView(this);
        autor.setText("por Tom7D");
        autor.setTextColor(Color.parseColor("#C9DCCB"));
        autor.setTextSize(15);
        autor.setGravity(Gravity.CENTER);
        abertura.addView(autor);

        TextView status = new TextView(this);
        status.setText(natal ? "🎄 Feliz Natal! Embaralhando as cartas..." : anoNovo ? "🎆 Feliz Ano Novo! Embaralhando as cartas..." : "Embaralhando as cartas...");
        status.setTextColor(Color.parseColor("#8FA897"));
        status.setTextSize(13);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, (int) (28 * dp), 0, 0);
        abertura.addView(status);
        setContentView(comMargens(abertura));

        // Entrada suave do logo.
        logo.setAlpha(0f);
        logo.setScaleX(0.85f);
        logo.setScaleY(0.85f);
        logo.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(550).start();
        nome.setAlpha(0f);
        nome.animate().alpha(1f).setStartDelay(250).setDuration(450).start();

        // A abertura fica pelo menos 1,4 s na tela, para dar tempo de ver o logo.
        final long inicio = System.currentTimeMillis();
        new Thread(() -> {
            try {
                PifServer s = ligarServidor(this);
                long falta = 1400 - (System.currentTimeMillis() - inicio);
                if (falta > 0) Thread.sleep(falta);
                runOnUiThread(() -> mostrarMesa(s.port()));
            } catch (Exception erro) {
                runOnUiThread(() -> status.setText("Não foi possível ligar a mesa.\n" + erro.getMessage()));
            }
        }, "pif-abrir").start();
    }

    /** Android 15: o app desenha por baixo das barras. Aqui deixamos uma margem do tamanho delas. */
    private View comMargens(View conteudo) {
        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.parseColor("#1B402D"));
        raiz.addView(conteudo, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        raiz.setOnApplyWindowInsetsListener((v, insets) -> {
            int cima, baixo, esquerda, direita;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                cima = i.top; baixo = i.bottom; esquerda = i.left; direita = i.right;
            } else {
                cima = insets.getSystemWindowInsetTop(); baixo = insets.getSystemWindowInsetBottom();
                esquerda = insets.getSystemWindowInsetLeft(); direita = insets.getSystemWindowInsetRight();
            }
            v.setPadding(esquerda, cima, direita, baixo);
            return insets;
        });
        return raiz;
    }

    private boolean ehDaMesa(Uri uri) {
        String host = uri.getHost();
        return host != null && (host.equals("127.0.0.1") || host.equals("localhost")) && uri.getPort() == porta;
    }

    private void mostrarMesa(int portaServidor) {
        if (isFinishing()) return;
        porta = portaServidor;
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#1B402D"));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ponte = new ImageBridge(this);
        ponte.usarPagina(webView);
        webView.addJavascriptInterface(ponte, "PifAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (ehDaMesa(uri)) return false;
                // Links de fora (WhatsApp, navegador...) abrem no app certo, não dentro da mesa.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception erro) {
                    // nenhum app para abrir
                }
                return true;
            }
        });
        // Permite escolher um arquivo (importar backup, foto do resultado) dentro do app.
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_FILE);
                    return true;
                } catch (Exception erro) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        setContentView(comMargens(webView));
        webView.loadUrl("http://127.0.0.1:" + portaServidor + "/");
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null) {
            // O voltar do celular volta uma tela dentro do app (fecha janela, menu, mesa pela internet...).
            // Só pergunta se quer sair quando já está na tela inicial.
            webView.evaluateJavascript("(function(){try{return window.pifVoltar?window.pifVoltar():''}catch(e){return ''}})()", resultado -> {
                String r = "";
                try { r = new org.json.JSONArray("[" + resultado + "]").optString(0, ""); } catch (Exception erro) { /* resposta vazia */ }
                if ("ok".equals(r)) return;
                // Sair de uma tela: sempre pergunta antes.
                if (r.startsWith("perguntar|")) {
                    new AlertDialog.Builder(this)
                        .setMessage(r.substring("perguntar|".length()))
                        .setPositiveButton("Sim", (d, w) -> webView.evaluateJavascript("window.pifVoltarSim&&window.pifVoltarSim()", null))
                        .setNegativeButton("Não", null)
                        .show();
                    return;
                }
                if (webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                perguntarSair();
            });
            return;
        }
        perguntarSair();
    }

    private void perguntarSair() {
        new AlertDialog.Builder(this)
            .setTitle("Sair do Pif Royale?")
            .setMessage("A mesa do Wi-Fi desliga e os amigos perdem a conexão. As partidas ficam salvas neste celular. (A mesa pela internet continua no servidor e você volta depois.)")
            .setPositiveButton("Sair", (dialog, which) -> desligar())
            .setNegativeButton("Continuar", null)
            .show();
    }

    private static synchronized void pararServidor() {
        if (servidor != null) servidor.stop();
        servidor = null;
    }

    private void desligar() {
        pararServidor();
        finishAndRemoveTask();
    }

    @Override
    protected void onDestroy() {
        if (isFinishing()) pararServidor();
        if (ponte != null) ponte.desligar();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
