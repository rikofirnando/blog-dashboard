# Blog Dashboard

Fondasi blog dan CMS mandiri dengan autentikasi, RBAC, API artikel dan media, serta renderer server. Rujuk [PRD v2.0](docs/PRD%20Add%20Blog%20Feature%20Page.md) dan [AGENTS.md](AGENTS.md).

Untuk instalasi dari awal, baca **[Panduan menjalankan Blog Dashboard langkah demi langkah](docs/PANDUAN-MENJALANKAN.md)**. Panduan mencakup konfigurasi lokal, aktivasi admin, worker, pengujian, produksi, dan pemecahan masalah.

## Development

Butuh Node.js 22, npm, dan Docker Compose. Salin `.env.example` menjadi `.env`. Isi kedua password database dengan nilai acak alfanumerik yang berbeda, sesuaikan password di `DATABASE_URL`, dan isi `SEED_ADMIN_EMAIL`.

```sh
npm ci
docker compose -f compose.dev.yml up -d --wait
npm run db:migrate
npm run seed:admin
npm run dev
```

Buka `http://localhost:3000`, coba ganti tema dan muat ulang. Jalankan `curl -i http://localhost:3000/api/health`. Perintah dev menjalankan Next.js dan worker media. Respons sehat mencantumkan `worker: ok`.

Seed mengisi 13 izin dan membuat satu Super Admin dengan `password_hash` kosong. Undangan berlaku 72 jam. Hanya hash SHA-256 token yang tersimpan di DB. Simpan tautan dari log pertama secara privat. Jalankan seed lagi untuk memverifikasi bahwa undangan baru tidak diterbitkan. Buka tautan untuk menetapkan kata sandi, lalu masuk dan daftarkan TOTP sebelum mendapat sesi Super Admin.

## Produksi dengan Compose

Untuk deploy pertama di server sendiri, lihat [panduan deploy on-premise](docs/DEPLOY-ON-PREMISE.md) untuk estimasi kapasitas VM, persiapan host, verifikasi, dan rollback.

1. Siapkan Docker Engine dan plugin Docker Compose di server. Salin `.env.example` ke `.env`, atur izin `0600`, dan isi `APP_URL` dengan origin HTTPS. Buat secret berbeda untuk aplikasi, enkripsi TOTP, revalidasi, serta Restic. Gunakan password PostgreSQL yang berbeda untuk role bootstrap dan role aplikasi.
2. Buat Tunnel dan kebijakan zona sesuai [panduan Cloudflare](docs/CLOUDFLARE.md). Siapkan disk backup lokal kedua atau NAS dan satu bucket offsite sesuai [panduan backup dan restore](docs/RESTORE.md).
3. Bangun kedua image dan inisialisasi repositori backup sebelum menyalakan profil produksi.

   ```sh
   docker compose --profile production config --quiet
   docker compose --profile production build app backup
   docker compose --profile production run --rm --no-deps backup init offsite
   docker compose --profile production up -d --wait
   docker compose --profile production ps
   ```

4. Periksa status app dari `/api/health` dan connector di dashboard Cloudflare. Pada instalasi pertama, ambil tautan undangan Super Admin dari `docker compose logs app` dan simpan privat. Pastikan backup pertama muncul di dashboard Super Admin. Jalankan uji restore offsite sebelum mengandalkan jadwal otomatis.

App menjalankan migrasi dengan advisory lock sebelum seed dan menerima trafik. App dan worker berjalan sebagai non-root, berbagi `/uploads`, dan terhubung ke DB di jaringan internal. Cloudflared dan layanan yang membutuhkan API eksternal memakai jaringan keluar. Port database, app, dan metrics tidak dipublikasikan ke host.

### Variabel deployment

| Kelompok | Variabel |
|---|---|
| PostgreSQL | `POSTGRES_PASSWORD`, `DB_PASSWORD` dan `DATABASE_URL` untuk development |
| Blog | `APP_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `SEED_ADMIN_EMAIL` |
| Tunnel dan cache | `TUNNEL_TOKEN`, `AUTH_TRUST_CLOUDFLARE`, `PUBLIC_REVALIDATE_SECRET`, `CF_ZONE_ID`, `CF_API_TOKEN` |
| Komentar dan SMTP | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SMTP_URL`, `SMTP_FROM`, `COMMENT_NOTIFY_EMAIL` |
| Backup | `BACKUP_DIR`, `BACKUP_HOST`, `RESTIC_PASSWORD`, `RESTIC_OFFSITE_REPOSITORY`, kredensial `AWS_*` atau `B2_*`, dan opsional `BACKUP_ALERT_URL` |

Untuk update, ambil perubahan repo sesuai prosedur deployment, lalu jalankan `docker compose --profile production up -d --build --wait`. Jalankan backup sebelum update besar dan periksa job worker sesudahnya. Tanpa profil `production`, Compose menjalankan app, worker, dan DB untuk bootstrap lokal atau CI.

## Verifikasi

```sh
npm run lint
npm run typecheck
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Jalankan Docker untuk suite integrasi Testcontainers. Untuk tes fondasi dan Playwright, arahkan `TEST_DATABASE_URL` ke database PostgreSQL 16 kosong khusus tes. Jalankan `DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate`, lalu `npm test` dan `npm run test:e2e` secara berurutan dengan variabel tersebut. CI juga menguji bootstrap Compose.

Jalankan `npm run db:generate` untuk membuat migrasi skema baru. `src/db/triggers.sql` mendokumentasikan definisi trigger awal. Perubahan trigger juga harus dikirim sebagai migrasi baru.

## Autentikasi dan RBAC

Isi `AUTH_SECRET` dan `ENCRYPTION_KEY` dengan dua nilai berbeda dari `openssl rand -hex 32`. `AUTH_SECRET` dipakai untuk hash privat alamat IP dan bucket pembatasan login. `ENCRYPTION_KEY` dipakai untuk enkripsi rahasia TOTP. Pertahankan kedua nilai saat redeploy. Tetapkan `APP_URL` ke origin yang sama persis dengan URL browser. Gunakan HTTPS di luar localhost karena cookie sesi selalu `Secure`.

Di belakang Cloudflare, aktifkan `AUTH_TRUST_CLOUDFLARE=true` hanya jika akses langsung ke origin ditutup dan Tunnel mengisi `CF-Connecting-IP`. Tanpa proxy tepercaya, semua koneksi berbagi kuota IP; kuota akun tetap berlaku. Undangan berlaku 72 jam dan reset kata sandi berlaku satu jam. Isi `SMTP_URL` (`smtps://` atau `smtp://` dengan STARTTLS) dan `SMTP_FROM` jika SMTP aktif. Admin mendapat tautan manual saat SMTP kosong atau pengiriman gagal. Lihat [catatan hardening](docs/SECURITY-HARDENING.md) untuk konfigurasi gateway privat dan pemeriksaan pascadeploy.

Akun bootstrap Fase 1 tetap dapat memakai tautan undangan yang belum kedaluwarsa. Jika tautan sudah kedaluwarsa dan kata sandi belum dibuat, jalankan ulang `npm run seed:admin` dengan email bootstrap yang sama untuk menerbitkan tautan baru. Modul autentikasi menggunakan tabel PostgreSQL yang sudah ada dan migrasi `0001_auth_rbac.sql`, dengan token dan ID sesi yang disimpan sebagai hash. Semua izin dibaca dari DB setiap request. Manajer delegasi hanya dapat memberikan izin yang dimilikinya dan hanya dapat mengubah akun tanpa hak yang lebih tinggi. Super Admin tidak dapat menurunkan atau menonaktifkan akunnya sendiri.

Di **Pengguna**, undangan aktivasi tertunda menampilkan waktu kedaluwarsa. Di **Keamanan & registrasi**, undangan pendaftaran privat berlaku tujuh hari dan tetap membutuhkan persetujuan. Kirim ulang mengganti tautan lama; pembatalan menonaktifkan tautan tanpa menghapus atau menangguhkan akun. Tautan manual hanya tersedia dari hasil pembuatan atau kirim ulang. Detail akun menampilkan riwayat login, sesi aktif, dan aktivitas keamanan terakhir.

### Verifikasi manual Fase 2

1. Jalankan `npm run db:migrate` dan `npm run seed:admin` pada database development baru, lalu `npm run dev`. Buka undangan Super Admin, tetapkan kata sandi, dan masuk di `/admin/login`. Tambahkan kunci ke autentikator, lalu masukkan kode. Pastikan profil baru terbuka setelah verifikasi.
2. Dari `/admin/users`, undang pengguna dengan preset Reviewer. Gunakan tautan di UI pada browser terpisah. Akun tersebut bisa membuka profil dan ditolak saat membuka halaman manajemen pengguna.
3. Dari akun Super Admin, nonaktifkan Reviewer. Muat ulang profil di browser Reviewer untuk memastikan sesi lama berakhir. Aktifkan kembali akun sebelum meminta tautan reset kata sandi.
4. Jalankan `npm test` dengan Docker aktif untuk matriks AC-R1–AC-R5 di PostgreSQL 16 Testcontainers. Untuk Playwright, isi `TEST_DATABASE_URL` dengan database tes kosong yang sudah termigrasi, lalu jalankan `npm run test:e2e`.

## API artikel dan media

Migrasikan database dengan `npm run db:migrate`. Pada development, jalankan `npm run dev` untuk app dan worker. Keduanya memakai `UPLOADS_DIR` yang sama. Di Compose, worker dimulai otomatis. Untuk poster video, pasang `ffmpeg` pada lingkungan worker. Video tetap dapat diputar bila poster tidak dapat dibuat. Gambar tahun/bulan dan file sementara berada di volume media. GIF diproses menjadi WebP dari frame pertama.

1. Masuk dengan akun yang berizin. Kirim JSON ke `POST /api/admin/posts` dengan `title` dan opsional `contentJson` berupa dokumen TipTap. Kirim `Origin` yang sama dengan `APP_URL` dan sertakan cookie sesi untuk mutasi. `GET /api/admin/posts` menerima `page`, `limit`, `q`, `status`, `language`, `categoryId`, `authorId`, `permalink` dan `trash=true`.
2. Ubah artikel lewat `PATCH /api/admin/posts/:id` dengan nilai `version` terakhir. Kirim ulang versi lama untuk memeriksa `409 VERSION_CONFLICT`. Periksa `/revisions` dan pulihkan snapshot melalui `POST /revisions/:revisionId/restore` dengan versi saat ini. Body `publish`, `unpublish`, `archive` dan `schedule` juga menyertakan versi. Untuk `schedule`, sertakan `publishedAt` berupa timestamp ISO dengan offset. Publikasi tanpa pilihan kategori memakai **Uncategorized**. Alt text untuk gambar nondekoratif dan batas satu jump break tetap berlaku.
3. Ubah permalink artikel terbit dan periksa `GET /p/:permalinkLama` dengan redirect otomatis dinonaktifkan. Rute mengembalikan `301` ke alamat baru. `DELETE /api/admin/posts/:id` memindahkan ke Trash. Gunakan `POST /restore` untuk memulihkan atau `DELETE ?permanent=true` untuk menghapus artikel yang sudah di Trash.
4. Unggah gambar melalui `POST /api/admin/media` sebagai multipart field `file` atau body biner dengan header opsional `X-Filename`. Gambar dibatasi 20 MB secara default. Untuk tus gunakan `/api/admin/uploads` dengan batas 95 MB. Setelah chunk terakhir, `X-Media-Id` mengidentifikasi aset. Jika respons selesai terputus, coba `HEAD` pada upload URL. `POST /api/admin/media` dengan JSON `{"uploadId":"<ID dari URL tus>"}` bisa mengulang registrasi dari unggahan lengkap. Periksa `GET /api/admin/media/:id` sampai status `ready`. Gambar menyediakan WebP dan dimensi, varian responsif, serta blurhash. Tautan video mendukung `Range`. `GET /api/admin/media?orphan=true` menampilkan media tanpa referensi lebih dari 30 hari.

Renderer membentuk HTML, TOC, excerpt, jumlah kata, dan estimasi waktu baca dari JSON TipTap. Pengujian AC-E4 menggunakan fixture struktural inert untuk memeriksa penolakan elemen, atribut, dan host iframe terlarang. Suite Vitest memakai PostgreSQL 16 Testcontainers dan menjalankan handler antrean yang sama dengan worker. Fixture HEIC dan MP4 dibuat dari gambar dan video warna sintetis.

## Dashboard, Editor, dan Post Settings

1. Jalankan `npm run db:migrate` dan `npm run dev`, lalu masuk. Mulai dari **Tulis artikel** di dashboard atau buka draf lewat daftar artikel. Arahkan kursor ke ikon toolbar untuk melihat namanya. Pilih teks untuk memeriksa status aktif ikon dan gunakan pilihan **Paragraf** untuk melihat pratinjau Heading 1–9. Menu seleksi dan shortcut `/` tersedia di area isi. Gunakan `#` diikuti spasi untuk Heading 1 pada editor, yang tersimpan sebagai `h2` pada HTML.
2. Isi judul dan pilih kategori. Setelah perubahan berhenti selama tiga detik, periksa indikator **Tersimpan**. Selama pengetikan terus-menerus, autosave jatuh tempo setelah 30 detik. Putuskan jaringan, edit kembali, lalu sambungkan jaringan untuk melihat draf cadangan di IndexedDB tersinkron. Cadangan terkait akun dan tab sehingga memuat ulang tab yang sama dapat mengembalikan perubahan lokal.
3. Buka satu draf lewat dua sesi. Simpan draf di sesi pertama, lalu simpan draf dengan versi lama di sesi kedua. Pilih **Muat versi terbaru** atau **Timpa** jika memegang `post:update:any`. **Riwayat revisi** menampilkan perbandingan teks dan pemulihan judul serta isi.
4. Sisipkan gambar melalui toolbar, drag-drop, paste, atau pilihan dari pustaka. Isi **Alt text gambar** atau tandai dekoratif, lalu terbitkan. Waktu terbit pada sidebar memakai Asia/Jakarta. Waktu masa depan mengubah aksi menjadi **Jadwalkan**. **Preview** merender langsung isi yang sedang diedit.
5. Periksa daftar artikel dengan filter dan aksi massal, detail penggunaan media, taksonomi, serta menu **Audit** dan **Pengaturan** sesuai izin. Pengaturan menyimpan identitas situs dan tautan sosial. Kredensial SMTP tetap di konfigurasi deployment.

Klik kanan pada isi artikel atau tekan **Shift+F10** untuk membuka menu konteks. Coba pilih teks, buka **Format → Highlight**, lalu pilih warna. Ulangi di tepi layar dan tekan **Esc** untuk menutup menu. **Paste** menerima format yang didukung editor, sedangkan **Paste as plain text** memakai teks biasa. Peramban dapat meminta izin clipboard.

**Math** dan **Math block** menyimpan sumber LaTeX sebagai teks. **Footnote** menambahkan rujukan bernomor yang tertaut ke catatan kaki, dan **Comment** menyimpan catatan khusus editor. **New base** menyisipkan paragraf kosong setelah blok aktif. **Paragraph → Heading 6** membuat tingkat terdalam dan tetap memakai elemen HTML `h6`. Simpan dan muat ulang draf, lalu gunakan **Preview** untuk memeriksa hasilnya.

### Uji unggahan, permalink, dan tata letak tabel

- Unggah PNG dari ikon **Gambar**, seret gambar ke kanvas, lalu unggah dari **Media**. Periksa gambar tampil di editor dan tersedia di Pustaka Media. Periksa status worker di /api/health bila pekerjaan tertahan.
- Di **Post Settings**, ubah judul pada mode **Automatic Permalink** lalu coba **Custom Permalink**. Buka tautan `/<slug>.html` untuk melihat draf terbaru di tab baru. Terbitkan dengan kategori kosong, lalu buka tautan yang sama dan periksa kategori **Uncategorized**.
- Buat tabel. Arahkan pointer ke pemisah kolom di sisi atas atau pemisah baris di sisi kiri, lalu klik tombol **+**. Klik kanan sel dan buka **Table** untuk menyisipkan atau menghapus baris dan kolom.
- Arahkan pointer ke ikon aksi artikel untuk melihat tooltip. Klik ikon matahari/bulan dan periksa kontras kanvas, tabel, panel, serta input di tema gelap.

### Uji manual format dan mode editor

- Pilih teks, buka **Font → Kelola Font**, dan unggah lebih dari satu file font. Muat ulang untuk memeriksa pilihan serta daftar font kustom. Berkas font kustom disimpan melalui IndexedDB browser. Font rekomendasi memakai font sistem atau Google Fonts di editor saat jaringan tersedia.
- Buka **Warna Teks** dan **Warna Sorotan**. Pilih preset, geser spektrum, atau ubah HEX dan salah satu kanal RGB. Tekan **Terapkan**, lalu periksa indikator warna di toolbar.
- Pilih **Heading 9** atau gaya seperti **Intense Quote**, atur jarak **3.0**, dan gunakan tombol Character Border atau RTL. Uji indentasi dengan Ctrl+M/Ctrl+Shift+M dan pilih simbol di **Bullet Library**. Ctrl+Shift+L mengaktifkan atau menghapus bullet list.
- Buat artikel panjang dan gulir bagian isi. Coba ubah isi di **Markdown View** dan **HTML View** lalu kembali ke **Compose View**. Format khusus memakai fragmen HTML di Markdown agar atributnya tetap bertahan. Tekan Escape lalu Tab untuk keluar dari kanvas dengan keyboard.

### Uji manual penyempurnaan dashboard

- Di **Artikel**, ketik sebagian judul atau permalink lalu ubah Status, Kategori, Penulis, Bahasa, dan Urutan. Pastikan hasil berubah otomatis. Klik **Terapkan filter** untuk memuat ulang hasil dari server.
- Dari panah di samping **Task list**, coba kedua mode, centang item, lalu periksa posisi teks dan coretan setelah simpan. Ubah ke **Markdown View** atau **HTML View** dan periksa kanvas mulai tepat di bawah toolbar. Blokir izin clipboard setelah menyalin teks dari editor dan coba **Paste**.
- Di **Post Settings**, tempel `ai, claude, tutorial,` dan uji Enter serta Backspace. Buka kalender inline **Waktu terbit**, pilih tanggal dan jam atau ketik manual, kemudian coba **Sekarang** dan **Reset**.
- Sisipkan video, arahkan pointer ke blok, lalu coba preset, drag handle, perataan, dan edit URL. Periksa hasil di Markdown, HTML, dan pratinjau. Jalankan pemeriksaan di kedua tema.
- Setelah migrasi `0004_audio_media` berjalan dan worker aktif, sisipkan audio dari file atau URL HTTPS. Periksa play/pause, seekbar, durasi, kecepatan, volume, dan mute di editor serta artikel terbit. Unggahan langsung audio dibatasi 20 MB per file. Dukungan format pemutaran mengikuti browser.
- Unggah satu gambar sebagai **Sampul**, unggah beberapa gambar ke galeri, lalu ganti dan hapus sampul. Isi alt text sebelum terbit.

## Preview dan Import

1. Nyalakan app dan worker dengan `UPLOADS_DIR` yang sama. Buka artikel di editor dan klik **Preview**. Ubah isi artikel lalu periksa pembaruan iframe. Ganti Desktop, Tablet, Mobile, Email, dan Social. Periksa zoom Desktop, rotasi Tablet/Mobile, tema, dan bahasa.
2. Klik **Bagikan preview** dan buka tautan dari jendela privat. Respons memuat `X-Robots-Tag: noindex, nofollow` dan halaman memuat meta robots. Tautan menunjukkan versi terakhir yang tersimpan, berlaku tujuh hari, dan ikut gugur saat artikel masuk Trash atau `AUTH_SECRET` diganti.
3. Masuk dengan izin `notion:import`. Buka **Import → Import dari Notion**, pilih `tests/fixtures/notion-export-sample.zip`, dan tekan **Impor ZIP**. Periksa progres dan laporan, buka draf **Panduan** dan **Sisipan**, lalu pastikan masing-masing gambar termuat di editor dan iframe. Artikel hasil impor berstatus draf. Link antarhalaman memakai permalink baru dan aktif setelah artikel tujuan terbit.
4. **Impor ulang** tersedia selama tujuh hari setelah pengajuan. Arsip tersimpan di volume unggahan privat dan worker menghapusnya setelah masa simpan habis. Bagian unggahan berukuran maksimal 95 MB dan ekstraksi mencakup maksimal 5.000 entri dan 1 GB gabungan. Aset yang siap dipakai tampil lewat `/uploads/notion-import/{id}/…`.
5. Jalankan `npm test` dengan Docker aktif. Untuk Playwright, arahkan `TEST_DATABASE_URL` ke PostgreSQL 16 khusus tes yang telah dimigrasi, lalu jalankan `npm run test:e2e`. Playwright memulai app dan worker. Snapshot AC-P1 membandingkan isi iframe dengan HTML artikel setelah publish dan tautan preview yang dapat dibuka tanpa sesi. Tes juga membuka `/p/:permalink` setelah publikasi dan membandingkan isi artikelnya.

Untuk file Markdown atau Obsidian, buka **Import → Import dari Markdown / Obsidian** dan pilih satu atau beberapa file `.md`. Judul diambil dari `title` di frontmatter YAML, heading pertama tingkat 1, atau nama file. Setiap file menghasilkan draf. Bukalah draf dan simpan perubahan untuk memeriksa hasil impor. Tautan Markdown biasa antardokumen dalam satu batch diarahkan ke permalink draf tujuan. Lampiran yang tidak tersedia tercantum pada peringatan impor.

## Halaman publik dan komentar

Sitemap mencakup URL kanonis blog. Lab simulasi `/latihan` berada di luar sitemap dan tetap dapat diakses lewat navigasi publik. Beranda `/?lang=en` memakai kanonis `/` karena kedua tampilan menyajikan daftar artikel yang sama. Pasangan artikel terjemahan memakai `hreflang` pada permalink masing-masing.

1. Jalankan migrasi, app, dan worker. Di development, gunakan origin browser yang sama dengan `APP_URL`. Atur `INTERNAL_APP_URL=http://127.0.0.1:3000` sesuai port app serta `PUBLIC_REVALIDATE_SECRET` yang sama di app dan worker. Compose memakai URL layanan internal.
2. Terbitkan artikel dengan kategori, tag, dan minimal tiga heading. Buka indeks, filter, pencarian, dan halaman baca. Periksa daftar isi, progress baca, metadata, `/og/{permalink}.png`, `/sitemap.xml`, `/rss.xml`, dan `/atom.xml`. Ubah permalink lalu buka URL lama untuk memeriksa respons 301.
3. Buka artikel dan periksa bahwa Komentar langsung mengikuti tombol Share terakhir. Kirim komentar bersih dan setujui dari tabel **Komentar**. Coba balasan, Suka, sembunyikan/tampilkan, dan Hapus lalu Undo. Mode **Perlu Persetujuan Admin** berlaku secara default dan dapat diganti ke **Otomatis Terima** di tabel.
4. Isi `CF_ZONE_ID` dan `CF_API_TOKEN` untuk purge Cloudflare. Token hanya perlu izin **Cache Purge** pada zona blog. Pertahankan header cache dari origin, abaikan cache untuk sesi admin dan `/api/internal/*`, serta gunakan URL API dengan urutan `limit` lalu `lang`. Setelah publish, periksa status origin dan header cache di edge dari sesi anonim.
5. Jalankan `npm test` dan `npm run test:e2e` berurutan. Playwright menjalankan build produksi dengan fixture lokal untuk respons Turnstile dan memeriksa axe pada indeks serta halaman baca. Untuk perubahan CSS saat development, jalankan `npm run build:public-css`. Build produksi membangkitkan stylesheet tersebut secara otomatis.

Isi `TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` untuk memakai Turnstile. Form memakai proof-of-work jika kedua kunci belum tersedia. Aktifkan `AUTH_TRUST_CLOUDFLARE=true` hanya jika origin dibatasi ke proxy Cloudflare tepercaya, agar cooldown dan kuota IP memakai IP pengunjung. Jika SMTP aktif, worker mengirim notifikasi komentar pending ke `COMMENT_NOTIFY_EMAIL` atau alamat seed admin.

`GET /api/public/posts?limit=3&lang=id` menyediakan payload untuk portofolio. Halaman publik dirender sebagai HTML di server dengan JavaScript kecil untuk tema dan interaksi. Next menyimpan hasil pembacaan data publik hingga satu jam dan menyimpan halaman baca untuk ISR. Worker memicu invalidasi melalui antrean yang dicatat dalam transaksi yang sama dengan perubahan artikel atau status komentar.

### Uji tata letak editor dan pengelolaan artikel

- Ubah lima mode dan empat level zoom di modal **Preview**. Periksa ukuran kotak luar, kartu Social tanpa sampul, dan tombol baca di cuplikan Email. Tutup dengan ×.
- Pada layar kecil, buka menu sidebar dan navigasikan ke Artikel. Dari menu avatar, buka **Edit Profil**, unggah foto, tambahkan skill katalog dan custom, lalu simpan. Cek hasilnya dalam tema terang dan gelap.
- Pada editor desktop, bandingkan batas bawah editor dan Post Settings. Berpindahlah antar mode, periksa ukuran teks serta kanvas, lalu coba Undo/Redo dan ekspor di kedua mode sumber.
- Buka pemilih waktu WIB, pilih hari, jam, dan menit, lalu terapkan. Salin permalink melalui ikon di sebelah URL dan periksa clipboard.
- Cari artikel melalui ikon **Daftar artikel** di editor. Pilih artikel untuk dipindah ke Trash dan tekan **Undo** dalam tiga detik. Ulangi pada halaman **Artikel**, biarkan penghitung selesai, lalu periksa Trash.
- Simpan dua versi isi berbeda. Buka **Riwayat revisi**, periksa label versi dengan waktu WIB, nomor baris, dan ringkasan diff.

### Uji iklan, komentar, impor, dan Scheduler

- Jalankan migrasi, lalu buka **Iklan** dengan izin pengaturan. Tambahkan dua gambar horizontal pada posisi Tengah dan satu gambar vertikal pada Kanan. Simpan durasi tayang, aktifkan kedua slot, dan buka artikel untuk memeriksa posisi, swipe, slideshow, jeda antar-klik penutup dan reset saat reload, serta kedaluwarsa. Durasi dihitung saat banner dibuat, diubah durasinya, atau dimulai ulang.
- Pada **Komentar**, ubah jeda, kirim komentar bersih dan komentar promosi, lalu cek **Reload**, badge, dan aksi ikon. Periksa kedua tab **Import** untuk hasil, nama file, dan penghapusan entri riwayat.
- Pada **Scheduler**, buat rule bulanan atau tahunan dengan beberapa slot. Coba target sosial **Postingan & Story**, lalu periksa antrean dan **Segarkan**. Buka ikon info pada halaman pengelolaan untuk melihat deskripsi singkat.

### Uji Media, Taksonomi, dan Notifikasi

- Bandingkan List dan Grid Media. Gunakan gambar yang menjadi sampul artikel, video, dan dokumen untuk memeriksa kelompok, tipe, resolusi, tooltip unggah, dan total hasil. Pilih kelompok dari header tabel.
- Buka Artikel dan Media dalam kedua mode untuk memeriksa badge total. Pada Grid, gunakan Pilih Semua untuk menyeleksi hasil filter.
- Periksa preset 100 kategori dan 100 tag di Taksonomi. Tombol Muat preset IT tersedia jika kedua daftar kosong. Coba simpan nama yang sama dengan kapitalisasi, spasi, dan slug berbeda. Buka Postingan dari Moderasi Komentar, lalu klik isi notifikasi komentar untuk memeriksa fokus dan status baca.

- Pada halaman baca, gulir dan periksa header dan tombol Kembali ke atas. Cari dari ikon di samping Portofolio. Pastikan Daftar Isi bisa digulir dari dalam dan iklan kanan tanpa bingkai menampilkan kontrol saat disorot.
- Di Media, periksa judul tiap tabel, ukuran atau jumlah halaman PDF, serta durasi audio. Uji Play/Pause, Stop, seek, dan mute dari kartu audio. Di dashboard, periksa kontrol kanan atas dan tombol Keluar di bawah sidebar.


### Uji penyempurnaan blog dan dashboard

- Buka blog pada browser yang memilih mode gelap di sistem. Tema awal tetap terang. Ganti tema, berpindah halaman, lalu buka Preview dari editor dan muat ulang untuk memeriksa pilihan tersimpan.
- Bandingkan lebar Beranda, Artikel, Kategori, Tentang, dan Portofolio. Buka pencarian navbar, bersihkan kata kunci, lalu kirim dengan Enter atau ikon kaca pembesar. Periksa pada layar desktop, tablet, dan ponsel.
- Buat draf, sisipkan coretan dari Compose, simpan, lalu muat ulang dan pilih **Edit Coretan**. Coba Perbesar, Undo, dan Redo. Terbitkan dengan alt text, buka artikel, dan unduh PDF untuk memeriksa PNG, tautan penulis, dan callout.
- Buka **Stats**, pilih tahun, bulan, dan status, lalu klik grafik dan heatmap. Bandingkan hasil dengan data artikel dan jam tayang WIB.
- Periksa 18 template **Scheduler**, termasuk tanggal 30 dan 31. Edit template dan coba rule biasa dengan target Keduanya. Buka notifikasi dari lonceng dan halaman penuh. Periksa badge baca dan fokus pada baris Scheduler atau komentar.
- Buka dokumen PDF di **Media**. Uji indikator halaman, reset zoom, Fit Width, layar penuh, dan tombol tutup dalam kedua tema.
- Periksa metrik dan aksi **Moderasi komentar** serta **Iklan**. Uji banner utama dan fallback, CTR, kuota, dan batas sesi. Pastikan iklan hilang di bawah 1024 px. Pada desktop, tutup iklan kanan dengan lima klik berjarak satu detik pada pengaturan bawaan dan periksa ekspansi kolom baca.


### Pendaftaran dan login penulis

Jalankan migrasi sebelum memperbarui app dan worker. Build standalone memakai Webpack karena proses PostCSS Turbopack membutuhkan port internal yang dapat diblokir oleh lingkungan build. Buka `/register`, isi CAPTCHA, lalu periksa lonceng dan tab **Permintaan Pendaftaran**. Setujui akun dengan preset Author untuk akses draf, atau pilih izin lain. Akun yang ditolak tetap tercatat pada tabel persetujuan dan Audit.

- **Pengguna → Aturan Registrasi & Keamanan** menyediakan pengaturan pendaftaran, CAPTCHA, metode masuk, daftar domain, dan undangan sekali pakai. Whitelist menerima alamat atau domain yang diizinkan untuk mendaftar. Bukti kepemilikan alamat tetap diperoleh melalui OTP email atau tautan pengaturan kata sandi. CAPTCHA gambar aktif secara default.
- Konfigurasikan `AUTH_TRUST_CLOUDFLARE=true` hanya saat origin menerima trafik dari proxy Cloudflare tepercaya. Untuk proxy lain yang menambahkan IP asli di akhir `X-Forwarded-For`, gunakan `AUTH_TRUST_FORWARDED_FOR=true`. Tanpa proxy tepercaya, IP dianggap tidak diketahui dan berbagi batas pendaftaran.
- Di **Pengaturan → Kanal OTP**, Super Admin dapat mengatur SMTP (port 465 TLS atau 587 STARTTLS), gateway WAHA/Evolution/webhook, dan token bot Telegram. Simpan pengaturan sebelum melakukan uji koneksi. SMTP dapat memakai `SMTP_URL` dan `SMTP_FROM` dari env. Gateway lama tetap tersedia lewat `AUTH_PHONE_OTP_WEBHOOK` dan `AUTH_PHONE_OTP_TOKEN`.
- Chat ID pribadi Telegram dapat diisi saat registrasi atau ditautkan oleh Super Admin di menu Pengguna. Penerima menekan **Start** di bot. Verifikasi email diperlukan sebelum login WhatsApp atau Telegram.
- Kredensial kanal terenkripsi memakai `SETTINGS_ENCRYPTION_KEY` opsional (minimal 32 byte) atau kunci turunan dari `AUTH_SECRET`. Pertahankan sumber kunci saat redeploy. Jika sumber kunci diganti, simpan kembali kata sandi, API key, dan token.
- Bila gateway melaporkan gagal kirim, challenge tersebut langsung dibatalkan. Form masuk menampilkan gangguan kanal dalam 15 menit terakhir tanpa menampilkan identitas penerima.
- Mulai dengan `npm run db:migrate` untuk basis data development. Container app menjalankan migrasi saat startup. Mode Sandbox OTP hanya tersedia di luar produksi. Kode sandbox hanya muncul di log server. Tombol **Kirim Email Uji** bisa memunculkan tautan Ethereal untuk Super Admin saat SMTP belum diatur.
- Notifikasi admin memakai kanal di Pengaturan. Persetujuan dikirim lewat SMTP dan melalui WhatsApp jika `AUTH_WHATSAPP_APPROVAL_TEMPLATE` dan kredensial WhatsApp tersedia. Template menerima satu parameter berupa URL login.
- Di **Profil saya**, pindai QR dan verifikasi kode pada bagian **Keamanan 2FA Authenticator**. Simpan delapan kode pemulihan dari panel. Super Admin tetap memakai kata sandi dan faktor kedua. Login dengan Authenticator saja tersedia bagi akun yang tidak mewajibkan dua faktor.

## Lab Latihan QA

Buka `/latihan` untuk modul UI Automation, API Testing, dan ide skenario performa. Akun demo `student@learnwithriko.my.id` dengan kata sandi `Latihan123!` membuat workspace baru pada setiap login. Akun terdaftar mempertahankan satu workspace. Produk seed ber-ID 1–24, dengan stok terpisah per workspace. Data demo kedaluwarsa setelah 24 jam dan dibersihkan pada permintaan berikutnya.

Jalankan `npm run db:migrate` untuk PostgreSQL dev lokal. Migrasi `0020_practice_lab.sql` membuat tabel lab dan `0021_practice_seed.sql` mengisi katalog serta akun demo. Hub dapat diindeks. Halaman internal lab memakai `noindex` dan respons API memakai `Cache-Control: no-store`.

`PRACTICE_LOGIN_LIMIT` dan `PRACTICE_REGISTER_LIMIT` opsional dan default ke 600 serta 300 permintaan per IP per 15 menit. Lab memakai konfigurasi kepercayaan IP proxy yang sudah ada. Jika keduanya nonaktif atau header IP tidak valid, permintaan berbagi bucket default. Super Admin dapat mengatur saklar lab dan performa serta mereset seluruh aktivitas workspace melalui **Pengaturan → Lab Latihan**. Reset global mempertahankan akun peserta.

Untuk verifikasi manual, daftar dengan data fiktif dan uji penolakan domain disposable. Jalankan checkout dengan promo lalu coba hasil menunggu, berhasil, dan gagal. Cek riwayat, pemulihan stok, serta isolasi percobaan login demo berikutnya. Aktifkan Inspector dan salin locator dari halaman katalog atau checkout.

### Lab Shop dan API

- Di detail produk, pilihan varian hanya untuk simulasi UI. Keranjang menjumlahkan unit produk yang sama hingga stok tersedia atau 99. Beli Sekarang mengganti jumlah baris tersebut dan hanya memilih baris itu untuk checkout.
- Di `/latihan/api`, gunakan POST produk lalu salin ID ke PUT. Kirim `name`, `price`, `stock`, `category`, `description` dan `availableDate`. PATCH menerima sebagian kolom. Produk seed tetap terkunci. HEAD katalog dan detail memberikan `X-Total-Count` atau `X-Resource-Id` saat sukses, tanpa body. Kontrak lengkap ada di `/api/practice/openapi.json`.

### Unduh dan Interview

Migrasi aditif `drizzle/0025_resources.sql` membuat dua tabel kosong. Di database pengembangan jalankan `npm run db:migrate`. Container app menjalankan migrasi Drizzle saat startup.

- Super Admin dan pengguna berizin `taxonomy:manage` dapat mengelola `/admin/downloads` serta `/admin/interviews`. Isikan slug huruf kecil dengan tanda hubung. Tag, platform dan teknologi dipisahkan koma. Karya yang diterbitkan memerlukan tautan GitHub atau unduhan. Gunakan URL HTTP(S) tepercaya untuk tautan dan sampul.
- Pilih Pratinjau untuk memeriksa Markdown. Gunakan blok kode berpagar tiga backtick. Catatan AI, tips dan referensi ikut tampil setelah soal diterbitkan. Jangan masukkan catatan privat. Urutan tampil mendahulukan unggulan, lalu angka urutan terkecil.
- API admin menerima GET dan POST pada koleksi, GET, PATCH dan DELETE pada `/[id]`. Semua perubahan memerlukan sesi dan Origin yang sesuai. Halaman `/unduh`, `/interview` serta GET `/api/downloads`, `/api/interviews` hanya membaca konten published. Progres interview disimpan di localStorage per browser. Tidak ada seed otomatis.
