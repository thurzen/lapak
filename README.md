# Lapak

Toko aplikasi open source yang ringan: baca fungsinya, lalu unduh langsung dari GitHub. HTML, CSS, dan JavaScript biasa, tanpa proses build.

Buka: https://thurzen.github.io/lapak/

- `scripts/apps.json`: daftar aplikasi dan penjelasannya. Tambah aplikasi di sini.
- `scripts/update.mjs`: mengambil versi terbaru dari GitHub ke `catalog.json`. Tambahkan id untuk memperbarui sebagian, misalnya `node scripts/update.mjs localsend`.
- `scripts/icons.py`: mengambil ikon aplikasi baru (butuh Pillow).
- `scripts/discover.mjs`: mencari kandidat aplikasi baru, diurutkan dari unduhan terbanyak.
- `assets.js`: memilih berkas yang cocok untuk tiap perangkat.

Semua skrip membutuhkan `GITHUB_TOKEN`. Jalankan di komputer: `python -m http.server 5195`
