# Newsletter Learn with Riko

Migrasi aditif `0024_newsletter_subscribers.sql` mengikuti `0023_taxonomy_descriptions.sql`. Nomor 0022 tetap dicadangkan. Jalankan migrasi Drizzle lokal dengan `npm run db:migrate`. Di produksi, app menjalankan migrasi otomatis saat startup. SQL 0024 aman untuk dipasang lebih awal dengan psql, lalu Drizzle mencatatnya saat startup.

Form publik mengirim JSON ke `POST /api/newsletter/subscribe`. Batasnya 10 permintaan per IP dalam 15 menit dan 3 per alamat dalam satu jam. Gunakan `AUTH_TRUST_CLOUDFLARE=true` hanya bila seluruh akses ke origin melewati Cloudflare tepercaya. Tanpa proxy tepercaya, semua alamat IP masuk satu kuota. Respons `already_subscribed` mengungkap bahwa alamat sudah aktif.

App dan worker memakai `APP_URL`, `SMTP_URL` (smtp dengan STARTTLS atau smtps), `SMTP_FROM` dan `ENCRYPTION_KEY` yang sama. App memakai `AUTH_SECRET` untuk kuota. Pertahankan kunci enkripsi agar tautan berhenti tetap konsisten. Bila kunci tidak diisi, gunakan tautan dari email terbaru. Jangan mencatat URL bertoken di proxy.

Tanpa SMTP, alamat tersimpan sebagai pending. Setelah SMTP aktif, worker meminta konfirmasi pada jadwal berikutnya. Tautan konfirmasi berlaku 48 jam. Jika kedaluwarsa, daftar ulang. GET dan HEAD tidak mengubah persetujuan. Tombol di halaman tautan mengirim POST. Digest juga mendukung List-Unsubscribe satu klik.

Job pg-boss newsletter.daily berjalan pukul 08.00 WIB. Digest hanya memuat artikel berstatus published yang belum dihapus dan terbit setelah konfirmasi atau batas digest terakhir. Klaim atomik membatasi satu percobaan digest per hari WIB per alamat. Jika SMTP gagal, batas artikel tidak maju. Pada kegagalan ambigu setelah SMTP menerima email, artikel dapat muncul lagi keesokan hari.

Untuk uji lokal, gunakan PostgreSQL kosong dan SMTP uji. Daftar, konfirmasi, terbitkan artikel, lalu periksa satu digest dan tautan berhenti. Vitest memakai Testcontainers dan SMTP tiruan.
