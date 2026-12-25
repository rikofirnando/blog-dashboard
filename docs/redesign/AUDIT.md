# Audit Fase 0 · Learn with Riko

22 Desember 2026 · cabang `redesign/ui`, basis `be1f9d3`. Audit mencakup perubahan lokal, termasuk Unduhan, Interview dan slot iklan yang belum masuk commit. Acuan [fondasi](01-FONDASI-DESAIN.md), [dashboard](02-HALAMAN-DASHBOARD.md) dan [publik](03-BLOG-PUBLIK.md). Pemeriksaan statis, tanpa otomasi UI.

**Keputusan utama.** Shell admin sudah tersedia sebagian. Fondasi bisa dilanjutkan tanpa migrasi. Tren views harian tersedia. Tunda rentang statistik bebas, duplikasi artikel dan navigasi antarartikel dalam seri sampai perubahan backend disetujui. Alt text, pemakaian media dan autosave sudah ada.

## 1. Stack aktual

Versi resolusi dari `package-lock.json` untuk paket langsung di `package.json`. Versi container mengikuti Dockerfile dan Compose.

| Bagian | Implementasi |
|---|---|
| Aplikasi | Node 22, Next.js 16.4.6 App Router standalone, React/DOM 19.3.1, TypeScript 5.9.3 strict. Build webpack. |
| UI | Tailwind 3.4.19, PostCSS 8.5.34, `tailwind.ocean-blue.ts`, `src/app/globals.css`, Geist/Mono lama serta Plus Jakarta Sans, JetBrains Mono dan Source Serif 4 lokal. Lucide React 1.94.0, cmdk 1.1.1. Radix Dialog 1.3.1, Slot 1.5.0, CVA 0.7.1, Floating UI DOM 1.8.0. Chart SVG/CSS internal. |
| Artikel | TipTap 3.35.1, Shiki 4.6.0, sanitize-html 2.18.2. Sharp 0.35.6, tus server 2.4.7 dan client 4.3.1. |
| Server | Route Handlers dan Server Actions → Zod 4.6.7 di `src/lib` → `src/server/services`. PostgreSQL 16, pg 8.23.1, Drizzle ORM 0.45.4, Kit 0.31.11, worker pg-boss 12.40.1. |
| Akses | Better Auth 1.7.30, Argon2 2.2.2, sesi DB, OTP/TOTP, CAPTCHA, approval Pending. `src/server/auth/{better-auth,session}.ts`, `services/{authentication,post-authorization}.ts` mengatur akses dan kepemilikan. |

`src/db/schema.ts` menjadi acuan untuk akun/sesi/izin, artikel/revisi/taksonomi, media dan relasinya, komentar, visits/reaksi, inbox, notifikasi per akun, scheduler, iklan, audit, settings dan tabel lab. Pastikan lingkungan target memuat `drizzle/0025_resources.sql` dan `0026_article_ad_placements.sql` sebelum mengandalkan fitur terkait. Status database produksi tidak diperiksa.

## 2. Route dan file utama

Nomor mengikuti bagian 10 dokumen 01. Pembagian halaman 3–7 merupakan usulan karena dokumen 02 tidak memberi nomor per halaman. Path relatif ke `src/app`. Setiap URL admin mengarah ke `admin/<segmen>/page.tsx`, kecuali akar di `admin/page.tsx`. Kolom terakhir menunjuk file pendamping relatif ke `admin/`.

| Fase | URL | File utama lainnya |
|---|---|---|
| 1 | Semua halaman kerja `/admin` | `layout.tsx`, `workspace.tsx`, `header.tsx`, `navigation.tsx`, `command-palette.tsx`, `foundation.css`. Tema juga melalui `src/app/layout.tsx` dan shell publik. |
| 2 | `/admin`, `/admin/stats`, `/admin/notifications` | `publication-countdown.tsx`, `stats/panel.tsx`, `notifications/{list,item,state}.tsx` |
| 3 | `/admin/posts` | `posts/{posts-table,post-filters,schedule-dialog}.tsx`, `posts/actions.ts` |
| 3 | `/admin/media`, `/admin/taxonomy`, `/admin/downloads`, `/admin/interviews` | `media/{library,media-tile,media-picker}.tsx`, `taxonomy/panel.tsx`, `resource-panel.tsx` |
| 4 | `/admin/posts/new`, `/admin/posts/[id]` | `posts/editor/{editor-screen,rich-editor,sidebar,toolbar}.tsx` |
| 4 | `/preview/studio`, `/preview/article/[id]`, `/preview/[token]` | `src/app/preview/**/page.tsx`, `posts/editor/preview-studio.tsx` |
| 5 | `/admin/comments`, `/admin/feedback` | `comments/{panel,settings}.tsx`, `submission-inbox.tsx` |
| 6 | `/admin/ads`, `/admin/scheduler` | `ads/panel.tsx`, `scheduler/panel.tsx` |
| 6 | `/admin/import`, `/admin/export` | `import/{panel,markdown-panel,file-queue}.tsx`, `export/panel.tsx` |
| 7 | `/admin/settings`, `/admin/profile`, `/admin/users`, `/admin/audit` | `settings/{otp-panel,practice-panel}.tsx`, `settings/actions.ts`, `profile/profile-form.tsx`, `users/{users-panel,registration-panel}.tsx`, `audit/page.tsx` |
| 7 | `/login`, `/register`, `/admin/login` → `/login`, `/admin/invite`, `/admin/reset-password` | `(account)/{login,register}/page.tsx`, `admin/login/login-form.tsx`, `admin/link-form.tsx` (dari `src/app`) |

**Blog publik (fase 8, dokumen 03).** Relatif ke `src/app/(public)/`, nama folder sama dengan URL. Grup route tidak muncul di URL.

- `/` dan `/lang/en` memakai `route.ts`, `home.tsx` dan `listing.tsx`. `/articles`, `/category`, `/category/[slug]`, `/tag/[slug]`, `/series/[slug]`, `/search`, `/author/[id]` memakai `route.ts(x)`, `listing.tsx` atau daftar khusus penulis dan `article-cards.tsx`.
- `/p/[permalink]` memakai `p/[permalink]/route.tsx`, `src/components/article/presentation.tsx` dan `public/public-article.js`. `/about`, `/feedback`, `/mau-iklan` memakai `route.tsx`, dua formulir berbagi `submission-form.tsx`.
- `/unduh`, `/interview`, `/privacy` memakai `page.tsx`, dua pertama berbagi `resource-{page,list}.tsx`. Periksa juga `(public)/error.tsx`, `src/app/not-found.tsx` dan respons 404 di `src/server/render/public-document.tsx`.
- Pertahankan `/rss.xml`, `/atom.xml`, `/category/[slug]/rss.xml`, `/og/[file]`, `/uploads/[...path]` (`route.ts`, khusus OG `route.tsx`), `src/app/{sitemap,robots}.ts`.

**API terkait** di `src/app/api/**/route.ts`. Di bawah `/api/admin/` ada posts (termasuk schedule, revisions dan transisi per ID), media, uploads, categories, tags, series, taxonomy/preset, notifications, stats/export, comments, submissions, scheduler/social, scheduler, ads, import, export, downloads, interviews, resource-preview, settings/otp dan users/registration serta users. Dashboard dan audit membaca service langsung. Pertahankan `/api/auth/*`, `/api/public/{posts,comments,engagement,submissions,ads}`, `/api/{downloads,interviews}`, `/api/newsletter/*`, health dan revalidasi internal.

**Di luar redesign** — `/latihan/**` ditangani `latihan/[[...path]]/page.tsx` dan `/api/practice/**` oleh `api/practice/[[...path]]/route.ts` serta `openapi.json/route.ts`.

## 3. Komponen yang dapat dipakai ulang

- `src/components/ui/` menyediakan Button (empat varian), Card, Table, Pagination, Modal, ConfirmDialog, Icon, SocialIcon dan ThemeGlyphs.
- `admin/data-controls.tsx` menyediakan DataPopup, SortMenu, seleksi, aksi baris dan pilihan tampilan. Gunakan juga `status-badge.tsx`, `avatar.tsx`, `confirm-delete.tsx` dan `undo-delete.tsx`. Penundaan hapus di UI tidak menjamin data dapat dipulihkan.
- Gunakan `CommandPalette` untuk pencarian berizin, `SubmissionInbox` untuk feedback dan iklan, serta `resource-panel.tsx` untuk unduhan dan interview. Pertahankan perhitungan jadwal di `src/lib/scheduler-input.ts` (`nextRuleSlot`).
- Pertahankan `posts/editor/{use-draft,offline}.ts`, pemilih waktu publikasi, cover manager, `media/upload.ts`, pemilih media dan antrean impor. Bagikan kontrol tampilan, pertahankan validasi masing-masing alur.
- Publik memakai `shell.tsx`, `public-shell.tsx`, `public-ui.tsx`, `theme-toggle.tsx` dan skrip `public/public-*.js`. Satukan token dan markup statis. Komponen React interaktif memerlukan jalur tersendiri pada HTML statis.

## 4. Kesiapan fitur

**Ada** berarti fungsi atau data sudah tersedia. **Frontend** mencakup penyusunan ulang data dari interface yang ada. **Backend** berarti perlu perubahan query, validasi server atau operasi baru dan menunggu persetujuan. Tanda — berarti tidak ada kebutuhan tambahan yang teridentifikasi.

| Fondasi | Ada | Cukup frontend | Perlu backend |
|---|---|---|---|
| Tema dan bahasa | Ocean Blue, tema tersimpan, ID/EN, globe memilih bahasa, font lokal, token via `:root:has(.dashboard-workspace)` | Cakupan dashboard/blog dan portal, status berikon, warna grafik stabil per entitas, skala, radius, jarak, blur terbatas, angka tabular dan format WIB | — |
| Navigasi | Menu berizin, sticky, scroll menu, drawer, logout, profil, lima notifikasi, 248/72 px tersimpan, breadcrumb, topbar, Ctrl/Cmd+K dengan pencarian artikel dan aksi berizin | Cek latar panjang, kedip awal, badge, fokus editor dan tinggi item 40 px | — |
| Kontrol | Button, dialog, filter URL, pencarian, pilih waktu, upload | Loading stabil, tooltip, konfirmasi jumlah dan HAPUS, label/error/counter, tampilkan input rahasia baru, debounce 300 ms, /, reset, combobox >7, chip, kalender ganda/preset dan waktu WIB mendatang, sheet mobile | — (slot mengikuti izin baca aturan) |
| Daftar dan status | Tabel, seleksi, paginasi, progres lokal | Sticky, kepadatan, kolom, kartu mobile, bulk bar, drawer, tabs, badge, toast aria-live (maks. 3), skeleton, kosong, retry, dropzone, sticky save bar | Sort/filter global dan 25/50/100 untuk query berukuran tetap |
| Grafik dan akses | SVG/CSS, beberapa dialog Radix | Legend, label, jarak seri, tooltip, tabel alternatif, donut ≤5 dan Lainnya, motion terbatas, reduced motion, fokus 2 px, target 44 px, kontras 4,5:1, gambar berasio, lazy load grafik/editor | Agregasi yang belum tersedia di bawah |

| Halaman | Ada | Cukup frontend | Perlu backend |
|---|---|---|---|
| Dashboard | KPI, lima populer, draf/jadwal terbatas, feedback, iklan, approval, backup dan disk sesuai izin | Sapaan, aksi, peringatan nonnol, tautan KPI, bar, heatmap terbit 6/3 bulan dari aktivitas, donut kategori dari statistik, audit terbaru berizin, terpakai dari total − bebas | Hitungan gagal, slot lengkap dan filter tanggal saat klik Jalur Terbit. Histori perubahan status untuk sparkline draf belum tersedia |
| Statistik | Tahun/bulan, status, CSV, KPI, aktivitas, kategori, metrik, grafik, detail cari/urut/paginasi | Pisah tren bar/line/area dari donut dan heatmap, ringkasan bila satu periode, label produktivitas, tautan baris, top 10 via urutan views, perbandingan periode yang didukung | Rentang bebas termasuk CSV/detail, bucket mingguan pembaca unik, distribusi status untuk rentang baru |
| Notifikasi | Cari, baca per item/tandai semua, unread, jenis, tautan sumber, sembunyikan yang dibaca per akun | Grup umur, klik sekaligus baca, ikon mobile, menu konfirmasi | Hitungan tab gabungan dan status komentar terkini. `dashboard-notifications.ts` mengambil cuplikan tanpa status moderasi |
| Artikel | Status, sampah, cari, kategori/tag/seri/bahasa/penulis, sort, sampul, views/pembaca, jadwal massal, hapus/pulihkan, arsip. Hapus Semua mengikuti hasil dan masuk Sampah, permanen dari Sampah (`posts-table.tsx:79,96,188`) | Tab jumlah dari total per filter, chip, tabel/grid, kolom, menu, bulk bar | Rentang tanggal, duplikasi aman, perubahan kategori/status massal |
| Editor | Compose/Markdown/HTML, hitungan teks, ikon dokumen membuka daftar artikel (`editor-screen.tsx:187`), revisi, autosave, beforeunload, preview, jadwal, permalink, bahasa, tag maks 10, seri, sampul, SEO, komentar dan Featured | Sticky, mode fokus, accordion/sheet, toolbar lengkap dan shortcut, preview SEO, saran 120–160 karakter, peringatan permalink terbit, checklist dari syarat yang ada, peringatan navigasi internal | Untuk memprediksi semua kegagalan server perlu validasi tanpa simpan. Tetap gunakan validasi publikasi saat ini |
| Media | Tipe termasuk sampul, cari/urut, progres, metadata, alt text dan daftar artikel pemakai via `media.ts:65–75`, uploader, sampah. Cover/Fit mengatur tampilan gambar (`library.tsx:360`) | Koleksi tunggal, grid 4:3 contain/table, drawer, salin URL/embed, unduh, pemutar, dropzone dan retry per file, peringatan pemakaian | Filter tanggal dan deteksi duplikat yang andal |
| Taksonomi | Tiga jenis, pencarian nama/slug, pagination lokal, jumlah, CRUD, slug otomatis/editable | Nomor halaman, deskripsi dua baris, filter nol, tautan dan drawer | Gabung kategori, pagination server untuk data besar. Kategori artikel terbit/terjadwal ditolak saat dihapus (`taxonomy.ts:155–159`) |
| Unduhan | CRUD, kategori, status, preview, versi, platform, teknologi, tautan, sampul, ikon, lisensi | Combobox, kartu/tabel, CTA kosong dan tautan publik | Ukuran dan hitungan unduh bila diminta, belum ada di model |
| Interview | Filter level, featured, preview, duplikasi, terbit, hapus, simpan sortOrder per item | Baris ringkas, detail jawaban, seret dan naik/turun tanpa filter, pakai angka jika posisi ambigu | Hanya bila perlu menyimpan banyak posisi secara atomik |
| Komentar | Total status, moderasi termasuk spam, balas dan pengaturan | Tab, KPI, drawer, cari/lipat daftar filter, sticky save, konfirmasi reset ke default bersama | Pencarian global dan utas lengkap lintas halaman/status. Daftar moderasi dibatasi 100 |
| Feedback | Inbox per 20, balas email dan status lokal (`submission-inbox.tsx:29`) | Dua kolom/drawer, pilih baru pertama tanpa mengubah status | Cari, filter kategori/status lintas halaman, catatan internal |
| Scheduler | Aturan, templateNumber, antrean, ikon kalender untuk menjadwalkan artikel (`scheduler/panel.tsx:321`), kegagalan umum, webhook | Empat tab, kartu, pratinjau 5 slot dengan nextRuleSlot, template tanpa rename, kalender dari data tersedia, tautan dan jadwal ulang artikel | Alasan per syarat, pemindahan tugas lewat drag, kalender lengkap di luar batas antrean 50 |
| Iklan | Banner, pengajuan, posisi, periode, metrik dan reset | Tab, KPI/CTR, catatan <100, rasio/sisa hari, dropzone, diagram posisi, konfirmasi reset, saran jumlah klik | — |
| Import | FileQueue, daftar unggah, validasi, hasil dan riwayat. Hapus menyembunyikan riwayat saja (`notion-import.ts:55`) | Stepper, dropzone, ZIP 95 MB, halaman 1 MB, Markdown 40 MB/batch | Daftar isi ZIP sebelum proses impor |
| Export | Cari/status/kategori, Markdown/HTML/PDF, ekspor pilihan atau semua hasil | Kartu format, combobox, bulk bar, indikator sibuk dan toast | Persentase proses server bila diperlukan |
| Pengaturan | Identitas, sosial, tes SMTP/WhatsApp/Telegram OTP, sandbox, notifikasi, lab, layanan | Subnav, simpan per bagian, accordion, hasil uji, pisahkan Telegram, zona bahaya dan peringatan sandbox | — |
| Pengguna | Permintaan, akun, aturan, role/2FA, approval, suspend dan proteksi akun sendiri (`user-admin.ts:171,197–217`) | KPI filter, tab, avatar, badge, telepon disamarkan, drawer dan konfirmasi | Pembatasan nomor sebelum dikirim ke browser bila diperlukan |
| Audit | Super Admin, metadata, kode gagal login, halaman 30 item | Terjemahan, salin ID, grup hari, navigasi dua arah, drawer baca saja | Filter tanggal/aktor/aksi/cari dan redaksi metadata sebelum dikirim |
| Akun, 404, error | Login, registrasi, OTP/TOTP dan CAPTCHA, fallback publik | Token, komponen, retry dan fallback admin tanpa mengubah alur | — |
| Beranda | Ctrl+K, tema, featured, terbaru, kategori, popularitas, iklan | Header sticky, pembuka 1+2 tanpa duplikasi, baris editorial, fallback tipografi, rel kategori/populer | Daftar seri untuk rel. Query sitemap hanya memberi slug dan jumlah, detail seri ada per artikel |
| Arsip | Kategori/tag, sort, total, pagination, hasil kosong, seriesOrder | Filter lintas halaman via browsePosts, nomor seri dan tampilan kosong | — |
| Detail | TOC/progres, Shiki dan salin, callout, tabel, zoom, anchor, reaksi, bagikan, terkait, komentar berutas dan iklan | Sampul, metadata, tautan bergaris bawah, 70ch, 18px/1,75, drawer, kontras kode, status kirim/moderasi, ruang iklan stabil | Sebelumnya/berikutnya menurut seri. `public-blog.ts:160–177` memakai kronologi dan bahasa |
| Publik lainnya | Unduh, interview, feedback, mau iklan, tentang, privasi, newsletter dan SEO | Selaraskan tampilan, pertahankan kontrak dan URL | — |

## 5. Waktu views

**Tidak ada timestamp per kejadian.** `src/db/schema.ts:663–673` menetapkan kunci `(post_id, day, reader)` pada `article_visits`. `src/server/services/article-engagement.ts:20–24` menambah views pada hari Jakarta untuk hash pengunjung dan sesi yang sama. Jam kunjungan tidak bisa direkonstruksi. Pencatatan per kejadian ke depan perlu persetujuan backend dan kebijakan retensi. Satu orang dengan sesi berbeda bisa dihitung lagi.

`publication-stats.ts:54–81` sudah mengambil data harian. Jumlahkan views per hari (≤31 hari), minggu (32–182 hari), lalu bulan. Hitung pembaca dengan DISTINCT dalam tiap periode agar pembaca lintas hari tidak terhitung ganda. Pisahkan tanggal kunjungan dari tanggal terbit. Tanpa histori, tampilkan keadaan kosong.

## 6. Dependensi dan lisensi

**Tidak ada tambahan wajib.** npm sudah memuat `lucide-react` (ISC, sebagian ikon Feather MIT), `cmdk` dan Radix Dialog (MIT). Ketiga keluarga font baru beserta SIL OFL 1.1 tersedia di `public/fonts/`. Admin memakai `next/font/local`. Gunakan kembali SVG/CSS, kontrol tabel dan dialog sebelum menambah paket.

Dua opsi jika kontrol yang ada tidak cukup, keduanya MIT. [react-day-picker](https://github.com/gpbl/react-day-picker) untuk rentang dua kalender dan [dnd-kit](https://github.com/clauderic/dnd-kit) untuk urutan Interview dengan keyboard. Periksa peer dependencies versi pilihan terhadap React/DOM 19.3.1 sebelum persetujuan instalasi. Kalender tidak memperluas kontrak filter server.

## 7. Risiko dan cek manual

1. **Lab.** Salinan kerja sudah memuat perubahan lab. Bandingkan dengan kondisi awal sesi. Batasi CSS, font dan shortcut ke shell terkait termasuk portal. Periksa hub, workbench, form mahasiswa, QA manual dan performance. Pertahankan DOM, id, name, class selector, data-testid, teks dan perilaku. Jangan jalankan reset global.
2. **Artikel lama.** `rich-editor.tsx:83,144` menerima JSON langsung dan meneruskan getJSON saat update. Hasil setelah konversi mode, pemulihan offline atau simpan ulang perlu dibandingkan. Pertahankan JSON, atribut font, HTML tersimpan, heading ID, sketsa, wikilink, video dan selector skrip. Di salinan dev, bandingkan JSON, preview dan publik sebelum dan sesudah simpan tanpa edit. Gunakan `src/editor/extensions.ts` serta `src/server/render/{article,sanitize,article-presentation}.ts` untuk keduanya. Jangan melonggarkan sanitasi.
3. **Shell.** `admin/foundation.css:310–317` sudah memakai sticky dan 100dvh, tetapi tinggi minimum item desktop 2,25rem (36px pada basis 16px). `admin/stats/panel.tsx:111` memuat literal `{unit}` pada aria-label. Periksa satuan dengan pembaca layar. Verifikasi batas grid dan tinggi induk di halaman panjang sebelum menetapkan penyebab latar terputus. Cek 360/768/1024/1440 px, kedua tema, keyboard, Esc, fokus dan reduced motion sesuai [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md).
4. **Publik dan izin.** `public-document.tsx:25,51–53` menghasilkan HTML statis dengan preload Plus Jakarta Sans dan CSS build terpisah. Cek font, gambar, iklan, canonical, feed dan pencarian pada kedua jalur render. Uji akun terbatas dan Super Admin. Jangan bocorkan draf, metadata sensitif atau rahasia tersimpan melalui palet, drawer atau form.

**Verifikasi di salinan sementara tanpa .env** — Lint, typecheck dan build lulus. Vitest dengan Docker lokal meluluskan 221 tes. Tiga tes di `tests/integration/foundation.test.ts` dilewati karena `TEST_DATABASE_URL` tidak disetel. Tidak ada verifikasi visual, migrasi ke database aplikasi atau deploy.


### Verifikasi manual Fase 6

- **Scheduler:** buat aturan dan cek pratinjau WIB, gunakan template tanpa mengubah aslinya, jadwalkan artikel, lalu cocokkan antrean dengan kalender. Cek tautan notifikasi menuju pekerjaan yang ditandai.
- **Iklan:** tambah banner di tiap posisi, pratinjau desktop/ponsel, cek tayang di artikel, ubah pengaturan slot, dan uji reset serta pemulihan dari Tong Sampah. Buka pengajuan dan cek aksi yang sama di drawer.
- **Import:** cek label format dan ukuran sebelum mengimpor file valid dan tidak valid. Buka laporan dan pastikan draf tetap ada setelah riwayat dihapus.
- **Export:** pilih kategori dari combobox, coba ketiga format dan kedua cakupan ekspor. Ulangi pemeriksaan tampilan pada 360, 768, 1024, dan 1440 px dalam kedua tema.

**Ditunda [BACKEND]:** detail penyebab kegagalan Scheduler per syarat, seret-untuk-jadwal-ulang, histori kalender di luar antrean yang dimuat, pratinjau isi arsip sebelum impor, dan persentase progres Export dari server.
