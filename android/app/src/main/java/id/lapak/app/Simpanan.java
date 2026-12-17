package id.lapak.app;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Berkas situs: ambil yang terbaru dari internet, pakai simpanan atau bawaan APK kalau sedang luring. */
class Simpanan {
    private final Context c;
    private final File folder;

    Simpanan(Context c) {
        this.c = c;
        folder = new File(c.getFilesDir(), "situs");
    }

    WebResourceResponse ambil(Uri u) {
        String alamat = u.buildUpon().fragment(null).clearQuery().build().toString();
        if (!alamat.startsWith(Utama.SITUS)) return null;
        String jalur = alamat.substring(Utama.SITUS.length());
        if (jalur.isEmpty()) jalur = "index.html";
        if (!jalur.matches("(icons/)?[a-z0-9-]+\\.[a-z0-9]+")) return null;
        File f = new File(folder, jalur);
        boolean ikon = jalur.startsWith("icons/");
        try {
            byte[] isi = ikon && f.exists() ? null : unduh(alamat);
            if (isi != null) {
                simpan(f, isi);
                return jawab(jalur, new ByteArrayInputStream(isi));
            }
        } catch (IOException ignored) {
            // luring: lanjut ke simpanan
        }
        try {
            return jawab(jalur, f.exists() ? new FileInputStream(f) : c.getAssets().open("situs/" + jalur));
        } catch (IOException e) {
            return null;
        }
    }

    private static byte[] unduh(String alamat) throws IOException {
        HttpURLConnection k = (HttpURLConnection) new URL(alamat).openConnection();
        k.setConnectTimeout(5000);
        k.setReadTimeout(10000);
        try {
            if (k.getResponseCode() != 200) throw new IOException("HTTP " + k.getResponseCode());
            try (InputStream in = k.getInputStream()) {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                return o.toByteArray();
            }
        } finally {
            k.disconnect();
        }
    }

    private static void simpan(File f, byte[] isi) throws IOException {
        f.getParentFile().mkdirs();
        File t = File.createTempFile("s", null, f.getParentFile());
        try (FileOutputStream o = new FileOutputStream(t)) {
            o.write(isi);
        }
        if (!t.renameTo(f)) t.delete();
    }

    private static WebResourceResponse jawab(String jalur, InputStream in) {
        String e = jalur.substring(jalur.lastIndexOf('.') + 1);
        String m;
        switch (e) {
            case "html": m = "text/html"; break;
            case "css": m = "text/css"; break;
            case "js": m = "text/javascript"; break;
            case "json": m = "application/json"; break;
            case "webmanifest": m = "application/manifest+json"; break;
            case "webp": m = "image/webp"; break;
            default: m = "image/png";
        }
        return new WebResourceResponse(m, m.startsWith("image") ? null : "utf-8", in);
    }
}
