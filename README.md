# Lapak

Toko aplikasi open source yang ringan: baca fungsinya, lalu unduh langsung dari GitHub. HTML, CSS, dan JavaScript biasa, tanpa proses build.

Buka: https://thurzen.github.io/lapak/

Aplikasi Android: unduh APK di [halaman rilis](https://github.com/thurzen/lapak/releases/latest). Bedanya dengan situs, aplikasi ini bisa langsung memasang aplikasi dan tahu versi yang terpasang.

- `scripts/apps.json`: daftar aplikasi dan penjelasannya. Tambah aplikasi di sini.
- `scripts/update.mjs`: mengambil versi terbaru dari GitHub ke `catalog.json`. Tambahkan id untuk memperbarui sebagian, misalnya `node scripts/update.mjs localsend`.
- `scripts/icons.py`: mengambil ikon aplikasi baru (butuh Pillow).
- `scripts/discover.mjs`: mencari kandidat aplikasi baru, diurutkan dari unduhan terbanyak.
- `assets.js`: memilih berkas yang cocok untuk tiap perangkat.
- `android/`: aplikasi Android. Bangun dengan `./gradlew assembleRelease`. Rilis ditandatangani dengan `lapak.jks` dan `kunci.properties`, yang tidak ikut di repo.

Semua skrip membutuhkan `GITHUB_TOKEN`. Jalankan di komputer: `python -m http.server 5195`
