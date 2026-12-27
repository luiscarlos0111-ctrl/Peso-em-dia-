package br.com.pesoemdia;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int OPEN_BACKUP = 3101, SAVE_BACKUP = 3102;
    private static final Set<String> ASSETS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
        "index.html", "app.mjs", "model.mjs", "style.css", "icon.png", "icon-512.png", "manifest.webmanifest"
    )));
    private WebView web;
    private ValueCallback<Uri[]> pendingChooser;
    private byte[] pendingExport;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xfff3f7f5);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Needed solely for a document explicitly selected by the user.
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setBlockNetworkLoads(true);
        WebView.setWebContentsDebuggingEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!isInternal(uri) || !"GET".equals(request.getMethod())) return response(403, "Forbidden");
                String path = uri.getPath();
                String asset = path == null || path.equals("/") ? "index.html" : path.substring(1);
                if (!ASSETS.contains(asset)) return response(404, "Not Found");
                try {
                    InputStream stream = getAssets().open(asset);
                    String mime = asset.endsWith(".mjs") ? "text/javascript"
                        : asset.endsWith(".css") ? "text/css"
                        : asset.endsWith(".png") ? "image/png"
                        : asset.endsWith(".webmanifest") ? "application/manifest+json" : "text/html";
                    return new WebResourceResponse(mime, asset.endsWith(".png") ? null : "UTF-8", stream);
                } catch (IOException e) { return response(404, "Not Found"); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isInternal(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isInternal(Uri.parse(url));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingChooser != null) pendingChooser.onReceiveValue(null);
                pendingChooser = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try { startActivityForResult(intent, OPEN_BACKUP); }
                catch (ActivityNotFoundException e) {
                    pendingChooser.onReceiveValue(null); pendingChooser = null;
                    toast("Gerenciador de arquivos indisponível.");
                }
                return true;
            }
        });
        web.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        web.loadUrl(START);
    }

    private boolean isInternal(Uri uri) {
        return uri != null && "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }
    private static WebResourceResponse response(int code, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", code, reason, Collections.emptyMap(),
            new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }
    private final class AndroidBridge {
        @JavascriptInterface public String loadEntries() {
            return getSharedPreferences("diary", MODE_PRIVATE).getString("entries_json", "");
        }
        @JavascriptInterface public boolean storeEntries(String json) {
            if (json == null || json.length() > 10_000_000) return false;
            try {
                return getSharedPreferences("diary", MODE_PRIVATE).edit()
                    .putString("entries_json", json).commit();
            } catch (RuntimeException e) { return false; }
        }
        @JavascriptInterface public void saveFile(String name, String mime, String data) {
            if (name == null || data == null || mime == null
                || !name.matches("Peso_em_Dia[_a-zA-Z0-9-]*\\.(csv|json)")
                || !(mime.startsWith("text/csv") || mime.equals("application/json"))) {
                runOnUiThread(() -> toast("Formato de arquivo inválido."));
                return;
            }
            runOnUiThread(() -> {
                if (pendingExport != null) { toast("Já existe uma exportação aberta."); return; }
                pendingExport = data.getBytes(StandardCharsets.UTF_8);
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mime.startsWith("text/csv") ? "text/csv" : "application/json");
                intent.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(intent, SAVE_BACKUP); }
                catch (ActivityNotFoundException e) { pendingExport = null; toast("Não foi possível abrir o seletor de arquivos."); }
            });
        }
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == OPEN_BACKUP) {
            ValueCallback<Uri[]> callback = pendingChooser;
            pendingChooser = null;
            if (callback != null) {
                Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
                callback.onReceiveValue(uri == null ? null : new Uri[]{uri});
            }
        } else if (requestCode == SAVE_BACKUP) {
            byte[] bytes = pendingExport;
            pendingExport = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null && bytes != null) {
                try (OutputStream stream = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    if (stream == null) throw new IOException("Não foi possível abrir o arquivo.");
                    stream.write(bytes);
                    toast("Arquivo salvo com sucesso.");
                } catch (IOException | SecurityException e) { toast("Não foi possível salvar o arquivo."); }
            }
        }
    }
    private void toast(String text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }
    @Override public void onBackPressed() {
        // Fragment changes (e.g. Registrar peso) may be navigated within the app.
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (pendingChooser != null) { pendingChooser.onReceiveValue(null); pendingChooser = null; }
        if (web != null) { web.removeJavascriptInterface("AndroidBridge"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
