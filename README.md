# Lapak

Toko aplikasi open source yang ringan: baca fungsinya, lalu unduh langsung dari GitHub. HTML, CSS, dan JavaScript biasa, tanpa proses build.

- `scripts/apps.json`: daftar aplikasi pilihan dan penjelasannya. Tambah aplikasi di sini.
- `scripts/icons.py`: mengambil ikon aplikasi baru (butuh `gh` dan Pillow).
- `scripts/update.mjs`: mengambil versi terbaru dari GitHub ke `catalog.json`.
- `assets.js`: memilih berkas yang cocok untuk tiap perangkat.

Jalankan di komputer: `python -m http.server 5195`
