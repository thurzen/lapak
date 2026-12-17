package id.lapak.app;

import android.content.Context;
import android.content.SharedPreferences;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Berkas situs: langsung tampil dari simpanan atau bawaan APK, lalu disegarkan dari internet untuk berikutnya. */
class Simpanan {
    private final Context c;
    private final File folder;
    private final ExecutorService latar = Executors.newSingleThreadExecutor();

    Simpanan(Context c) {
        this.c = c;
        folder = new File(c.getFilesDir(), "situs");
        // Setelah APK diperbarui, bawaannya lebih baru daripada simpanan lama.
        SharedPreferences p = c.getSharedPreferences("situs", Context.MODE_PRIVATE);
        if (p.getInt("versi", 0) != BuildConfig.VERSION_CODE) {
            File[] lama = folder.listFiles(File::isFile);
            if (lama != null) for (File f : lama) f.delete();
            p.edit().putInt("versi", BuildConfig.VERSION_CODE).apply();
        }
    }

    WebResourceResponse ambil(Uri u) {
        String alamat = u.buildUpon().fragment(null).clearQuery().build().toString();
        if (!alamat.startsWith(Utama.SITUS)) return null;
        String jalur = alamat.substring(Utama.SITUS.length());
        if (jalur.isEmpty()) jalur = "index.html";
        if (!jalur.matches("(icons/)?[a-z0-9-]+\\.[a-z0-9]+")) return null;
        File f = new File(folder, jalur);
        // "?baru" diminta halaman untuk katalog terbaru; kalau luring, permintaannya memang gagal.
        if (u.getQuery() == null) {
            try {
                InputStream in = f.exists() ? new FileInputStream(f) : c.getAssets().open("situs/" + jalur);
                if (!jalur.startsWith("icons/") && !jalur.equals("catalog.json")) latar.execute(() -> segarkan(alamat, f));
                return jawab(jalur, in);
            } catch (IOException ignored) {
                // belum ada di HP: ambil dari internet
            }
        }
        byte[] isi = segarkan(alamat, f);
        return isi == null ? null : jawab(jalur, new ByteArrayInputStream(isi));
    }

    private static byte[] segarkan(String alamat, File f) {
        try {
            byte[] isi = unduh(alamat);
            simpan(f, isi);
            return isi;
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

    private static void simpan(File f, byte[] isi) {
        File t = null;
        f.getParentFile().mkdirs();
        try {
            t = File.createTempFile("situs", null, f.getParentFile());
            try (FileOutputStream o = new FileOutputStream(t)) {
                o.write(isi);
            }
            if (t.renameTo(f)) return;
        } catch (IOException ignored) {
            // penyimpanan penuh: halaman tetap tampil, hanya tidak tersimpan
        }
        if (t != null) t.delete();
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
