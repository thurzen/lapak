package id.lapak.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

/** Menampilkan situs Lapak dan menyambungkannya ke pemasang aplikasi Android. */
public class Utama extends Activity {
    static final String SITUS = "https://thurzen.github.io/lapak/";

    private WebView web;
    private Pemasang pemasang;
    private Simpanan simpanan;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        simpanan = new Simpanan(this);
        pemasang = new Pemasang(this, this::kabar);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.latar));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Hanya halaman Lapak yang boleh dimuat di sini (lihat shouldOverrideUrlLoading), jadi jembatan ini tidak terbuka untuk situs lain.
        web.addJavascriptInterface(new Jembatan(), "LapakHP");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (u.toString().startsWith(SITUS)) return false;
                bukaLuar(u);
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return "GET".equals(r.getMethod()) ? simpanan.ambil(r.getUrl()) : null;
            }
        });
        if (b == null || web.restoreState(b) == null) web.loadUrl(SITUS);
    }

    private void bukaLuar(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    /** Memberi tahu halaman tentang kemajuan unduhan atau pemasangan. */
    private void kabar(String id, String keadaan, String isi) {
        runOnUiThread(() -> web.evaluateJavascript("window.lapakKabar&&lapakKabar(" + JSONObject.quote(id) + ","
                + JSONObject.quote(keadaan) + "," + JSONObject.quote(isi) + ")", null));
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        pemasang.lanjut();
        kabar("", "segar", "");
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        web.saveState(b);
    }

    @Override
    protected void onDestroy() {
        pemasang.tutup();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private class Jembatan {
        @JavascriptInterface
        public String status() {
            return pemasang.status();
        }

        @JavascriptInterface
        public void pasang(String id, String url, String nama, String tag) {
            runOnUiThread(() -> pemasang.mulai(id, url, nama, tag));
        }

        @JavascriptInterface
        public void batal(String id) {
            runOnUiThread(() -> pemasang.batal(id));
        }

        @JavascriptInterface
        public void buka(String id) {
            runOnUiThread(() -> pemasang.buka(id));
        }

        /** Berkas untuk perangkat lain, misalnya .exe, cukup disimpan ke folder Download. */
        @JavascriptInterface
        public void simpan(String url, String nama) {
            runOnUiThread(() -> pemasang.simpan(url, nama));
        }
    }
}
