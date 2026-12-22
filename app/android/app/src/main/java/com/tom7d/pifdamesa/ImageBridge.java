package com.tom7d.pifdamesa;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Ponte chamada pela página (window.PifAndroid): salva a imagem da partida na
 * galeria, envia a imagem para outros apps, salva o backup em Downloads e fala
 * em voz alta (narrador). Nada disso precisa de permissão especial do Android.
 */
public class ImageBridge {
    private final Activity activity;
    private TextToSpeech voz;
    private boolean vozPronta;

    private WebView pagina;

    public ImageBridge(Activity activity) {
        this.activity = activity;
    }

    public void usarPagina(WebView webView) {
        this.pagina = webView;
    }

    /**
     * Cópia dos dados salvos da página (configurações, mesas online, histórico do navegador).
     * O navegador do app guarda esses dados por endereço (porta). Se a porta mudar um dia,
     * a página pede esta cópia de volta e nada se perde.
     */
    @JavascriptInterface
    public void guardarDados(String json) {
        if (json == null || json.length() > 8_000_000) return;
        File destino = new File(activity.getFilesDir(), "dados-da-pagina.json");
        File temp = new File(activity.getFilesDir(), "dados-da-pagina.json.tmp");
        try (FileOutputStream out = new FileOutputStream(temp)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        } catch (Exception erro) {
            return;
        }
        if (!temp.renameTo(destino)) temp.delete();
    }

    @JavascriptInterface
    public String lerDados() {
        File origem = new File(activity.getFilesDir(), "dados-da-pagina.json");
        if (!origem.exists()) return "";
        try {
            return new String(java.nio.file.Files.readAllBytes(origem.toPath()), StandardCharsets.UTF_8);
        } catch (Exception erro) {
            return "";
        }
    }

    /** Tamanho da letra do sistema (1.0 = normal; maior se a pessoa aumentou a fonte do celular). */
    @JavascriptInterface
    public float fonteDoSistema() {
        return activity.getResources().getConfiguration().fontScale;
    }

    /** Muda só o tamanho das letras da página (a tela continua do mesmo tamanho). */
    @JavascriptInterface
    public void tamanhoLetra(int porcento) {
        final int p = Math.max(70, Math.min(180, porcento));
        activity.runOnUiThread(() -> {
            if (pagina != null) pagina.getSettings().setTextZoom(p);
        });
    }

    /** Narrador: lê o texto em voz alta (português). */
    @JavascriptInterface
    public void speak(String texto) {
        activity.runOnUiThread(() -> {
            if (voz == null) {
                voz = new TextToSpeech(activity, status -> {
                    vozPronta = status == TextToSpeech.SUCCESS;
                    if (vozPronta) {
                        voz.setLanguage(new Locale("pt", "BR"));
                        voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "pif");
                    }
                });
                return;
            }
            if (vozPronta) voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "pif");
        });
    }

    public void desligar() {
        if (voz != null) voz.shutdown();
        voz = null;
    }

    private static String safeName(String fileName, String fallback) {
        return fileName == null || fileName.isEmpty() ? fallback : fileName.replaceAll("[^A-Za-z0-9._-]", "-");
    }

    private void toast(String text) {
        activity.runOnUiThread(() -> Toast.makeText(activity, text, Toast.LENGTH_SHORT).show());
    }

    /** Grava a imagem na galeria (Pictures/PifDaMesa) e devolve o endereço dela, ou null. */
    private Uri writeImage(String base64Png, String fileName) throws Exception {
        byte[] bytes = Base64.decode(base64Png, Base64.DEFAULT);
        String name = safeName(fileName, "pif-da-mesa.png");
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/PifDaMesa");
            ContentResolver resolver = activity.getContentResolver();
            Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) return null;
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) return null;
                out.write(bytes);
            }
            return uri;
        }
        File dir = new File(activity.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "PifDaMesa");
        if (!dir.exists() && !dir.mkdirs()) return null;
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return Uri.fromFile(file);
    }

    /** Liga ou desliga a opção de manter a tela acesa enquanto o app está aberto. */
    @JavascriptInterface
    public void setKeepScreenOn(boolean on) {
        activity.runOnUiThread(() -> {
            if (on) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @JavascriptInterface
    public boolean saveImage(String base64Png, String fileName) {
        try {
            if (writeImage(base64Png, fileName) == null) return false;
            toast("Imagem salva na galeria (PifDaMesa)");
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean shareImage(String base64Png, String fileName) {
        if (Build.VERSION.SDK_INT < 29) return false;
        try {
            Uri uri = writeImage(base64Png, fileName);
            if (uri == null) return false;
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "Enviar resultado da mesa");
            activity.runOnUiThread(() -> activity.startActivity(chooser));
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean saveText(String text, String fileName) {
        try {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            String name = safeName(fileName, "pif-da-mesa-backup.json");
            boolean csv = name.toLowerCase().endsWith(".csv");
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                values.put(MediaStore.Downloads.MIME_TYPE, csv ? "text/csv" : "application/json");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                ContentResolver resolver = activity.getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return false;
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) return false;
                    out.write(bytes);
                }
            } else {
                File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null || (!dir.exists() && !dir.mkdirs())) return false;
                try (FileOutputStream out = new FileOutputStream(new File(dir, name))) {
                    out.write(bytes);
                }
            }
            toast(csv ? "Planilha salva em Downloads" : "Backup salvo em Downloads");
            return true;
        } catch (Exception error) {
            return false;
        }
    }
}
