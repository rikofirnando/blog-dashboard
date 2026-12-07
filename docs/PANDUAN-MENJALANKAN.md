# Panduan Menjalankan Blog Dashboard

Panduan ini menjelaskan cara menjalankan proyek dari awal sampai dapat masuk sebagai Super Admin dan menerbitkan artikel. Perintah menggunakan Bash di Linux/Ubuntu; Windows dapat menggunakan WSL2 dengan integrasi Docker Desktop. Jalankan semua perintah dari direktori proyek, kecuali disebutkan berbeda.

Acuan: [README](../README.md), [PRD v2.0](PRD%20Add%20Blog%20Feature%20Page.md), [konfigurasi environment](../.env.example), dan [perintah npm](../package.json).

## 1. Pilih cara menjalankan

| Mode | Cara kerja | Digunakan untuk |
|---|---|---|
| Development lokal | PostgreSQL di Docker; aplikasi dan worker lewat npm run dev | Belajar, menulis kode, mencoba fitur |
| Produksi | App, worker, PostgreSQL, Tunnel, dan backup di Docker | Blog yang diakses melalui domain HTTPS |

Mulai dengan development lokal pada bagian 2–9. Tidak diperlukan domain, Cloudflare Tunnel, atau layanan email untuk mencoba editor dan login lokal. Komentar publik membutuhkan konfigurasi Turnstile.

Ada tiga proses utama: database menyimpan data, aplikasi melayani browser, dan worker memproses media, impor Notion, publikasi terjadwal, serta invalidasi cache. Biarkan ketiganya berjalan untuk mencoba fitur lengkap.

## 2. Siapkan perangkat

Pasang:

- Node.js **22.x**, beserta npm. Gunakan installer Node.js atau version manager yang sudah Anda pakai.
- Docker Engine dengan plugin Docker Compose, atau Docker Desktop dengan Compose.
- OpenSSL untuk membuat secret dan curl untuk pemeriksaan kesehatan.
- Aplikasi autentikator TOTP di ponsel untuk akun Super Admin.
- Opsional: FFmpeg untuk membuat poster video pada worker lokal.

Periksa instalasi:

```bash
node --version
npm --version
docker --version
docker compose version
docker info
openssl version
curl --version
```

`node --version` harus menunjukkan `v22.x.x`; `docker info` harus berhasil terhubung ke Docker daemon. Jika Docker belum aktif, jalankan Docker Desktop atau layanan Docker terlebih dahulu. Pada Ubuntu dengan Docker Engine, layanan dapat dinyalakan dengan `sudo systemctl start docker`.

Untuk poster video di Ubuntu/Debian:

```bash
sudo apt update
sudo apt install ffmpeg
ffmpeg -version
```

## 3. Buka direktori proyek

Untuk lokasi repositori saat ini:

```bash
cd "/home/rikofirnando/Documents/My Projects/riko-blog"
```

Jika proyek berada di tempat lain, sesuaikan path tersebut. Tanda kutip diperlukan karena path mengandung spasi. Pastikan [package.json](../package.json) dan [compose.dev.yml](../compose.dev.yml) tersedia di direktori ini.

## 4. Siapkan konfigurasi lokal

### 4.1. Buat file environment

Untuk instalasi baru:

```bash
cp -n .env.example .env
chmod 600 .env
```

Opsi `-n` menjaga konfigurasi yang sudah ada agar tidak tertimpa. Buka `.env` melalui editor. Jangan membagikan atau memasukkan file ini ke Git.

### 4.2. Buat password dan secret

Jalankan perintah berikut **lima kali** dan gunakan hasil berbeda untuk setiap variabel: `POSTGRES_PASSWORD`, `DB_PASSWORD`, `AUTH_SECRET`, `ENCRYPTION_KEY`, dan `PUBLIC_REVALIDATE_SECRET`.

```bash
openssl rand -hex 32
```

Hasil setiap perintah adalah 64 karakter heksadesimal. Format ini juga aman dimasukkan ke URL database tanpa pengodean karakter khusus.

### 4.3. Isi variabel wajib

Contoh berikut adalah template; ganti semua nilai bertuliskan `GANTI_...` dengan hasil langkah sebelumnya dan alamat email Anda:

```dotenv
POSTGRES_PASSWORD=GANTI_PASSWORD_POSTGRES
DB_PASSWORD=GANTI_PASSWORD_BLOG
DEV_DB_PORT=5432
DEV_POSTGRES_USER=postgres
DATABASE_URL=postgres://blog:GANTI_PASSWORD_BLOG@127.0.0.1:5432/blog

APP_URL=http://localhost:3000
SEED_ADMIN_EMAIL=alamat-email-anda@example.com
AUTH_SECRET=GANTI_SECRET_AUTH
ENCRYPTION_KEY=GANTI_KUNCI_ENKRIPSI
PUBLIC_REVALIDATE_SECRET=GANTI_SECRET_REVALIDASI
AUTH_TRUST_CLOUDFLARE=false

UPLOADS_DIR=./uploads
INTERNAL_APP_URL=http://127.0.0.1:3000
```

Hal yang perlu diperhatikan:

- Password di `DATABASE_URL` harus sama dengan `DB_PASSWORD`, bukan `POSTGRES_PASSWORD`.
- `DEV_POSTGRES_USER` adalah akun administrator PostgreSQL lokal. Untuk konfigurasi lokal Anda, nilainya `AdminRiko` dan password-nya disimpan di `.env`. Aplikasi tetap memakai role `blog` dengan password terpisah. Pengaturan ini hanya berlaku saat volume database pertama kali dibuat dan tidak mengubah Compose produksi.
- `ENCRYPTION_KEY` harus tepat 64 karakter heksadesimal.
- Gunakan `http://localhost:3000` secara konsisten di browser agar origin cocok dengan `APP_URL`.
- Jalankan app dan worker dari direktori proyek yang sama supaya `./uploads` menunjuk lokasi yang sama.
- Pertahankan secret saat menjalankan ulang aplikasi. Mengganti kunci enkripsi dapat membuat rahasia TOTP lama tidak bisa dibaca.
- Jalankan `npm run dev` untuk memulai aplikasi dan worker lokal. Atur `WORKER_HEALTH_URL` jika memakai worker terpisah.

### 4.4. Konfigurasi opsional

| Variabel | Kapan diisi |
|---|---|
| `SMTP_URL`, `SMTP_FROM` | Pengiriman email; jika kosong, tautan undangan/reset dikelola secara manual |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Untuk mencoba komentar publik, dengan pasangan key yang mengizinkan hostname pengujian |
| `COMMENT_NOTIFY_EMAIL` | Tujuan notifikasi komentar bila SMTP aktif |
| `CF_ZONE_ID`, `CF_API_TOKEN` | Purge cache Cloudflare saat deployment |
| `TUNNEL_TOKEN`, variabel `RESTIC_*` dan kredensial storage | Produksi pada bagian 11 |

## 5. Pasang dependensi dan hidupkan database

### 5.1. Pasang dependensi

```bash
npm ci
```

Perintah ini memakai versi dependensi dari lockfile. Tunggu sampai selesai tanpa error sebelum melanjutkan.

### 5.2. Hidupkan PostgreSQL 16

```bash
docker compose -f compose.dev.yml config --quiet
docker compose -f compose.dev.yml up -d --wait
docker compose -f compose.dev.yml ps
```

Service `db` harus berjalan dan sehat. Database hanya dipublikasikan ke loopback komputer, dengan port bawaan `5432`.

Jika gagal:

```bash
docker compose -f compose.dev.yml logs --tail=100 db
```

### 5.3. Jalankan migrasi

```bash
npm run db:migrate
```

Migrasi membuat tabel dan struktur yang dibutuhkan aplikasi. Tunggu hingga perintah berhasil. Untuk menjalankan proyek yang sudah ada, tidak perlu menjalankan `db:generate`; perintah tersebut hanya untuk membuat migrasi baru saat mengubah skema.

### 5.4. Buat undangan Super Admin

```bash
npm run seed:admin
```

Terminal akan menampilkan tautan seperti `http://localhost:3000/admin/invite?token=...`. Simpan tautan secara privat; masa berlakunya 72 jam. Password admin tidak ditentukan melalui environment.

Jika admin sudah ada, seed tidak membuat akun duplikat. Bila undangan kedaluwarsa dan password belum pernah dibuat, jalankan seed lagi dengan email bootstrap yang sama. Jika akun sudah aktif, gunakan alur reset password, bukan mengganti email seed untuk memulihkan akun.

## 6. Jalankan aplikasi

Setelah memperbarui kode di proyek yang sudah berjalan, jalankan lagi `npm run db:migrate` sebelum membuka aplikasi. Perintah ini menerapkan migrasi yang belum tercatat pada database di `DATABASE_URL`.

Di terminal pertama:

```bash
npm run dev
```

Biarkan terminal tetap terbuka. Perintah ini membangun CSS publik dan menyalakan worker lokal bersama Next.js. Buka:

- Blog: <http://localhost:3000>
- Login admin: <http://localhost:3000/admin/login>
- Pemeriksaan kesehatan: <http://localhost:3000/api/health>

Di terminal lain, periksa:

```bash
curl -i http://localhost:3000/api/health
```

Respons sehat memuat:

```json
{"status":"ok","db":"ok","worker":"ok","disk":"ok"}
```

## 7. Periksa worker

Perintah `npm run dev` memakai worker yang sudah sehat pada alamat yang dikonfigurasi, atau menjalankan worker lokal dengan direktori unggahan yang sama. Worker mengambil antrean media yang tertinggal saat dimulai. Periksa `http://127.0.0.1:3001/health` atau port worker yang diatur.

Untuk menjalankan worker secara terpisah, gunakan `npm run build:ops` dan `node --env-file=.env dist/worker.js`. Mulai ulang app dan worker setelah mengubah environment. Worker yang dikelola `npm run dev` ikut berhenti saat terminal dihentikan.

## 8. Aktifkan admin dan terbitkan artikel pertama

1. Buka tautan undangan dari langkah 5.4 setelah aplikasi berjalan.
2. Tetapkan password melalui formulir undangan.
3. Masuk di `/admin/login` dengan email seed dan password tersebut.
4. Ikuti pendaftaran TOTP: tambahkan kunci yang ditampilkan ke aplikasi autentikator, lalu masukkan kode aktif. Super Admin wajib menyelesaikan langkah ini sebelum mendapat sesi penuh.
5. Pilih **Tulis artikel**, lalu isi judul dan konten.
6. Pilih kategori jika diinginkan. Publikasi tanpa pilihan kategori memakai **Uncategorized**.
7. Jika menyisipkan gambar, tunggu pemrosesan selesai dan isi alt text atau tandai dekoratif.
8. Tunggu indikator **Tersimpan**, lalu periksa **Preview**.
9. Pilih **Publish/Terbitkan**. Waktu publikasi di masa depan akan menggunakan penjadwalan.
10. Buka halaman blog dan artikel pada `/p/<permalink-artikel>`. Pastikan isi dan media tampil.

Database baru dapat menampilkan daftar artikel kosong; seed admin tidak menjanjikan artikel contoh. Untuk mencoba impor Notion, buka menu **Import → Import dari Notion** dan gunakan [fixture ZIP](../tests/fixtures/notion-export-sample.zip), lalu tunggu worker menyelesaikan job.

## 9. Hentikan dan jalankan kembali

### Menghentikan development

1. Tekan `Ctrl+C` di terminal aplikasi.
2. Hentikan worker manual bila sebelumnya dijalankan di terminal terpisah.
3. Hentikan database:

```bash
docker compose -f compose.dev.yml stop
```

Data tetap tersimpan di volume Docker. Jangan memakai `down -v` untuk penghentian rutin karena opsi tersebut menghapus volume database.

### Menjalankan kembali

```bash
docker compose -f compose.dev.yml up -d --wait
npm run dev
```


Tidak perlu membuat secret atau akun admin ulang. Jalankan `npm ci` bila lockfile berubah, migrasi bila ada migrasi baru, dan `npm run build:ops` bila kode worker berubah atau hasil build belum tersedia.

## 10. Pemeriksaan kode dan pengujian

### Pemeriksaan dasar

```bash
npm run lint
npm run typecheck
npm run build
```

Hentikan server development sebelum build atau E2E karena proses tersebut memakai direktori hasil build yang sama. Build memeriksa hasil kompilasi; untuk deployment standalone, gunakan jalur Docker pada bagian 11. Proyek ini tidak menyediakan script `npm start`.

### Database khusus pengujian

Tes dapat mengubah data. Gunakan database tes terpisah, bukan database artikel development atau produksi. Docker harus aktif karena suite integrasi juga menjalankan PostgreSQL melalui Testcontainers.

Buat database tes baru satu kali pada container development:

```bash
docker compose -f compose.dev.yml exec db sh -c 'createdb -U "$POSTGRES_USER" -O blog blog_test'
```

Jika database sudah ada, gunakan database tes kosong baru atau pastikan data di dalamnya memang boleh diubah. Di satu terminal Bash, ganti password contoh berikut dengan `DB_PASSWORD` Anda:

```bash
export TEST_DATABASE_URL='postgres://blog:GANTI_PASSWORD_BLOG@127.0.0.1:5432/blog_test'
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
DATABASE_URL="$TEST_DATABASE_URL" npm test
npx playwright install --with-deps chromium
DATABASE_URL="$TEST_DATABASE_URL" npm run test:e2e
unset TEST_DATABASE_URL
```

Sesuaikan port jika database development tidak menggunakan `5432`. Instalasi dependensi browser dapat meminta hak administrator. Jalankan Vitest dan Playwright berurutan. Playwright membangun serta memulai aplikasi pada port `3100`, dan worker pada `3101` ketika `TEST_DATABASE_URL` disetel; pastikan kedua port kosong. Rincian ada di [konfigurasi Playwright](../playwright.config.ts).

## 11. Jalankan di server produksi

Gunakan checkout dan environment terpisah dari development. Acuan minimum server dalam PRD adalah 2 vCPU, RAM 4 GB, SSD 64 GB di luar kebutuhan media. Siapkan Docker Engine, Compose, domain Cloudflare, serta penyimpanan backup lokal kedua/NAS dan offsite.

### 11.1. Isi environment produksi

Salin [template environment](../.env.example) pada server dan atur izin `0600`. Isi password dan secret berbeda dari development.

| Variabel | Nilai/ketentuan |
|---|---|
| `APP_URL` | Origin HTTPS, misalnya `https://blog.learnwithriko.my.id` |
| `POSTGRES_PASSWORD`, `DB_PASSWORD` | Dua password acak berbeda |
| `SEED_ADMIN_EMAIL` | Email pemilik akun Super Admin |
| `AUTH_SECRET`, `ENCRYPTION_KEY`, `PUBLIC_REVALIDATE_SECRET` | Nilai acak terpisah sesuai bagian 4 |
| `TUNNEL_TOKEN` | Token konektor Cloudflare Tunnel |
| `AUTH_TRUST_CLOUDFLARE` | `true` hanya jika origin dibatasi ke proxy tepercaya |
| `TURNSTILE_*` | Pasangan key untuk hostname produksi bila komentar digunakan |
| `CF_ZONE_ID`, `CF_API_TOKEN` | Zona blog dan token dengan izin Cache Purge |
| `BACKUP_DIR` | Path absolut disk kedua/NAS yang sudah ter-mount |
| `BACKUP_HOST` | Identitas backup stabil, misalnya `riko-blog` |
| `RESTIC_PASSWORD` | Secret enkripsi backup, simpan terpisah dari server |
| `RESTIC_OFFSITE_REPOSITORY` | Alamat repositori R2/S3/B2 |
| `AWS_*` atau `B2_*` | Kredensial backend offsite yang dipilih |

Compose mengisi `DATABASE_URL`, alamat worker, dan URL app internal sendiri. Nilai `DATABASE_URL` loopback pada template digunakan oleh perintah lokal, bukan koneksi antarkontainer.

### 11.2. Siapkan Tunnel dan backup

1. Ikuti [panduan Cloudflare](CLOUDFLARE.md): arahkan public hostname ke `http://app:3000`, atur HTTPS, Access, cache, dan Turnstile.
2. Ikuti [panduan backup](RESTORE.md): siapkan bucket offsite, kredensial, dan mount disk kedua/NAS.
3. Buat direktori backup di mount yang sudah aktif. Contoh jika mount berada di `/mnt/riko-backups`:

```bash
sudo install -d -m 0700 -o 1000 -g 1000 /mnt/riko-backups
```

Set `BACKUP_DIR=/mnt/riko-backups`. Pastikan lokasi tersebut benar-benar berada pada media backup yang dipilih, bukan sekadar folder disk utama.

### 11.3. Build dan mulai layanan

Untuk instalasi baru dengan repositori backup baru:

```bash
docker compose --profile production config --quiet
docker compose --profile production build app backup
docker compose --profile production run --rm --no-deps backup init offsite
docker compose --profile production up -d --wait
docker compose --profile production ps
```

Inisialisasi backup dilakukan sekali untuk repositori baru. Bila memakai backup yang sudah ada, ikuti prosedur pemulihan di [RESTORE.md](RESTORE.md).

App menjalankan migrasi dan seed otomatis sebelum menerima trafik. Worker dimulai otomatis dan berbagi volume unggahan dengan app.

### 11.4. Verifikasi dan aktifkan admin

```bash
docker compose logs --tail=100 app
docker compose logs --tail=100 worker
docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(async r => { console.log(await r.json()); if (!r.ok) process.exitCode = 1 })"
```

Ambil tautan undangan pertama dari log app secara privat, buka domain HTTPS, lalu selesaikan password dan TOTP seperti bagian 8. Periksa connector Tunnel di dashboard Cloudflare.

[Compose produksi](../docker-compose.yml) tidak memublikasikan port app atau database ke host. Karena itu, `http://localhost:3000` pada host bukan alamat akses deployment ini; gunakan domain Tunnel. Compose tanpa profil `production` juga tidak otomatis membuka port ke browser host.

### 11.5. Periksa backup

```bash
docker compose --profile production exec backup /usr/local/bin/blog-backup run
docker compose --profile production exec backup /usr/local/bin/blog-backup snapshots local
docker compose --profile production exec backup /usr/local/bin/blog-backup snapshots offsite
./scripts/restore-test.sh offsite
```

Pastikan snapshot tersedia dan uji restore berhasil sebelum mengandalkan backup otomatis. Jadwal backup adalah 02.00 WIB; prosedur retensi dan pemulihan penuh ada di [RESTORE.md](RESTORE.md).

### 11.6. Update dan penghentian

Ambil backup, perbarui checkout ke versi yang akan dipasang, lalu jalankan:

```bash
docker compose --profile production up -d --build --wait
docker compose --profile production ps
```

Periksa health, login, artikel, media, dan log worker setelah update. Untuk penghentian sementara seluruh layanan:

```bash
docker compose --profile production stop
```

Perintah tersebut mempertahankan volume database dan media. Mulai kembali dengan `docker compose --profile production up -d --wait`.

## 12. Pemecahan masalah

| Gejala | Pemeriksaan dan solusi |
|---|---|
| `npm ci` gagal karena versi Node | Gunakan Node 22.x, lalu ulangi instalasi |
| Docker tidak dapat dihubungi | Periksa `docker info`, aktifkan daemon/Desktop, dan periksa akses akun ke Docker |
| Port database `5432` terpakai | Ubah `DEV_DB_PORT=5433` dan port `DATABASE_URL` ke `5433`, lalu jalankan ulang Compose development |
| Password database ditolak | Cocokkan `DATABASE_URL` dengan `DB_PASSWORD`; perubahan `.env` tidak mengubah password pada volume PostgreSQL yang sudah terinisialisasi. Gunakan kredensial lama atau lakukan rotasi password database secara terencana |
| Tabel atau kolom tidak ditemukan, misalnya `posts.permalink_mode` | Jalankan `npm run db:migrate` pada database yang digunakan aplikasi |
| Seed gagal | Periksa koneksi database, migrasi, format email, dan `APP_URL` |
| Undangan tidak berlaku | Jika password belum dibuat dan undangan kedaluwarsa, ulangi seed dengan email sama; akun aktif memakai reset password |
| Login atau mutasi ditolak | Samakan origin browser dengan `APP_URL`, termasuk skema dan port; restart setelah perubahan env |
| Login melalui IP LAN gagal | Cookie sesi memakai `Secure`; gunakan localhost untuk development atau HTTPS untuk akses di luar localhost |
| TOTP selalu ditolak | Sinkronkan waktu ponsel dan server, pastikan akun autentikator benar serta `ENCRYPTION_KEY` tidak berubah |
| Upload/impor terus menunggu | Periksa worker, koneksi DB, dan kesamaan `UPLOADS_DIR` app/worker |
| Poster video tidak dibuat | Periksa ketersediaan FFmpeg pada lingkungan worker |
| Artikel baru belum tampil | Periksa worker, `INTERNAL_APP_URL`, serta kesamaan `PUBLIC_REVALIDATE_SECRET`; pada produksi periksa purge Cloudflare |
| Komentar gagal dikirim | Periksa pasangan key Turnstile, hostname, dan akses jaringan ke layanan Turnstile |
| Health HTTP 503 | Periksa log app, DB, worker, ruang disk, dan izin direktori unggahan |
| CSS publik belum mengikuti perubahan | Jalankan `npm run build:public-css`, lalu muat ulang browser |
| Tes integrasi gagal menghidupkan container | Pastikan Docker aktif dan image PostgreSQL bisa diunduh |
| E2E gagal karena port digunakan | Kosongkan port `3100`/`3101`; hentikan proses build/dev yang memakai checkout sama |
| Produksi tidak dapat dibuka di localhost | Gunakan domain Cloudflare Tunnel; port host tidak dipublikasikan oleh Compose produksi |
| Backup gagal menulis direktori | Pastikan mount aktif, direktori ada, dan UID/GID `1000:1000` memiliki akses |

Jika port app `3000` sudah digunakan, hentikan proses lain atau ubah `APP_URL` dan `INTERNAL_APP_URL` ke port pilihan, misalnya `3002`, lalu jalankan `npm run dev -- --port 3002`. Restart worker setelah perubahan tersebut. Buat tautan undangan baru dengan origin yang benar bila diperlukan sebelum aktivasi akun.

## 13. Checklist keberhasilan

- [ ] Database sehat dan migrasi selesai tanpa error.
- [ ] App serta worker berjalan.
- [ ] `/api/health` HTTP 200 dan worker ikut diperiksa.
- [ ] Super Admin berhasil mengaktifkan password dan TOTP.
- [ ] Artikel dapat disimpan, dipreview, diterbitkan, dan dibuka secara publik.
- [ ] Gambar selesai diproses dan tampil pada artikel.
- [ ] Aplikasi dapat dihentikan serta dinyalakan kembali tanpa kehilangan data.
- [ ] Untuk produksi: HTTPS, Access, Tunnel, backup lokal/offsite, dan uji restore telah diverifikasi.

Panduan ini disusun dari konfigurasi repositori. Keberhasilan instalasi di perangkat atau server Anda perlu dikonfirmasi dengan langkah verifikasi di atas.
