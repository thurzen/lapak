package id.lapak.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Mengunduh APK lewat pengelola unduhan sistem, memasangnya, dan mencatat versi yang terpasang. */
class Pemasang {
    interface Kabar {
        void kirim(String id, String keadaan, String isi);
    }

    private static final String AKSI = "id.lapak.app.PASANG";

    private final Activity a;
    private final Kabar kabar;
    private final DownloadManager dm;
    private final PackageManager pm;
    /** id aplikasi -> {dm, tag, nama}: unduhan yang belum selesai dipasang. */
    private final SharedPreferences unduhan;
    /** id aplikasi -> {paket, kode, tag}: yang pernah dipasang lewat Lapak. */
    private final SharedPreferences terpasang;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Set<String> sedangPasang = new HashSet<>();
    private final Runnable putar = this::periksa;
    private String[] tunggu; // menunggu izin memasang aplikasi

    private final BroadcastReceiver hasil = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            hasilPasang(i);
        }
    };

    Pemasang(Activity a, Kabar kabar) {
        this.a = a;
        this.kabar = kabar;
        dm = a.getSystemService(DownloadManager.class);
        pm = a.getPackageManager();
        unduhan = a.getSharedPreferences("unduhan", Context.MODE_PRIVATE);
        terpasang = a.getSharedPreferences("terpasang", Context.MODE_PRIVATE);
        IntentFilter f = new IntentFilter(AKSI);
        if (Build.VERSION.SDK_INT >= 33) a.registerReceiver(hasil, f, Context.RECEIVER_NOT_EXPORTED);
        else a.registerReceiver(hasil, f);
        // Lapak sendiri ikut tercatat, supaya pembaruannya muncul seperti aplikasi lain.
        catat("lapak", a.getPackageName(), BuildConfig.VERSION_CODE, "v" + BuildConfig.VERSION_NAME);
    }

    void tutup() {
        h.removeCallbacks(putar);
        a.unregisterReceiver(hasil);
    }

    // ---------- status ----------

    private void catat(String id, String paket, long kode, String tag) {
        try {
            terpasang.edit().putString(id, new JSONObject().put("paket", paket).put("kode", kode).put("tag", tag).toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    private static JSONObject baca(SharedPreferences p, String id) {
        try {
            return new JSONObject(p.getString(id, ""));
        } catch (JSONException e) {
            return null;
        }
    }

    /** {id: tag} untuk yang benar-benar masih terpasang. Tag kosong bila sudah diperbarui dari tempat lain. */
    String status() {
        JSONObject o = new JSONObject();
        for (String id : terpasang.getAll().keySet()) {
            JSONObject t = baca(terpasang, id);
            if (t == null) continue;
            try {
                long kini = kode(pm.getPackageInfo(t.getString("paket"), 0));
                o.put(id, kini == t.getLong("kode") ? t.getString("tag") : "");
            } catch (PackageManager.NameNotFoundException | JSONException ignored) {
                // sudah dihapus dari HP
            }
        }
        return o.toString();
    }

    @SuppressWarnings("deprecation")
    private static long kode(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    void buka(String id) {
        JSONObject t = baca(terpasang, id);
        Intent i = t == null ? null : pm.getLaunchIntentForPackage(t.optString("paket"));
        if (i != null) a.startActivity(i);
        else pesan("Aplikasi ini tidak punya layar untuk dibuka.");
    }

    private void pesan(String s) {
        Toast.makeText(a, s, Toast.LENGTH_LONG).show();
    }

    // ---------- unduh ----------

    private static boolean sah(String url) {
        Uri u = Uri.parse(url);
        return "https".equals(u.getScheme()) && "github.com".equals(u.getHost());
    }

    private static String bersih(String nama) {
        String s = nama.replaceAll("[^A-Za-z0-9._+-]", "_");
        return s.length() > 120 ? s.substring(s.length() - 120) : s;
    }

    void mulai(String id, String url, String nama, String tag) {
        if (!sah(url) || unduhan.contains(id) || sedangPasang.contains(id)) return;
        if (!pm.canRequestPackageInstalls()) {
            tunggu = new String[]{id, url, nama, tag};
            pesan("Izinkan Lapak memasang aplikasi, lalu kembali ke sini.");
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            return;
        }
        File f = berkas(id);
        if (f.exists()) f.delete();
        try {
            long n = dm.enqueue(new DownloadManager.Request(Uri.parse(url))
                    .setTitle(bersih(nama))
                    .setMimeType("application/vnd.android.package-archive")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    .setDestinationUri(Uri.fromFile(f)));
            unduhan.edit().putString(id, new JSONObject().put("dm", n).put("tag", tag).toString()).apply();
        } catch (JSONException | RuntimeException e) {
            kabar.kirim(id, "gagal", "Unduhan tidak bisa dimulai.");
            return;
        }
        kabar.kirim(id, "unduh", "0");
        periksa();
    }

    private File berkas(String id) {
        return new File(a.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), bersih(id) + ".apk");
    }

    void simpan(String url, String nama) {
        if (!sah(url)) return;
        try {
            dm.enqueue(new DownloadManager.Request(Uri.parse(url))
                    .setTitle(bersih(nama))
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, bersih(nama)));
            pesan("Mengunduh ke folder Download.");
        } catch (RuntimeException e) {
            // Android 9 ke bawah butuh izin penyimpanan; serahkan ke browser.
            a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        }
    }

    void batal(String id) {
        JSONObject u = baca(unduhan, id);
        if (u != null) dm.remove(u.optLong("dm"));
        unduhan.edit().remove(id).apply();
        kabar.kirim(id, "selesai", "");
    }

    /** Dipanggil setiap Lapak kembali ke depan: lanjutkan izin dan unduhan yang tertunda. */
    void lanjut() {
        if (tunggu != null) {
            String[] t = tunggu;
            tunggu = null;
            if (pm.canRequestPackageInstalls()) mulai(t[0], t[1], t[2], t[3]);
            else kabar.kirim(t[0], "gagal", "Lapak belum diizinkan memasang aplikasi.");
        }
        periksa();
    }

    private void periksa() {
        h.removeCallbacks(putar);
        boolean jalan = false;
        for (Map.Entry<String, ?> e : unduhan.getAll().entrySet()) {
            String id = e.getKey();
            if (sedangPasang.contains(id)) continue;
            JSONObject u = baca(unduhan, id);
            int s = DownloadManager.STATUS_FAILED;
            long ada = 0, total = 0;
            if (u != null) try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(u.optLong("dm")))) {
                if (c != null && c.moveToFirst()) {
                    s = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    ada = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                }
            }
            if (s == DownloadManager.STATUS_SUCCESSFUL) pasang(id, u.optString("tag"));
            else if (s == DownloadManager.STATUS_FAILED) gagal(id, "Unduhan gagal. Periksa internet dan sisa penyimpanan.");
            else {
                jalan = true;
                kabar.kirim(id, "unduh", String.valueOf(total > 0 ? ada * 100 / total : 0));
            }
        }
        if (jalan) h.postDelayed(putar, 700);
    }

    private void gagal(String id, String sebab) {
        rapikan(id);
        pesan(sebab);
        kabar.kirim(id, "gagal", sebab);
    }

    private void rapikan(String id) {
        sedangPasang.remove(id);
        JSONObject u = baca(unduhan, id);
        if (u != null) dm.remove(u.optLong("dm"));
        unduhan.edit().remove(id).apply();
        berkas(id).delete();
    }

    // ---------- pasang ----------

    private void pasang(String id, String tag) {
        sedangPasang.add(id);
        kabar.kirim(id, "pasang", "");
        new Thread(() -> {
            File f = berkas(id);
            PackageInfo p = pm.getPackageArchiveInfo(f.getPath(), 0);
            if (p == null) {
                h.post(() -> gagal(id, "Berkas yang terunduh bukan aplikasi Android yang utuh."));
                return;
            }
            PackageInstaller pi = pm.getPackageInstaller();
            int sesi = -1;
            try {
                PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(p.packageName);
                sp.setSize(f.length());
                sesi = pi.createSession(sp);
                try (PackageInstaller.Session s = pi.openSession(sesi)) {
                    try (InputStream in = new FileInputStream(f); OutputStream o = s.openWrite("apk", 0, f.length())) {
                        byte[] b = new byte[65536];
                        for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                        s.fsync(o);
                    }
                    Intent i = new Intent(AKSI).setPackage(a.getPackageName())
                            .putExtra("id", id).putExtra("tag", tag).putExtra("paket", p.packageName).putExtra("kode", kode(p));
                    int flag = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    s.commit(PendingIntent.getBroadcast(a, sesi, i, flag).getIntentSender());
                }
            } catch (IOException | RuntimeException e) {
                if (sesi >= 0) try { pi.abandonSession(sesi); } catch (RuntimeException ignored) { }
                h.post(() -> gagal(id, "Pemasangan gagal. Periksa sisa penyimpanan HP."));
            }
        }).start();
    }

    @SuppressWarnings("deprecation")
    private void hasilPasang(Intent i) {
        String id = i.getStringExtra("id");
        int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent tanya = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (tanya != null) a.startActivity(tanya);
            return;
        }
        if (s == PackageInstaller.STATUS_SUCCESS) {
            catat(id, i.getStringExtra("paket"), i.getLongExtra("kode", 0), i.getStringExtra("tag"));
            rapikan(id);
            kabar.kirim(id, "selesai", "");
        } else if (s == PackageInstaller.STATUS_FAILURE_ABORTED) {
            rapikan(id);
            kabar.kirim(id, "selesai", "");
        } else if (s == PackageInstaller.STATUS_FAILURE_CONFLICT) {
            gagal(id, "Versi yang terpasang berasal dari sumber lain. Hapus dulu versi itu, lalu pasang lagi.");
        } else if (s == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) {
            gagal(id, "Aplikasi ini tidak cocok dengan HP-mu.");
        } else if (s == PackageInstaller.STATUS_FAILURE_STORAGE) {
            gagal(id, "Penyimpanan HP tidak cukup.");
        } else if (s == PackageInstaller.STATUS_FAILURE_BLOCKED) {
            gagal(id, "Pemasangan diblokir oleh HP-mu.");
        } else {
            gagal(id, "Pemasangan gagal.");
        }
    }
}
