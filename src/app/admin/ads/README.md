# Iklan artikel

Di `/admin/ads`, aktifkan penayangan dan pilih posisi. Slot kosong disembunyikan kecuali opsi ruang tersedia dicentang. Kartu tersebut mengarah ke `/mau-iklan`. Untuk sisipan otomatis, kosongkan nomor paragraf. Hanya paragraf utama berisi teks yang dihitung. Minimal empat paragraf dan harus ada paragraf berikutnya.

| Posisi lama | Placement | Desktop | Ponsel dan tablet |
| --- | --- | --- | --- |
| top | article_top | 728×90 | 320×100 |
| middle | article_in_content | 728×90 | 300×250 |
| bottom | article_bottom | 728×90 | 300×250 |
| right | article_sidebar_right | 300×600 | Tersembunyi |

Sidebar tersembunyi pada lebar di bawah 1280 px. Beberapa materi per posisi mengikuti slideshow, prioritas, dan aturan fallback. Gunakan gambar lokal untuk target arsip atau semua halaman. Untuk artikel, gunakan HTTPS agar gambar eksternal dapat dimuat di produksi. CSP hanya mengizinkan origin gambar kampanye yang aktif atau terjadwal. Kartu promosi memakai teks biasa dan tautan HTTP(S).

Migrasi `0026_article_ad_placements.sql` melengkapi JSON `article.ads` di `site_settings` tanpa mengubah ID atau statistik. Iklan lama tetap khusus desktop. Halaman artikel dirender per permintaan agar konfigurasi dan ukuran tersedia sejak HTML pertama. Cache data artikel dan tautan tetap digunakan.

Migrasi `0027_banner_trash.sql` menyimpan konfigurasi banner terhapus dan waktu hapus di `ad_banner_stats`. Pemulihan mempertahankan counter dan mengembalikan banner ke daftar utama dalam keadaan nonaktif. KPI dan grafik menggunakan counter kumulatif banner dalam daftar utama.
