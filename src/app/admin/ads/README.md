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

## Fase 4: Banner dan Tong Sampah

- Kontrol status di kolom Actions menyimpan Aktif / Nonaktif / Draft langsung, menampilkan loading, dan memberi toast berhasil atau gagal. Jadwal, kuota, serta sakelar slot/global tetap membatasi penayangan.
- Checkbox memilih banner pada halaman saat ini (maksimal 100). Matikan semua hanya mengubah banner yang sedang Aktif; Matikan terpilih mengubah pilihan menjadi Nonaktif. Hapus satu/terpilih memerlukan konfirmasi; Hapus semua memerlukan exact `HAPUS`.
- Tong Sampah menampilkan jumlah, waktu hapus WIB, posisi, views, dan clicks. Pulihkan satu/terpilih mempertahankan ID, jadwal, dan counter, tetapi selalu Nonaktif. Hapus permanen menghapus konfigurasi arsip dan counter, bukan berkas Media. Kosongkan tong sampah memerlukan exact `HAPUS` dan revisi daftar yang masih sama.
- Semua pembacaan inventaris (publik, daftar/dropdown, mutasi, tracking) mengabaikan ID dengan `deleted_at IS NOT NULL`, termasuk jika konfigurasi JSON lama masih menyimpan ID tersebut. Mutasi diserialisasi dan diaudit dalam transaksi yang memeriksa ulang izin.
- `PATCH /api/admin/ads` mengikuti RBAC `ads:manage` / `settings:manage` atau Super Admin (401 tanpa sesi, 403 tanpa izin), CSRF Origin yang sama dengan `APP_URL`, serta Zod strict. Aksi `purge` wajib menyertakan `confirmation: true`; `trash_all` / `empty_trash` wajib `confirmation: "HAPUS"`.

### Deploy dan verifikasi

Migrasi baru `0028_banner_trash_index.sql` dibuat dengan `npm run db:generate -- --name=banner_trash_index`. SQL idempotent memastikan kolom nullable `deleted_at` tersedia dan menambah indeks parsial untuk arsip. Migrasi lama, termasuk nomor 0022, tidak diubah. Jalankan `npm run db:migrate` pada database dev lokal sebelum menguji UI. Tidak ada env atau dependensi baru.

Gunakan Node 22. Jalankan `npm run lint`, `npm run typecheck`, `npm run test`, dan `npm run build`. Tes Ads terarah: `npm run test -- src/lib/ads-input.test.ts src/server/services/ads.test.ts src/server/render/article-ads.test.ts`. Tes integrasi memakai container PostgreSQL 16 sementara, memigrasikan database kosong, dan menjalankan ulang SQL arsip untuk memeriksa idempotensi.

Verifikasi manual (ID/EN, Light/Dark, layar kecil, dan keyboard):

1. Ganti tiga status melalui Actions; cek loading/toast serta bahwa Draft dan Nonaktif tidak tayang.
2. Pilih beberapa banner / Select All, coba Matikan semua/terpilih, lalu Hapus terpilih. Pastikan jumlah Tong Sampah dan penayangan publik berubah.
3. Pulihkan satu dan terpilih; pastikan status Nonaktif, counter tetap, dan tidak ada ID duplikat.
4. Uji Batal, ketikan selain exact `HAPUS`, Hapus semua, Hapus permanen, dan Kosongkan tong sampah. Coba daftar kedaluwarsa dari dua tab; dialog tetap mendukung Tab/Esc dan mengembalikan fokus.

## Fase 5: Statistik Banner

KPI, peringkat, dan tabel utama memakai baris dari snapshot yang sama: inventaris utama beserta counter per ID. Semua status dihitung; arsip dan counter tanpa banner di daftar utama tidak dihitung. Banner tanpa counter bernilai nol. CTR total dan CTR per posisi dihitung dari jumlah klik dibagi jumlah tayangan, bukan rata-rata CTR tiap banner.

Skema hanya menyimpan counter kumulatif, jadi grafik tidak menampilkan tren atau filter tanggal. Posisi pada grafik mengikuti posisi banner saat ini; counter lama tidak mencatat posisi saat event terjadi.

### Ringkasan harian (API)

`GET /api/admin/ads?days=7&position=top&bannerId=<uuid>` memakai izin yang sama dengan menu Iklan. Hari dapat dipilih 7 (default), 30, atau 90; posisi dan ID opsional. Deret memakai kalender Asia/Jakarta dan mencakup hari ini. `startedAt` dan `startDate` menandai awal pencatatan; sebelumnya `counts: null`. Hari pertama parsial. Tidak ada backfill dari total lama.

Tayangan dan klik harian bertambah bersama total yang lolos kuota; tutup hanya dicatat ketika ambang penutupan banner tercapai. Penghitung harian tidak menyimpan data pengunjung. Tong Sampah menyimpan histori tetapi mengecualikan banner dari semua ringkasan, termasuk saat difilter dengan ID. Pulihkan banner untuk memasukkan historinya lagi; aktifkan kembali untuk melanjutkan pencatatan. Hapus permanen dan Kosongkan Tong Sampah menghapus histori terkait; reset total tidak. Filter posisi mengikuti posisi banner saat ini. Tampilan performa kumulatif tetap seperti sebelumnya.

Backup database sebelum deploy: migrasi 0029 berjalan otomatis saat container aplikasi dimulai.
