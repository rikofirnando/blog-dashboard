# PRD — Self-Hosted Blog Engine & Granular CMS

| Atribut | Nilai |
|---|---|
| Versi dokumen | 2.0 (revisi dari v1.0) |
| Tanggal | 2 Desember 2026 |
| Target domain | `blog.learnwithriko.my.id` |
| Integrasi | Portofolio utama `learnwithriko.my.id` (statis, sudah live di GitHub Pages) |
| Deployment | On-premises, Docker Compose + Cloudflare Tunnel |
| Pemilik produk | Riko (Super Admin) |
| Eksekutor | Codex AI, per fase (lihat §12) |

---

## 0. Ringkasan Perubahan dari v1.0

Bagian ini menjelaskan apa saja yang direvisi dan alasannya, supaya keputusan desain bisa ditelusuri.

| # | Area | Masalah di v1.0 | Perubahan di v2.0 |
|---|---|---|---|
| 1 | Taksonomi | Category, Labels, dan Tags disimpan sebagai `TEXT[]`, padahal tech stack menyebut "relasi". Labels dan Tags juga tumpang tindih (di Blogger, "Label" itu sama dengan tag). | Dinormalisasi: tabel `categories`, `tags`, `post_tags`. Labels dilebur ke Tags. Ditambah **Series** untuk tutorial berseri. |
| 2 | Komentar | Ada `comment_mode`, tetapi tidak ada sistem komentar sama sekali. | Ditambah tabel `comments`, moderasi, anti-spam Cloudflare Turnstile, dan permission `comment:moderate`. |
| 3 | Terjemahan | Ada "tautan terjemahan" tetapi tidak ada skemanya. | Ditambah `translation_group_id` + `hreflang`. |
| 4 | Autentikasi | JWT stateless tidak bisa di-revoke saat user dinonaktifkan atau permission dicabut. Credentials provider di Auth.js juga hanya mendukung strategi JWT. | Pakai **session di database** (Better Auth atau tabel session sendiri), cookie HttpOnly, Argon2id, rate limit login, dan TOTP 2FA wajib untuk Super Admin. |
| 5 | Keamanan admin | `/admin` terekspos ke internet. | Dilapisi **Cloudflare Access** (Zero Trust) sebagai pengaman kedua, di depan login aplikasi. |
| 6 | Upload media | Paket gratis Cloudflare membatasi body request maksimal **100 MB**, jadi upload video besar lewat Tunnel akan gagal. | Batas upload video 95 MB (bisa dikonfigurasi) + upload resumable/chunked (tus). Video panjang diarahkan ke embed YouTube. |
| 7 | HEIC | Binary bawaan Sharp tidak bisa men-decode HEIC dari iPhone (yang berbasis HEVC). | Konversi HEIC lewat `heic-convert` (libheif WASM) dulu, baru diproses Sharp. |
| 8 | Privasi gambar | Tidak ada. | Metadata EXIF/GPS dihapus otomatis + varian responsif (`srcset`). |
| 9 | Editor | Belum ada tabel, inline code, alt text, caption, divider, callout, atau toggle, padahal semuanya penting untuk blog teknis dan untuk impor Notion. "Normal Text" dan "Paragraph" itu duplikat. H1 di isi artikel bentrok dengan H1 judul (buruk untuk SEO). | Blok-blok tadi ditambahkan. Heading di editor dipetakan ke `h2`–`h6`, sehingga judul menjadi satu-satunya `h1`. Font family/size dibatasi ke preset agar identitas visual tetap konsisten. |
| 10 | Kolaborasi | Dua user bisa saling menimpa saat auto-save. Tidak ada riwayat versi. | Optimistic locking (`version`), tabel `post_revisions`, dan fitur restore. |
| 11 | Jadwal terbit | "Published On" di masa depan tidak punya mekanisme. | Status `scheduled` + worker job (pg-boss) + purge cache otomatis. |
| 12 | Cache | Edge cache tanpa strategi invalidasi, sehingga artikel yang sudah diupdate masih menampilkan versi lama. | Revalidasi ISR on-demand + purge Cloudflare via API setiap publish/update/hapus. |
| 13 | Penghapusan | Hapus permanen, tanpa jejak. | Soft delete (Trash 30 hari) + `audit_logs`. |
| 14 | RBAC | `post:update` ambigu (artikel sendiri atau semua artikel?). Belum ada izin untuk taksonomi, komentar, dan pengaturan. | Scope `own` / `any`, permission baru, preset role, dan proteksi "Super Admin terakhir". |
| 15 | Impor Notion | Tidak ada proteksi zip slip/zip bomb. Tidak ada pemetaan blok Notion. | Batas ukuran/rasio ekstraksi, dukungan zip bersarang, tabel pemetaan blok, dan laporan impor. |
| 16 | SEO | Hanya OpenGraph. | Ditambah sitemap, RSS/Atom, robots, canonical, hreflang, JSON-LD `BlogPosting`, dan OG image otomatis. |
| 17 | Pencarian | Tidak dispesifikasikan. | PostgreSQL full-text search. Catatan: PostgreSQL tidak punya config bahasa Indonesia, jadi pakai `simple` + `unaccent` untuk ID dan `english` untuk EN. |
| 18 | Integrasi portofolio | Jika server rumah mati, section blog di portofolio ikut rusak. | Fallback: data JSON hasil build via GitHub Action + fetch client dengan timeout. |
| 19 | Operasional | Backup hanya lokal. Belum ada monitoring. | Backup 3-2-1 terenkripsi ke offsite, uji restore bulanan, healthcheck, dan Uptime Kuma. |
| 20 | Kualitas | Belum ada NFR, kriteria penerimaan, atau strategi tes. | Ditambah §8 NFR, kriteria penerimaan per fitur, §11 strategi testing, dan Definition of Done per fase. |
| 21 | Arsitektur backend | "Next.js API Routes / Express" belum diputuskan. | Diputuskan: **Next.js Route Handlers** + container **worker** terpisah untuk job berat. Tidak memakai Express. |
| 22 | Email Preview | Ada fitur pratinjau email tetapi tidak ada fitur newsletter. | Preview tetap ada. Pengiriman newsletter ditandai *out of scope* v1, tetapi RSS sudah siap untuk integrasi (misalnya Listmonk). |

---

## 1. Ringkasan Produk & Tujuan

Membangun platform blog dan CMS mandiri berbasis on-premises (Docker) yang terintegrasi dengan portofolio utama `learnwithriko.my.id`. Pengalaman menulisnya menggabungkan Blogger (pengaturan postingan, jump break, label), WordPress (manajemen user, taksonomi, revisi), dan Notion (editor blok, impor). Fitur utamanya:

- editor rich-text lengkap,
- pratinjau multi-perangkat, sosial, dan email,
- impor otomatis dari Export Notion (`.zip`),
- kontrol akses granular (RBAC) yang dikelola Super Admin.

### 1.1 Tujuan
1. Riko bisa menulis dan menerbitkan artikel teknis (QA Automation, Networking, Homelab) tanpa bergantung pada platform pihak ketiga.
2. Kontributor tamu bisa diberi akses terbatas yang aman. Contoh: boleh menulis draf, tetapi tidak boleh publish atau menghapus.
3. Artikel tampil cepat dan SEO-friendly. Tiga artikel terbaru muncul otomatis di portofolio.
4. Seluruh data (konten + media) berada di server sendiri dan bisa dipulihkan dari backup.

### 1.2 Metrik Keberhasilan
| Metrik | Target |
|---|---|
| Lighthouse (halaman artikel publik, mobile) | Performance ≥ 90, SEO ≥ 95, Accessibility ≥ 95 |
| LCP halaman artikel (cache hit) | < 2,5 detik pada 4G |
| Waktu dari draf ke publish | < 1 menit (termasuk purge cache) |
| Impor Notion | ≥ 95% blok umum terkonversi tanpa intervensi manual |
| RPO / RTO | RPO ≤ 24 jam, RTO ≤ 2 jam |

### 1.3 Arsitektur Hybrid
- **Portofolio** (`learnwithriko.my.id`) tetap statis di GitHub Pages dan tidak diubah, kecuali penambahan section "Tulisan Terbaru" dan link navigasi ke blog.
- **Blog Engine** berjalan di server lokal via Docker Compose, diekspos melalui **Cloudflare Tunnel** (`cloudflared`) tanpa membuka port router.
- **Cloudflare Edge Cache** hanya untuk halaman publik dan aset media. `/admin/*` dan `/api/*` (kecuali `/api/public/*`) **tidak di-cache**.
- **Cloudflare Access** melindungi `/admin/*` dan `/api/admin/*` (email OTP / Google, gratis hingga 50 user).

```
Pembaca ──► Cloudflare Edge (cache, WAF, Turnstile) ──► Tunnel ──► app (Next.js)
Admin   ──► Cloudflare Access ──► Edge ──► Tunnel ──► app ──► PostgreSQL
                                                        └──► worker (pg-boss) ──► /uploads
Portofolio (GitHub Pages) ──► GET /api/public/posts (CORS) / JSON hasil build
```

### 1.4 Identitas Visual
- Selaras dengan portofolio utama: palet **ocean-blue**, tema Light/Dark (Terang sebagai bawaan dan pilihan disimpan di `localStorage` untuk blog, dashboard, dan preview).
- Design token (warna, font, radius) diekstrak dari portofolio ke **Tailwind preset bersama** agar keduanya tidak berbeda arah.
- Konten dwibahasa **Indonesia (ID) / English (EN)**. UI publik blog (label tombol, tanggal) juga mengikuti bahasa artikel.

### 1.5 Persona & Peran
| Persona | Kebutuhan |
|---|---|
| **Super Admin** (Riko) | Semua akses, manajemen user, pengaturan situs, backup. |
| **Editor** | Mengedit dan menerbitkan artikel siapa pun, moderasi komentar. |
| **Kontributor** | Menulis dan mengedit draf miliknya sendiri, upload media. Tidak bisa publish atau menghapus. |
| **Pembaca** | Membaca, mencari, berkomentar (tanpa akun, dengan anti-spam). |

### 1.6 Di Luar Lingkup v1 (Out of Scope)
- Pengiriman newsletter. Email Preview sudah ada, dan RSS siap untuk Listmonk/Buttondown di v2.
- Kolaborasi real-time multi-kursor (cukup optimistic locking).
- Akun dan bookmark pembaca.
- Penagihan iklan dan integrasi jaringan iklan.
- Transcoding video. Video disimpan dalam format unggahannya.

---

## 2. Tech Stack

| Lapisan | Teknologi | Alasan |
|---|---|---|
| Frontend & Admin UI | **Next.js (App Router) + TypeScript + Tailwind CSS**, `output: 'standalone'` | SSR/ISR untuk SEO artikel publik, sekaligus UI interaktif untuk dashboard. Mode standalone menghasilkan image Docker yang kecil. |
| Komponen UI Admin | shadcn/ui (Radix) | Aksesibel, tanpa lock-in, gaya bisa disesuaikan dengan token ocean-blue. |
| Rich-Text Editor | **TipTap (ProseMirror)** | Modular, stabil, toolbar kustom, `generateHTML` dan `generateJSON` tersedia di server. |
| Backend & API | **Next.js Route Handlers** (tanpa Express) | Satu codebase TypeScript. Middleware RBAC terpusat. |
| Validasi | **Zod** | Skema input dipakai bersama oleh client dan server. |
| ORM & Migrasi | **Drizzle ORM + drizzle-kit** | Dekat dengan SQL, type-safe, migrasi berbasis file yang bisa di-review. |
| Database | **PostgreSQL 16** | Relasional, JSONB untuk dokumen TipTap, full-text search bawaan. |
| Job Queue | **pg-boss** (berbasis PostgreSQL) | Untuk scheduled publish, impor Notion, pemrosesan gambar, dan purge cache, tanpa perlu Redis. |
| Penyimpanan Media | Local volume `/uploads` + **Sharp** + `heic-convert` | Konversi ke `.webp` (+ `.avif` opsional), varian responsif, strip EXIF. |
| Upload Besar | **tus** (`@tus/server`) | Upload resumable dan chunked agar tidak terkena batas 100 MB Cloudflare. |
| Autentikasi | **Better Auth** (email+password, plugin 2FA) dengan session di database | Session bisa di-revoke seketika. Cookie `HttpOnly; Secure; SameSite=Lax`. |
| Hash Password | Argon2id | Standar OWASP saat ini. |
| Sanitasi | HTML dirender ulang dari JSON TipTap di server, lalu disaring `sanitize-html` dengan allowlist | Konten tidak pernah dipercaya dari HTML kiriman client. `sanitize-html` berjalan native di Node (tidak butuh jsdom). |
| Header Keamanan | Next.js `headers()` + CSP dengan nonce | Helmet tidak dibutuhkan karena tidak memakai Express. |
| Syntax Highlight | **Shiki** (server-side) | Highlight saat render, tanpa JS tambahan di client. |
| Markdown → TipTap | `unified` / `remark` / `rehype` → TipTap `generateJSON` | Untuk impor Notion. |
| Anti-spam | Cloudflare **Turnstile** atau proof-of-work, honeypot, verifikasi waktu, kuota, dan filter spam | Kontrol berlapis untuk komentar publik. |
| Infrastruktur | Docker Compose + `cloudflared` | Layanan terisolasi, mudah di-backup, tanpa port forwarding. |
| Monitoring | Uptime Kuma (opsional, di host terpisah/eksternal) + `/api/health` | Notifikasi ketika server rumah mati. |
| Analitik (opsional) | Umami self-hosted | Ramah privasi, tanpa cookie banner. |
| Testing | Vitest, Playwright, Testcontainers (PostgreSQL) | Lihat §11. |

---

## 3. Spesifikasi Fitur Fungsional

> Format kriteria penerimaan (AC) sengaja dibuat bisa langsung diterjemahkan menjadi test case.

### 3.1 Editor Artikel (TipTap)

#### 3.1.1 Perilaku Umum
- **Undo/Redo:** `Ctrl/Cmd+Z`, `Ctrl+Y` / `Ctrl/Cmd+Shift+Z`. Tersedia juga sebagai tombol di toolbar.
- **Auto-save draf:** debounce 3 detik setelah berhenti mengetik, dan maksimal setiap 30 detik saat mengetik terus. Indikator status ditampilkan: `Menyimpan…` / `Tersimpan 10:42` / `Gagal menyimpan, mencoba lagi`.
- **Cadangan lokal:** jika jaringan putus, perubahan disimpan ke `IndexedDB` dan disinkronkan ulang saat online kembali.
- **Peringatan keluar:** muncul prompt `beforeunload` jika masih ada perubahan yang belum tersimpan.
- **Optimistic locking:** setiap simpan mengirim `version`. Jika di server sudah lebih baru, respons `409 Conflict` dan UI menampilkan pilihan *Muat versi terbaru* / *Timpa* (opsi timpa hanya untuk pemilik `post:update:any`).
- **Revisi:** snapshot dibuat ke `post_revisions` pada setiap versi artikel yang tersimpan, termasuk autosave, pindah ke Trash, dan pemulihan. Riwayat menampilkan perbandingan baris berdampingan dan dapat memulihkan judul serta isi.
- **Slash command (`/`)** dan **bubble menu** saat teks diseleksi, ala Notion. Toolbar memakai ikon langsung untuk format dan sisipkan blok, indikator aktif dari seleksi, serta tooltip pada setiap ikon.
- **Pintasan toolbar:** tooltip menampilkan kombinasi tombol. Buka bantuan dari toolbar atau dengan `Ctrl+/`. Simpan draf memakai `Ctrl+Alt+S`, Preview `Ctrl+Alt+P`, dan aksi publikasi `Ctrl+Alt+Enter`.
- **Menu konteks editor** terbuka lewat klik kanan atau `Shift+F10`. Menu menyediakan tautan eksternal, format inline, jenis paragraf, penyisipan blok, clipboard, dan seleksi. Komentar editor ditandai pada teks dan membuka kartu saat disorot atau diklik. Kartu menyediakan edit, hapus, balasan, reaksi, dan resolve. Komentar tersimpan di JSON draf. Catatan kaki tampil sebagai rujukan bernomor. Math inline dan blok memakai sumber LaTeX.
- **Preferences:** General mengatur bantuan pengetikan, detail tautan, dan saran balasan. Substitutions mengatur 80 preset serta aturan penggantian teks kustom. Preferensi tersimpan per akun di browser.
- **Markdown shortcut:** `#␣`, `-␣`, `1.␣`, `>␣`, ` ``` `, `**bold**`, `` `code` ``.
- **Paste cerdas:** paste dari Google Docs/Notion/VS Code dibersihkan ke node yang didukung. Paste gambar langsung memicu upload. Editor menyimpan teks dari Copy/Cut di memori selama editor terbuka dan memakai salinan itu jika akses clipboard sistem diblokir.
- **Mode editor:** Compose, Markdown, dan HTML berbagi draf TipTap yang sama. Markdown sumber memakai HTML untuk format yang perlu mempertahankan atribut editor. Toolbar tetap terlihat saat kanvas artikel digulir. Toolbar mode sumber menyediakan undo, redo, seleksi, clipboard, dan ekspor .md/.html. Kanvas sumber dimulai tepat di bawah toolbar mode sumber.
- **Statistik:** jumlah kata, karakter, baris, dan estimasi waktu baca ditampilkan live di footer editor.

#### 3.1.2 Tipografi & Format Teks
- **Style dokumen:** Normal, Heading 1–9, Title, Subtitle, Quote, Intense Quote, Strong, Caption, Footer, Footnote Reference, Footnote Text, Endnote Text, dan Intense Reference. Heading 1–5 menggunakan `h2`–`h6`. Heading 6–9 menggunakan `h6` dengan tingkat tersendiri pada atribut heading dan daftar isi. Judul artikel memakai `h1`.
- **Font family:** 20 font rekomendasi dengan pratinjau. Keluarga yang tersedia di Google Fonts dimuat di editor. TTF, OTF, WOFF, dan WOFF2 kustom dapat diunggah sekaligus dan dikelola di IndexedDB per browser. Draf menyimpan pilihan keluarga dan memakai font cadangan saat berkas font tidak tersedia.
- **Font size:** preset `Kecil / Normal / Besar / Ekstra besar` (dipetakan ke skala rem), bukan angka px bebas.
- **Inline:** Bold, Italic, Underline, Strikethrough, **Inline Code**, Superscript, Subscript, Text Color, Highlight (background color), Clear Formatting.
- **Warna teks dan sorotan:** masing-masing memiliki 20 preset, bidang saturasi/kecerahan, slider hue, dan input HEX/RGB tersinkron. Draf menyimpan token warna tema atau HEX yang sudah divalidasi. Character Border tersedia sebagai format inline.
- **Perataan dan arah:** Left, Center, Right, Justify, serta arah LTR/RTL. Indentasi memakai Ctrl+M/Ctrl+Shift+M atau Tab/Shift+Tab. Tab tetap menavigasi sel tabel. Tekan Escape lalu Tab untuk keluar dari kanvas dengan keyboard.
- **Line spacing:** 1.0, 1.15, 1.5, 2.0, dan 3.0 per blok, dengan rasio kustom serta spasi sebelum atau sesudah paragraf dan item daftar.

#### 3.1.3 Struktur Blok & Teknis
- Bullet List, Numbered List, **Task List** (checkbox), dengan dukungan nested list (Tab / Shift+Tab). Dropdown Bullet List dan Numbered List masing-masing menyediakan enam preset tiga tingkat. Bullet List tetap menyediakan simbol tunggal dan kustom. Numbered List mencakup penomoran outline dan angka berawalan nol. Ctrl+Shift+L menyalakan atau menghapus bullet list. Submenu Checklist menyediakan gaya dengan atau tanpa coretan saat dicentang. Preset daftar dipertahankan di Compose, HTML, Markdown, preview, dan artikel publik.
- Blockquote.
- **Callout** (info / tip / warning / danger, dengan emoji ikon). Penting untuk tutorial dan pemetaan callout Notion.
- **Toggle / Details** (blok yang bisa dibuka-tutup), untuk pemetaan toggle Notion.
- **Tabel:** tambah/hapus baris dan kolom, header row, merge sel. Arahkan pointer ke batas tabel untuk menyisipkan baris atau kolom dengan ikon +. Menu klik kanan sel menyediakan tindakan baris dan kolom. Di halaman publik tabel bisa di-scroll horizontal di layar sempit.
- **Code Block:** toolbar mengambang di sudut kanan atas dan muncul saat hover, fokus keyboard pada kontrol, atau menu terbuka. Toolbar menyediakan pilihan bahasa dengan pencarian dan nama kustom, salin kode, wrap, dan menu opsi di Compose View. Artikel publik menampilkan tombol Copy dan syntax highlighting dari bahasa tersimpan. Editor menyimpan bahasa, wrap, dan caption atau nama file. Nomor baris dan highlight baris (misalnya `{3,5-7}`) tetap tersedia.
- **Divider** (horizontal rule).
- **Jump Break** (`<!-- more -->`): maksimal satu per artikel. Konten sebelum jump break menjadi excerpt di indeks.
- **Special Character:** picker simbol (©, ™, →, ±, dll.) dan emoji.
- **Hyperlink:** dialog untuk URL, teks, dan opsi *buka di tab baru*. Link eksternal otomatis diberi `rel="noopener noreferrer"`, dengan opsi tambahan `nofollow`/`sponsored`. Link internal bisa dicari via autocomplete judul artikel.
- **Anchor heading:** setiap heading otomatis punya `id` (slug) untuk tautan dan TOC.

#### 3.1.4 Media & Embed
- **Gambar dari perangkat:** drag & drop, paste, atau pilih file. Format yang diterima: JPG, PNG, GIF, WebP, AVIF, HEIC. Ukuran maksimal 20 MB (bisa dikonfigurasi). Ikon info di modal menunjukkan format unggahan yang didukung termasuk HEIF dan SVG khusus Super Admin.
  - **Alt text wajib diisi sebelum publish.** Publish diblokir dengan pesan validasi jika ada gambar tanpa alt (kecuali ditandai *dekoratif*).
  - **Caption** opsional.
  - **Ukuran:** preset Kecil (33%) / Sedang (66%) / Penuh (100%) / Lebar (melebihi kolom teks), atau drag-resize dalam %. Rasio aspek dikunci.
  - **Perataan:** kiri/tengah/kanan.
  - Klik gambar di halaman publik membuka **lightbox**.
- **Coret-coretan:** Compose dapat menggambar pada kanvas yang bisa diperbesar. Hasil disisipkan sebagai PNG. Data goresan tersimpan di draf dan dapat dibuka kembali lewat Edit Coretan.
- **PDF:** sisipkan URL HTTPS langsung, unggah PDF, atau pilih dokumen dari Pustaka Media. Blok menyimpan ukuran Kecil/Sedang/Besar, perataan, dan zoom awal. Preview dan artikel publik memakai pembaca yang sama. Artikel publik memiliki kontrol zoom dan tampilan lebar yang ditutup dengan Escape atau tombol ×. Server eksternal perlu mengizinkan CORS agar PDF dapat dibaca di tempat. Tautan buka PDF tetap tersedia jika pratinjau gagal.
- **Galeri** opsional (grid 2–3 kolom). *Nice-to-have*, boleh ditunda.
- **Video lokal:** `.mp4`, `.webm`, `.ogg`, `.mov`, dan `.mkv`, maksimal **95 MB** per file (batas Cloudflare Free 100 MB). Diunggah via tus. Thumbnail poster bisa diunggah manual atau diambil otomatis dari frame pertama (ffmpeg di worker). Atribut `preload="metadata"`, `controls`, `playsinline`. Ikon info di modal merinci format unggahan. Pemutaran mengikuti dukungan codec browser. Untuk video lebih besar, UI menyarankan embed YouTube.
- **Embed video online:** YouTube (dirender sebagai `youtube-nocookie.com`) dan Vimeo. URL file HTTPS MP4, WebM, dan OGV dirender sebagai video. Embed mendukung rasio 16:9 / 4:3 / 9:16. Video dapat diratakan kiri, tengah, atau kanan, serta diubah ukurannya lewat preset 50%, 75%, 100% atau dengan menyeret handle. Editor menyediakan aksi ganti URL dan hapus. Lebar serta perataan dipertahankan dalam JSON, HTML, dan Markdown.
  - Artikel dan pratinjau menampilkan kartu YouTube 16:9 dengan thumbnail, judul, dan tombol putar. Iframe privasi dimuat dan memulai video pada klik pertama, mengikuti waktu mulai dari URL. Tautan ke YouTube tersedia saat JavaScript dimatikan.
  - Video unggahan dan URL file langsung memiliki pemilih kecepatan 0.25x–4x di bar pemutar. Toolbar pengaturan mengikuti lebar dan perataan blok. Kedua sudut bawah dapat diseret. Editor menyediakan penggantian media dan caption opsional.
- **Audio:** unggah MP3, WAV, Ogg, M4A, AAC, dan FLAC atau gunakan URL HTTPS. Pemutar di editor, pratinjau, dan halaman baca menyediakan play/pause, pencarian posisi dan durasi, enam kecepatan 0,5×–2×, volume, serta mute. Pratinjau email memakai tautan audio.
- **Embed lain (opsional):** GitHub Gist, CodePen, X/Twitter post. Semua iframe/embed melewati **allowlist domain**.

#### 3.1.5 Kriteria Penerimaan (Editor)
- AC-E1: Mengetik lalu menunggu 3 detik membuat `updated_at` dan `version` di DB bertambah.
- AC-E2: Dua sesi mengedit artikel yang sama. Sesi kedua yang menyimpan dengan `version` lama mendapat `409`.
- AC-E3: Publish ditolak jika ada gambar tanpa alt text atau ada lebih dari satu jump break.
- AC-E4: HTML output tidak pernah berisi `<h1>`, `<script>`, atribut `on*`, atau iframe di luar allowlist, meskipun JSON dimanipulasi langsung via API.

### 3.2 Panel Pengaturan Postingan (Post Settings Sidebar)
- **Status & aksi:** `Simpan Draf`, `Preview`, `Jadwalkan` / `Publish` / `Update`, `Kembalikan ke Draf` (unpublish), `Pindahkan ke Trash`. Tombol yang tidak diizinkan oleh permission user tidak ditampilkan, **dan** tetap diblokir di API.
- **Daftar artikel:** modal editor menyediakan pencarian, checkbox seleksi di header, nomor urut, dan ikon Lihat, Edit, serta Hapus. Pada daftar utama, pencarian judul atau permalink diterapkan setelah jeda 250 ms, dropdown langsung menerapkan filter, dan tombol **Terapkan filter** memuat ulang hasil secara manual. Daftar utama dan modal menyediakan seleksi semua hasil filter dan jeda Undo tiga detik sebelum artikel dipindah ke Trash.
- **Status yang didukung:** `draft` → `scheduled` → `published` → `archived`. `deleted_at` dipakai untuk Trash.
- **Taksonomi:**
  - **Category:** opsional di editor. Saat publikasi atau penjadwalan, artikel tanpa kategori memakai **Uncategorized**. Kategori kustom dibuat oleh pemegang `taxonomy:manage`.
  - **Tags:** multi-input berbasis chip dengan autocomplete. Tag baru boleh dibuat langsung (dinormalisasi ke huruf kecil + slug). Koma dan Enter mengubah teks menjadi chip, dan Backspace pada input kosong menghapus tag terakhir. Spasi di tepi nama dipangkas dan duplikat dilewati. Maksimal 10 tag per artikel.
  - **Series** (opsional): memasukkan artikel ke seri + nomor urut (misalnya "Belajar Selenium #3"). Halaman artikel menampilkan navigasi seri.
- **Publikasi & URL:**
  - **Automatic Permalink** mengikuti judul secara langsung, dan **Custom Permalink** memakai slug pilihan penulis. Pratinjau URL `/<slug>.html` dapat dibuka di tab baru, termasuk pratinjau privat untuk draf. Rute kanonis `/p/<slug>` tetap tersedia. Ikon salin menyalin URL tanpa membuka tab.
  - Jika permalink artikel yang **sudah terbit** diubah, permalink lama disimpan di `post_redirects` dan mengembalikan **301** ke URL baru.
  - **Published On:** kalender dan pilihan jam inline dalam zona waktu `Asia/Jakarta`. Input manual menerima `DD/MM/YYYY HH:mm` atau `YYYY-MM-DD HH:mm`, dengan aksi **Sekarang** dan **Reset**. Jika diisi waktu di masa depan, tombol berubah menjadi *Jadwalkan* dan status menjadi `scheduled`.
  - **Bahasa:** `ID` / `EN`.
  - **Terjemahan:** panel menampilkan tautan ke artikel pasangan yang sudah tersimpan. Metadata `hreflang` tetap memakai relasi terjemahan yang ada.
- **SEO & Sosial:**
  - Sampul dengan alt text, unggahan langsung, pemilihan dari galeri thumbnail, dan unggahan beberapa gambar ke galeri. Sampul terpilih punya pratinjau 16:9 dengan aksi ganti dan hapus.
  - Meta description (dengan counter, ideal 120–160 karakter). Jika kosong, fallback ke excerpt.
  - SEO title opsional (override judul di `<title>`).
  - Canonical URL opsional (untuk artikel yang juga diterbitkan di tempat lain, misalnya dev.to atau Medium).
  - OG image: memakai cover, atau di-generate otomatis (judul + kategori + branding ocean-blue) jika tidak ada cover.
  - Toggle `noindex`.
- **Komentar:** `Allow` / `Do not allow – show existing` / `Do not allow – hide existing`.
- **Lainnya:** penulis (dapat diganti oleh pemegang `post:update:any`), toggle *Featured / Pinned* (tampil di urutan teratas indeks).

### 3.3 Multi-Mode Live Preview
Preview dirender memakai **komponen dan CSS yang sama persis** dengan halaman publik (dimuat di `iframe` dengan viewport yang diatur), sehingga tampilan identik.

| Mode | Spesifikasi |
|---|---|
| Desktop | Lebar 1280 px (bisa di-zoom agar muat di layar admin). |
| Tablet | 768 × 1024, dengan opsi rotasi. |
| Mobile | 375 × 812, dengan opsi rotasi. |
| Email | Layout newsletter 600 px dengan CSS inline dan pilihan Light/Dark. Cuplikan sekitar 30% memakai batas kalimat atau paragraf jika tersedia, diikuti elipsis dan tombol Baca Selengkapnya di Web. Gambar memakai URL absolut, sedangkan video/embed di cuplikan memakai thumbnail dan tautan. |
| Social | Simulasi postingan dan Story 9:16 untuk Facebook, Instagram, Threads, X, WhatsApp, Telegram, Discord, TikTok, dan LinkedIn. Kartu menampilkan banner gradien untuk artikel tanpa sampul, estimasi baca, kategori jika tersedia, dan batas karakter. Pengguna dapat memilih beberapa platform. Snippet Google Search dan peringatan ukuran sampul tetap tersedia. |

- Toggle **Light/Dark** dan **bahasa UI** tersedia di semua mode.
- Editor membuka Preview di modal dengan satu tombol tutup (×) dan kotak luar tetap untuk lima mode dan empat level zoom. Skala diterapkan pada isi kotak. **Buka Preview** menampilkan mode aktif di tab baru, termasuk pratinjau draf dari sesi editor.
- **Share preview link:** URL preview bertanda tangan (signed token, kedaluwarsa 7 hari, `noindex`) untuk dibagikan ke reviewer yang belum punya akun.
- AC-P1: Konten preview identik dengan konten publik setelah publish (dibandingkan lewat snapshot test Playwright).

#### 3.3.1 Scheduler dan distribusi sosial

- Rule mendukung Weekday, Weekend, hari kustom, satu sampai tiga slot harian atau mingguan, serta slot publikasi satu kali pada tanggal dan waktu WIB. Setiap artikel yang dimasukkan menempati slot tersedia berikutnya.

- Menu **Scheduler** dikelola dengan izin `settings:manage`. Periode rule mencakup harian, mingguan, bulanan, tahunan, serta tanggal dan waktu spesifik. Rule berulang mendukung 1–60 slot. Slot bulanan dan tahunan melewati tanggal yang tidak ada. Empat rule awal berstatus nonaktif dengan slot WIB 09.00, 12.00, 15.00, dan 18.00. Pilih hari, waktu, target, dan status rule, lalu masukkan artikel ke slot berikutnya. Menjadwalkan artikel dan mengirim posting sosial memerlukan `post:publish`.
- Antrean rule memproses draf melalui pipeline publikasi artikel. Tab **Social** menjadwalkan satu pengiriman untuk platform yang dipilih. Pada waktu pengiriman, worker mengambil versi artikel yang sudah terbit. Opsi Postingan & Story mengirim dua format dengan kunci idempotensi terpisah.
- Isi `SOCIAL_WEBHOOK_URL` dengan endpoint HTTPS n8n, Make, atau layanan otomasi sejenis. Isi `SOCIAL_WEBHOOK_TOKEN` dengan token yang divalidasi endpoint tersebut. Worker mengirim JSON dengan autentikasi Bearer dan header `Idempotency-Key`. Layanan otomasi harus memproses setiap kunci satu kali dan membuat konten sesuai format `post` atau `story` yang didukung tiap platform.
- Payload memuat `id`, `postId`, `platforms`, `format`, `url`, `title`, `description`, `imageUrl`, dan `scheduledAt`. Status **Diterima webhook** mencatat respons HTTP 2xx. Hasil publikasi per platform dilacak di layanan otomasi.

### 3.4 Impor Artikel dari Notion dan Markdown

**Alur Notion**
1. User dengan izin `notion:import` mengunggah `.zip` hasil Export Notion (format **Markdown & CSV** direkomendasikan; **HTML** juga didukung) di `/admin/import`. Antrean dapat memuat beberapa file ZIP, Markdown, atau HTML dari pemilih file atau drag-and-drop. Batasnya 95 MB per ZIP dan 1 MB untuk halaman lepas, lewat tus. Pilih opsi bagian satu ekspor untuk menggabungkan arsip multipart. Bagian lain diproses sebagai arsip independen dan kegagalan per file dicatat di laporan.
2. Server membuat **job impor** (pg-boss), dan UI menampilkan progress secara real-time (polling/SSE).
3. Worker mengekstrak arsip ke direktori sementara yang terisolasi, dengan proteksi:
   - **Zip slip:** tolak entri yang mengandung `..`, path absolut, atau symlink.
   - **Zip bomb:** batas total hasil ekstraksi (misalnya 1 GB), jumlah file (misalnya 5.000), dan rasio kompresi (misalnya >100× ditolak).
   - **Zip bersarang:** export Notion yang besar dapat berisi zip di dalam zip; diekstrak rekursif hingga kedalaman 2.
4. Parsing:
   - Nama file Notion (`Judul Halaman 1a2b3c…32hex.md`) dibersihkan dari hash ID.
   - Properti Notion (tabel di bagian atas dokumen / CSV database) dipetakan: `Tags` → tags, `Category` / `Select` → category (jika ada di daftar), `Created` / `Date` → `published_at` usulan, `Status` diabaikan (impor selalu menjadi draf).
   - Markdown/HTML → `unified` (remark/rehype) → HTML yang dinormalisasi → TipTap `generateJSON`.
5. Aset (gambar, video, PDF) dipindahkan ke `/uploads/notion-import/{import_id}/…`, diproses seperti upload biasa (webp, strip EXIF), dicatat di tabel `media`, dan **semua path relatif (sudah di-URL-decode)** ditulis ulang ke URL server.
6. Setiap halaman Notion menjadi satu artikel berstatus `draft`. Sub-halaman menjadi artikel terpisah, dan link antarhalaman ditulis ulang ke permalink baru jika halaman tujuan ikut diimpor.
7. **Laporan impor** ditampilkan: daftar artikel yang dibuat, aset yang gagal, dan blok yang tidak didukung (beserta posisinya). Jika hanya satu artikel, editor langsung terbuka.
8. Direktori sementara dihapus setelah job selesai/gagal. File zip asli disimpan 7 hari untuk impor ulang, lalu dihapus otomatis.

**Pemetaan blok Notion → TipTap**

| Notion | TipTap | Catatan |
|---|---|---|
| Text, H1/H2/H3 | Paragraph, Heading 1/2/3 | |
| Bulleted / Numbered / To-do list | BulletList / OrderedList / TaskList | Nested dipertahankan. |
| Toggle | Details | |
| Callout | Callout | Emoji dipertahankan. |
| Quote | Blockquote | |
| Code | CodeBlock | Bahasa dipetakan jika dikenali. |
| Divider | HorizontalRule | |
| Table / Simple table | Table | |
| Image / Video / File | Image / Video / Link | Aset dipindah ke server. |
| Embed / Bookmark | Embed (jika allowlist) / Link | |
| Equation, Synced block, Database view, Column | — | Diubah menjadi teks/blok biasa + peringatan di laporan. |

- AC-N1: Impor zip yang berisi `../../etc/passwd` ditolak, dan tidak ada file yang ditulis di luar direktori sementara.
- AC-N2: Impor contoh export (fixture di repo) menghasilkan draf dengan semua gambar memuat dari `/uploads/...` (tidak ada 404).

#### 3.4.1 Impor Markdown dan Obsidian
- Menu **Import** di `/admin/import` menyediakan sumber **Notion** dan **Markdown / Obsidian** untuk pemegang izin `notion:import`.
- Pilih atau seret hingga 128 file `.md`, `.markdown`, atau `.txt` dengan batas 1 MB per file dan 40 MB per batch. Antrean menampilkan ukuran dan aksi keluarkan file sebelum impor. Judul dipilih dari frontmatter YAML `title`, heading tingkat 1 pertama, atau nama file.
- Setiap file menjadi draf yang memakai pipeline TipTap, revisi, dan sanitasi yang sama. Satu hasil tanpa peringatan langsung membuka editor. Daftar hasil menautkan semua draf yang berhasil dibuat.
- AC-MD1: Unggah tunggal dan batch menyimpan judul serta format Markdown, dan setiap draf dapat dibuka serta diedit. Pengiriman ulang batch yang sama memakai hasil sebelumnya.

### 3.5 Manajemen User & Granular RBAC

Halaman `/admin/users` dapat diakses oleh pemegang `user:manage` (secara default hanya Super Admin).

#### 3.5.1 Fitur Manajemen User
- Membuat user (nama, email, permission awal). Sistem mengirim **link undangan** sekali pakai (berlaku 72 jam) untuk mengatur password sendiri. Jika SMTP belum dikonfigurasi, link ditampilkan untuk disalin manual. Admin tidak pernah menetapkan password user.
- Aktif/nonaktifkan user. **Menonaktifkan langsung me-revoke semua sesi aktif user tersebut.**
- Reset password: mengirim/menampilkan link reset dan me-revoke semua sesi.
- Reset 2FA user.
- **Preset role** untuk mempercepat pengisian matriks: *Editor*, *Kontributor*, *Reviewer (read-only)*. Preset hanya mengisi centang; yang disimpan tetap permission granular per user.
- Melihat sesi aktif dan riwayat login terakhir (IP, user agent).
- **Proteksi:** Super Admin tidak bisa menonaktifkan/menurunkan dirinya sendiri, dan sistem selalu menolak operasi yang membuat jumlah Super Admin aktif menjadi 0.

#### 3.5.2 Matriks Permission

| Kode | Hak akses |
|---|---|
| `post:read` | Melihat daftar dan isi semua artikel/draf (read-only). Tanpa izin ini, user hanya melihat artikel miliknya sendiri. |
| `post:create` | Membuat draf baru (otomatis menjadi pemilik/penulis). |
| `post:update:own` | Mengedit artikel/draf miliknya sendiri. |
| `post:update:any` | Mengedit artikel siapa pun, termasuk mengganti penulis. |
| `post:publish` | Publish, jadwalkan, unpublish ke draf, dan archive. |
| `post:delete` | Memindahkan artikel ke Trash, me-restore, dan menghapus permanen dari Trash. Tanpa izin ini, user bisa read-write sesuai izin lain tetapi **tidak bisa menghapus apa pun**. |
| `media:upload` | Mengunggah gambar/video. |
| `media:delete` | Menghapus file dari Media Library (ditolak jika file masih dipakai artikel, kecuali dipaksa oleh Super Admin). |
| `notion:import` | Memakai fitur impor Notion dan Markdown. |
| `taxonomy:manage` | Membuat, mengubah, dan menghapus category, tag, serta series. |
| `comment:moderate` | Approve, tolak, tandai spam, dan hapus komentar. |
| `settings:manage` | Pengaturan situs (judul, deskripsi, sosial, SMTP, Turnstile, allowlist embed). |
| `user:manage` | Membuat akun, mengubah status, reset password/2FA, dan mengatur permission. Hanya bisa diberikan oleh Super Admin. |

**Aturan:**
- `is_super_admin = true` otomatis lolos semua pengecekan.
- Permission disimpan per user, lalu dicek pada **setiap request API** di middleware server (`requirePermission('post:delete')`) dan pada Server Actions. Menyembunyikan tombol di UI hanya pelengkap.
- Pengecekan kepemilikan (`own` vs `any`) dilakukan di layer service, bukan di UI.
- User yang tidak berhak mendapat **`403 Forbidden`** dengan body `{ "error": "FORBIDDEN", "required": "post:delete" }`. Request tanpa sesi mendapat **`401`**.
- Perubahan permission berlaku pada request berikutnya (permission dibaca dari DB per request, dengan cache in-memory maksimal 30 detik yang di-invalidasi saat ada perubahan).
- Semua aksi sensitif dicatat di `audit_logs`: login, gagal login, perubahan permission, publish, hapus, impor, dan perubahan settings.

#### 3.5.3 Kriteria Penerimaan RBAC
- AC-R1: User tanpa `post:delete` yang memanggil `DELETE /api/admin/posts/:id` mendapat `403`, dan baris di DB tidak berubah.
- AC-R2: User dengan `post:update:own` yang mengedit artikel milik orang lain mendapat `403`.
- AC-R3: Setelah user dinonaktifkan, request berikutnya dengan cookie lamanya mendapat `401`.
- AC-R4: Menonaktifkan Super Admin aktif terakhir ditolak dengan `409`.
- AC-R5: Setiap endpoint admin terdaftar di tabel uji permission (test matrix otomatis: endpoint × permission → status yang diharapkan).

### 3.6 Halaman Publik

#### 3.6.1 Indeks Blog (`/`)
- Hero ocean-blue menyediakan pencarian artikel. Beranda menampilkan 12 postingan terbaru, lalu panel Unggulan dan panel kategori terpublikasi dengan maksimal tiga kartu per panel.
- Kartu beranda dan arsip menampilkan sampul 16:9 atau ilustrasi geometris jika sampul belum tersedia, tanggal, estimasi baca, judul, dan kategori yang dapat diklik.
- Filter: `/category/[slug]`, `/tag/[slug]`, `/series/[slug]`, `/lang/en`. Semua filter berupa URL sungguhan agar bisa diindeks dan dibagikan.
- Arsip `/articles` dan `/category/[slug]` menampilkan 12 kartu per halaman dengan pagination bernomor di tengah.
- **Pencarian:** `/search?q=` memakai PostgreSQL full-text search (`tsvector` dengan bobot judul > tag > isi; config `simple` + `unaccent` untuk ID, `english` untuk EN), dengan highlight kata yang cocok. Fallback ke `pg_trgm` untuk toleransi salah ketik.
- Halaman arsip opsional per tahun/bulan.

#### 3.6.2 Halaman Baca Artikel (`/p/[permalink]`)
- Scroll reading progress bar dan daftar isi aktif untuk artikel dengan heading. Header menautkan nama penulis ke profil publik berisi foto, bio, LinkedIn, dan grid tiga kolom dengan 12 artikel per halaman. Pencarian pada profil dapat mencakup penulis tersebut atau semua penulis dan memperbarui pagination. Foto, bio, dan LinkedIn diatur di Profil saya.
- Estimasi waktu baca (≈ 200 kata/menit, +10 detik per gambar). Dihitung saat simpan.
- **Daftar Isi** memakai ID heading yang sama dengan wikilink. Sidebar 288 px melekat di bawah header desktop dan menjadi akordeon di atas artikel pada layar sempit. Progres baca tampil di atas kartu, dan indikator mengikuti bagian aktif.
- Syntax highlighting (Shiki, tema terang/gelap) memakai bilah bahasa dan tombol Salin di setiap blok kode. Artikel dan pratinjau menampilkan callout Markdown, wikilink internal, dan tabel yang dapat digulir pada layar sempit.
- Toggle Light/Dark.
- Kotak penulis, tanggal terbit, dan tanggal "diperbarui" (jika berbeda signifikan).
- Navigasi seri (jika ada) dan **artikel terkait** (maksimal tiga kartu berdasarkan tag/kategori, kemudian artikel terbaru jika diperlukan). Tombol Semua Artikel berada di bawah grid.
- Bar Share di bawah penulis dan di akhir isi artikel memuat Facebook, Instagram, Threads, X, LinkedIn, Discord, WhatsApp, dan Telegram. Mode Postingan membuka share intent atau menyalin judul serta tautan untuk Instagram dan Discord. Mode Story membuat gambar PNG vertikal dan menyalin tautan artikel.
- Header publik melekat saat digulir. Navigasi memuat Artikel, Kategori, Tentang, Feedback, Mau Iklan, dan pencarian inline. Footer memuat profil blog, navigasi, feed, dan privasi. Tombol Kembali ke atas tampil sesudah pembaca menggulir halaman. Ikon Terjemahkan di kiri toggle tema membuka satu daftar bahasa berbendera. Pilih bahasa sumber (Bahasa Indonesia pada halaman ID) untuk memulihkan teks asli.
- Banner iklan lokal dapat tampil di atas, tengah, bawah, dan sisi kanan artikel. Pengaturan meliputi sakelar global, slot dan banner, durasi, interval, serta jumlah klik penutup per halaman (default lima, jeda minimal satu detik antar-klik). Semua slot tanpa bingkai hanya ditayangkan mulai 1024 px. Slot kanan melekat di bawah navbar, dan kolom artikel meluas saat slot sudah ditutup tanpa mengubah lebar bingkai halaman. Status penutup direset saat membuka ulang halaman.
- Bagian komentar sesuai `comment_mode` (§3.7) muncul tepat di bawah bar Share akhir, sebelum artikel terkait.
- **SEO:** `<title>`, meta description, canonical, OpenGraph, Twitter Card, `hreflang`, JSON-LD `BlogPosting` + `BreadcrumbList`.
- Artikel `draft`/`scheduled`/terhapus mengembalikan 404 untuk publik. Permalink lama di-redirect 301.

#### 3.6.3 Halaman & Endpoint Pendukung
- `/sitemap.xml` (artikel published + kategori + tag), `/robots.txt` (blok `/admin`, `/api`, `/search`).
- `/rss.xml` dan `/atom.xml` (semua artikel), plus `/rss.xml?lang=en` dan feed per kategori.
- `/og/[permalink].png`: OG image yang di-generate (Next.js `ImageResponse`), di-cache.
- Halaman 404 dan 500 dengan desain yang selaras dengan tema.
- `/about` menampilkan profil pembuat di atas penjelasan blog. Nama, foto, dan bio memakai Profil saya milik Super Admin aktif pertama. Tautan sosial publik dan penjelasan blog tersedia di Pengaturan.
- Sampul dan judul kartu membuka artikel. Hasil `/search` memakai kartu beranda dengan highlight kata kunci di judul, tiga kolom di desktop, dan pagination terpusat 12 artikel per halaman.

### 3.7 Komentar Pembaca
- Form memakai pengaturan moderasi untuk nama, email, dan panjang komentar. Panjang bawaan 3–1.000 karakter dengan batas maksimum konfigurasi 2.000. Nama kosong atau pilihan anonim menampilkan **Anonim**. Email tidak dikirim ke pembaca. Untuk komentar anonim, email dipakai untuk pemeriksaan spam dan pembatasan kiriman tanpa disimpan pada komentar.
- Proteksi berlapis memakai honeypot, tantangan bertanda tangan dengan usia minimal lebih dari 3 detik, Turnstile jika dikonfigurasi atau proof-of-work, serta kuota per jam dan jeda antar-kiriman untuk IP, sesi pengunjung, dan email. Jeda kirim per pengunjung dan email dapat diatur dengan default 30 detik. Filter memblokir duplikat per artikel, spam/phishing, situs judi, tautan berlebih, pola teks acak atau berulang, domain sekali pakai, dan konten terlarang. Kiriman yang gagal filter konten setelah verifikasi dicatat sebagai Spam. Isi publik ditampilkan sebagai teks dengan tautan HTTP(S).
- **Perlu Persetujuan Admin** adalah mode default. Pemegang `comment:moderate` juga dapat memilih penerimaan otomatis, penerimaan untuk email yang pernah disetujui dari browser yang sama atau dari sesi akun dengan email tersebut, atau penutupan global. Panel mengatur email, anonim, batas kedalaman dan umur artikel, kuota, deteksi bot, tautan, panjang komentar, serta filter spam yang dapat disimpan atau direset. Pengaturan berlaku pada kiriman baru.
- Tabel moderasi menampilkan identitas, artikel, waktu, status, isi, dan info balasan. Aksi satuan dan massal mendukung Setujui, Tolak, Tampilkan, Sembunyikan, dan Hapus dengan Undo tiga detik. Penulis dapat membalas dari dashboard.
- Balasan publik memakai garis penghubung, mention, dan form sebaris. Kedalaman bawaan tiga tingkat dan dapat diatur antara satu hingga lima. Reaksi Suka tersimpan untuk sesi pengunjung melalui cookie pihak pertama.
- Notifikasi email ke admin tersedia untuk komentar `pending` jika SMTP dikonfigurasi. IP disimpan sebagai hash.
- `allow` menampilkan form dan komentar, `disallow_show` menampilkan komentar tanpa form, dan `disallow_hide` menyembunyikan bagian komentar.

### 3.8 Media Library
- List menampilkan tabel terpisah untuk Gambar, Sampul, Video, Dokumen, dan Audio. Grid menampilkan kelompok yang sama. Dokumen PDF menampilkan ukuran atau jumlah halaman. Audio menampilkan durasi dan memiliki pemutar bergambar di Grid. Sampul dikenali dari referensi artikel. Tabel menyediakan tipe, seleksi kelompok, dan resolusi video dari metadata. Badge total menunjukkan jumlah hasil filter pada seluruh halaman.
- Modal Unggah Media memuat daftar ekstensi berdasarkan jenis. Dokumen disajikan sebagai lampiran. Pemutaran format video bergantung pada codec yang didukung browser.
- Halaman `/admin/media`: List/Grid, pencarian nama/alt, Filter jenis dan media tanpa referensi, Sort, serta modal unggah. Aksi per item mencakup pratinjau, edit nama/alt, dan Trash. Lokasi penyimpanan tetap memakai path aset yang asli.
- Pipeline gambar (dijalankan di worker):
  1. Validasi **magic bytes** (bukan sekadar ekstensi/MIME header), tolak SVG (risiko XSS) kecuali dari Super Admin dan setelah disanitasi.
  2. HEIC → JPEG via `heic-convert`.
  3. Auto-rotate sesuai orientasi EXIF, lalu **strip seluruh metadata EXIF/GPS**.
  4. Hasilkan varian WebP lebar 480 / 960 / 1600 / original (maksimal 2560), plus AVIF opsional. Gambar asli tidak disimpan secara default (opsi konfigurasi).
  5. Simpan `width`, `height`, dan `blurhash`/LQIP untuk placeholder (mencegah layout shift).
- Nama file disimpan sebagai `{yyyy}/{mm}/{uuid}.webp`. Nama asli hanya disimpan sebagai metadata.
- Media dilayani dengan header `Cache-Control: public, max-age=31536000, immutable` dan dukungan **HTTP Range** untuk video.
- Media yang tidak dipakai artikel mana pun lebih dari 30 hari ditandai *orphan* dan bisa dibersihkan oleh Super Admin.

### 3.9 Dashboard Admin (`/admin`)
- Ringkasan: jumlah artikel per status, draf terakhir yang diedit, artikel terjadwal, komentar pending, status backup terakhir, dan ruang disk `/uploads`.
- Daftar artikel: List/Grid dengan pencarian, popover Filter dan Sort, pratinjau, edit, serta aksi hapus satu atau beberapa item. Artikel, Pustaka Media, dan Scheduler memakai toast Undo selama tiga detik.
- Trash: daftar artikel terhapus + restore. Hapus permanen otomatis setelah 30 hari.
- **Stats** berada tepat di bawah Dashboard. Jumlah artikel terbit dihitung menurut tanggal publikasi WIB. Rata-rata tayangan per artikel adalah total tayangan dibagi jumlah artikel terbit pada cakupan filter; bila belum ada penyebut atau data tayangan, hasil tidak ditampilkan sebagai nol. Untuk detail dan CSV, tanggal draf tetap berarti tanggal dibuat.
- Tayangan dan pembaca difilter menurut tanggal kunjungan WIB. Pembaca unik dihitung dari ID pengunjung berbeda dalam seluruh periode, bukan dari penjumlahan unik harian atau per artikel. Filter tanggal, status, dan kategori berlaku untuk ringkasan, grafik, tabel, dan CSV. Tren harian/mingguan/bulanan memakai satu sumbu dan hanya membandingkan periode yang tercakup oleh pencatatan. Statistik juga menampilkan 10 artikel terpopuler, porsi tayangan per kategori, kalender aktivitas 12 bulan, status artikel, dan pola tayangan berdasarkan hari dan jam. Heatmap jam hanya menggunakan catatan agregat per jam, tanpa memecah total harian lama. Pilihan grafik menyaring tabel dan CSV detail; pembaca unik tetap dihitung dalam cakupan masing-masing seri, bukan dijumlahkan antarperiode atau artikel.
- Halaman dan CSV memakai cakupan server yang sama: Super Admin dan pemegang `post:read` dapat melihat semua artikel yang belum dihapus, pengguna lain hanya artikel milik sendiri.
- Scheduler menyediakan 18 template nonaktif yang dapat diedit dan dilindungi dari penghapusan. Satu jam dapat dipakai pada beberapa tanggal bulanan. Target Keduanya menerbitkan artikel sebelum mengantrekan posting sosial. Scheduler menampilkan tabel rule, modal tambah/edit/jadwalkan artikel, dan tabel antrean. Tab Kategori, Tag, dan Seri memakai Filter, Sort, tombol Tambah, seleksi massal dengan Undo, nomor urut, dan jumlah artikel yang dapat dilihat. Aksi per item menautkan artikel terkait serta menyediakan ikon Edit dan Hapus.
- Sidebar dashboard menempel di tepi kiri desktop dan menandai halaman aktif. Konten mengisi lebar yang tersisa. Ikon informasi berada di samping judul halaman. Pada layar kecil navigasi dibuka sebagai drawer. Pemilih bahasa, tema, notifikasi, dan menu avatar berada di kanan atas header. Tombol Keluar berada di bagian bawah sidebar.
- `/admin/notifications` mencatat komentar baru (termasuk anonim yang menunggu moderasi), penjadwalan melalui rule, dan publikasi otomatis. Akses mengikuti izin moderasi dan keterbacaan artikel. Status baca tersimpan per akun.
- Daftar Artikel dan Pustaka Media memakai header tabel rata kiri dengan ikon. Hapus Terpilih meminta satu konfirmasi dan Hapus Semua meminta dua konfirmasi untuk seluruh hasil filter. Aksi kartu grid berada di sampul dan tampil saat hover atau fokus. Tabel media menampilkan dimensi gambar tersimpan atau membacanya dari file.
- Riwayat impor Notion dan Markdown / Obsidian mencatat sumber, waktu, file, hasil, dan status. Entri selesai atau gagal dapat dipilih untuk disembunyikan dengan konfirmasi dan Undo.
- Export menampilkan artikel yang diizinkan untuk akun aktif. Unduhan tersedia sebagai Markdown dengan YAML, HTML, atau PDF. PDF memuat tautan penulis ke Portofolio dan callout berformat. Pemilihan lebih dari satu artikel diunduh sebagai ZIP. Export Semua memakai seluruh hasil filter.
- Toolbar Artikel dan aksi per baris menjadwalkan setiap artikel dengan tanggal dan jam WIB tersendiri. Antrean Scheduler menampilkan status dan catatan. Worker menerbitkan artikel yang jatuh tempo, menginvalidasi cache publik, dan menulis notifikasi.
- Iklan mendukung waktu mulai dan berakhir WIB, durasi sejak mulai, target halaman/kategori/perangkat, urutan, rotasi acak atau prioritas CTR, transisi, jeda hover, batas tampil per sesi, kuota tayangan dan klik, fallback, badge Sponsor, serta statistik dan reset per banner. Tayangan dihitung sekali per banner per pemuatan halaman setelah gambar masuk area tampilan.
- Halaman Artikel, Pustaka Media, Taksonomi, Komentar, Import, dan Scheduler menyediakan informasi fungsi melalui ikon di samping judul.
- Taksonomi menyiapkan 100 kategori dan 100 tag IT. Opsi muat ulang tersedia ketika kedua daftar kosong. Tambah atau edit memeriksa duplikat nama dan slug setelah trim tanpa membedakan huruf besar serta kecil. Kategori baru menambahkan tag turunan dari slug.
- Tautan Postingan di moderasi membuka bagian komentar pada tab baru. Klik isi notifikasi menandai dibaca dan membuka komentar terkait dalam dashboard atau artikel terkait. Tombol baca juga tersedia secara terpisah.
- Halaman taksonomi (`/admin/taxonomy`), settings (`/admin/settings`), dan audit log (`/admin/audit`, khusus Super Admin).
- Edit Profil tersedia opsional dari menu avatar dan Profil saya. Modal mendukung unggah serta pratinjau foto, nama, nomor telepon, bio, LinkedIn, Instagram, X, situs web, pilihan skill dari katalog, skill custom, dan Ganti Password. Profil saya juga menampilkan peran dan tanggal bergabung. Artikel milik pengguna dapat difilter menurut status Terbit, Terjadwal, Draf, dan Arsip. Pengaturan kata sandi, 2FA, dan sesi aktif tersedia di halaman ini.

### 3.10 Integrasi Portofolio `learnwithriko.my.id`

**Endpoint publik**
```
GET /api/public/posts?limit=3&lang=id
```
- `limit` maksimal 10. Respons hanya berisi field publik:
```json
{
  "data": [
    {
      "title": "…", "permalink": "…", "url": "https://blog.learnwithriko.my.id/p/…",
      "excerpt": "…", "cover_image": "https://…/960.webp", "category": "QA Automation",
      "tags": ["selenium"], "language": "id",
      "published_at": "2026-12-01T08:00:00+07:00", "reading_minutes": 6
    }
  ]
}
```
- CORS: `Access-Control-Allow-Origin: https://learnwithriko.my.id` (plus `http://localhost:*` hanya di mode development). Hanya metode `GET` dan `OPTIONS`.
- Cache: `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400`, di-cache di edge Cloudflare, dan di-purge saat ada publish.
- Rate limit via aturan Cloudflare.

**Ketahanan saat server rumah mati.** Server blog berada di jaringan rumah, jadi bisa saja offline. Portofolio tidak boleh ikut rusak. Dua lapis pengaman:
1. **Build-time:** GitHub Action di repo portofolio (jadwal tiap 6 jam + `repository_dispatch` yang dipicu blog saat publish) mengambil `/api/public/posts` dan menyimpannya sebagai `latest-posts.json` statis di GitHub Pages. Jika fetch gagal, file lama tetap dipakai.
2. **Runtime:** section "Tulisan Terbaru" membaca `latest-posts.json` (selalu tersedia), lalu opsional me-refresh dari API dengan timeout 3 detik. Jika keduanya gagal, section disembunyikan dengan rapi (tidak menampilkan error).

**Lainnya:** Tambahkan link “Blog” di navigasi portofolio. Halaman Tentang menautkan situs utama dan rute portofolio lama mengalihkan secara permanen ke Tentang.

---

## 4. Desain Skema Database (PostgreSQL 16)

> Migrasi dikelola oleh drizzle-kit. SQL di bawah ini adalah acuan struktur dan nama, sedangkan sumber kebenarannya adalah skema Drizzle di `src/db/schema.ts`.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;

-- ===== 1. Pengguna, sesi & permission =====
CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           VARCHAR(120) NOT NULL,
  email          CITEXT UNIQUE NOT NULL,            -- case-insensitive
  password_hash  TEXT,                               -- NULL sampai undangan diterima
  bio            TEXT,
  phone          TEXT,
  linkedin       TEXT,
  instagram      TEXT,
  twitter        TEXT,
  website        TEXT,
  social_url     TEXT,
  skills         TEXT[] NOT NULL DEFAULT '{}',
  avatar_url     TEXT,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  totp_secret    TEXT,                               -- terenkripsi (AES-GCM, kunci dari env)
  totp_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,                      -- token acak, disimpan sebagai hash SHA-256
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  ip_hash     TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON sessions (user_id);

CREATE TABLE auth_tokens (                          -- undangan & reset password
  token_hash  TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose     VARCHAR(20) NOT NULL CHECK (purpose IN ('invite','reset_password')),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);

CREATE TABLE permissions (                          -- katalog permission yang valid
  code        VARCHAR(50) PRIMARY KEY,              -- 'post:delete', dst. (seed dari §3.5.2)
  description TEXT NOT NULL
);

CREATE TABLE user_permissions (
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission  VARCHAR(50) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  granted_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, permission)
);

-- ===== 2. Taksonomi =====
CREATE TABLE categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(100) NOT NULL,
  slug        VARCHAR(120) UNIQUE NOT NULL,
  description TEXT,
  sort_order  INT NOT NULL DEFAULT 0
);

CREATE TABLE tags (
  id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name  VARCHAR(60) NOT NULL,
  slug  VARCHAR(80) UNIQUE NOT NULL
);

CREATE TABLE series (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       VARCHAR(150) NOT NULL,
  slug        VARCHAR(160) UNIQUE NOT NULL,
  description TEXT
);

-- ===== 3. Media =====
CREATE TABLE media (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uploader_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  kind          VARCHAR(10) NOT NULL CHECK (kind IN ('image','video','audio','file')),
  storage_path  TEXT NOT NULL,                       -- relatif terhadap /uploads
  variants      JSONB NOT NULL DEFAULT '{}',         -- {"480":"…","960":"…"}
  original_name TEXT,
  mime_type     VARCHAR(100) NOT NULL,
  size_bytes    BIGINT NOT NULL,
  width         INT,
  height        INT,
  duration_sec  NUMERIC(10,2),
  blurhash      TEXT,
  alt_text      TEXT,
  source        VARCHAR(20) NOT NULL DEFAULT 'upload', -- 'upload' | 'notion-import'
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===== 4. Artikel =====
CREATE TABLE posts (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id            UUID REFERENCES users(id) ON DELETE SET NULL,
  title                VARCHAR(255) NOT NULL,
  permalink            VARCHAR(255) UNIQUE NOT NULL,
  language             VARCHAR(5) NOT NULL DEFAULT 'id' CHECK (language IN ('id','en')),
  translation_group_id UUID,                          -- artikel dengan nilai sama = terjemahan satu sama lain
  content_json         JSONB NOT NULL,                -- dokumen TipTap (sumber kebenaran)
  content_html         TEXT NOT NULL,                 -- dirender ulang di server + disanitasi
  excerpt              TEXT,
  toc                  JSONB NOT NULL DEFAULT '[]',   -- [{level,id,text}]
  word_count           INT NOT NULL DEFAULT 0,
  reading_minutes      INT NOT NULL DEFAULT 1,
  cover_media_id       UUID REFERENCES media(id) ON DELETE SET NULL,
  cover_alt            TEXT,
  category_id          UUID REFERENCES categories(id) ON DELETE SET NULL,
  series_id            UUID REFERENCES series(id) ON DELETE SET NULL,
  series_order         INT,
  seo_title            VARCHAR(255),
  meta_description     VARCHAR(320),
  canonical_url        TEXT,
  noindex              BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured          BOOLEAN NOT NULL DEFAULT FALSE,
  status               VARCHAR(20) NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft','scheduled','published','archived')),
  comment_mode         VARCHAR(20) NOT NULL DEFAULT 'allow'
                       CHECK (comment_mode IN ('allow','disallow_show','disallow_hide')),
  published_at         TIMESTAMPTZ,
  version              INT NOT NULL DEFAULT 1,        -- optimistic locking
  search_vector        TSVECTOR,                      -- diisi trigger (bobot A: judul, B: tag/excerpt, C: isi)
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ,                   -- soft delete (Trash)
  CHECK (status NOT IN ('published','scheduled') OR published_at IS NOT NULL),
  UNIQUE (translation_group_id, language)
);
CREATE INDEX posts_public_idx   ON posts (status, published_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX posts_category_idx ON posts (category_id);
CREATE INDEX posts_search_idx   ON posts USING GIN (search_vector);
CREATE INDEX posts_title_trgm   ON posts USING GIN (title gin_trgm_ops);

CREATE TABLE post_tags (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id  UUID NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
CREATE INDEX ON post_tags (tag_id);

CREATE TABLE post_media (                           -- untuk "dipakai di artikel mana" & deteksi orphan
  post_id  UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, media_id)
);

CREATE TABLE post_revisions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id      UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  version      INT NOT NULL,
  title        VARCHAR(255) NOT NULL,
  content_json JSONB NOT NULL,
  editor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  reason       VARCHAR(20) NOT NULL DEFAULT 'autosave', -- 'autosave'|'publish'|'update'|'restore'|'import'
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON post_revisions (post_id, created_at DESC);

CREATE TABLE post_redirects (
  old_permalink VARCHAR(255) PRIMARY KEY,
  post_id       UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===== 5. Komentar =====
CREATE TABLE comments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id      UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_id    UUID REFERENCES comments(id) ON DELETE CASCADE,
  author_name  VARCHAR(80) NOT NULL,
  author_email CITEXT,
  author_url   TEXT,
  user_id      UUID REFERENCES users(id) ON DELETE SET NULL, -- diisi jika dibalas oleh penulis/admin
  body         TEXT NOT NULL CHECK (char_length(body) <= 2000),
  body_hash    TEXT,
  status       VARCHAR(10) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','approved','spam','rejected','hidden')),
  ip_hash      TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON comments (post_id, status, created_at);
CREATE INDEX ON comments (parent_id);
CREATE UNIQUE INDEX ON comments (post_id, body_hash);

CREATE TABLE comment_likes (
  comment_id UUID NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  visitor    TEXT NOT NULL,
  PRIMARY KEY (comment_id, visitor)
);

-- ===== 6. Impor, settings & audit =====
CREATE TABLE import_jobs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'queued'
              CHECK (status IN ('queued','running','completed','failed')),
  source_file TEXT NOT NULL,
  progress    INT NOT NULL DEFAULT 0,
  report      JSONB NOT NULL DEFAULT '{}',  -- {created:[], warnings:[], failedAssets:[]}
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE TABLE site_settings (
  key        VARCHAR(80) PRIMARY KEY,               -- 'site.title', 'embed.allowlist', ...
  value      JSONB NOT NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(60) NOT NULL,                 -- 'post.publish', 'user.permission.grant', ...
  target_type VARCHAR(30),
  target_id   TEXT,
  metadata    JSONB NOT NULL DEFAULT '{}',
  ip_hash     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON audit_logs (created_at DESC);
```

**Catatan implementasi skema**
- Trigger `set_updated_at` dipasang di `users`, `posts`, dan `site_settings`.
- Trigger `posts_search_vector` mengisi `search_vector` memakai config `english` jika `language = 'en'`, dan `simple` + `unaccent` jika `id`.
- `content_html`, `toc`, `excerpt`, `word_count`, `reading_minutes`, dan isi `post_media` **dihitung di server** dari `content_json` setiap kali disimpan. Nilai kiriman client untuk field-field ini diabaikan.
- Job pg-boss memakai schema `pgboss` sendiri (dibuat otomatis).

---

## 5. Desain API (Ringkas)

Semua endpoint admin berada di bawah `/api/admin/*`, membutuhkan sesi valid + permission, dan memvalidasi body dengan Zod. Error memakai format seragam: `{ "error": "CODE", "message": "…", "details"?: … }`.

| Metode & Path | Permission | Keterangan |
|---|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/2fa/verify` | — | Rate limit 5x/15 menit per IP+email. |
| `GET /api/admin/posts` | `post:read` (atau hanya milik sendiri) | Filter, pagination. |
| `POST /api/admin/posts` | `post:create` | |
| `GET /api/admin/posts/:id` | `post:read` / pemilik | |
| `PATCH /api/admin/posts/:id` | `post:update:own` / `:any` | Wajib menyertakan `version`. Bisa `409`. |
| `POST /api/admin/posts/:id/publish` · `/unpublish` · `/schedule` | `post:publish` | Memicu revalidasi + purge cache. |
| `DELETE /api/admin/posts/:id` | `post:delete` | Soft delete. `?permanent=true` hanya untuk artikel yang sudah di Trash. |
| `POST /api/admin/posts/:id/restore` | `post:delete` | |
| `GET /api/admin/posts/:id/revisions` · `POST …/revisions/:rev/restore` | `post:update:*` | |
| `POST /api/admin/posts/:id/preview-link` | `post:update:*` | Signed URL. |
| `POST /api/admin/media` (tus: `/api/admin/uploads/*`) | `media:upload` | |
| `DELETE /api/admin/media/:id` | `media:delete` | |
| `POST /api/admin/import/notion` · `GET …/:jobId` | `notion:import` | |
| `POST /api/admin/import/markdown` | `notion:import` | Membuat draf dari batch Markdown. |
| `/api/admin/categories`, `/tags`, `/series` (CRUD) | baca: semua user admin; tulis: `taxonomy:manage` | |
| `/api/admin/comments` (list, patch status, delete) | `comment:moderate` | |
| `/api/admin/users` (CRUD, permissions, sessions) | `user:manage` | |
| `/api/admin/settings` | `settings:manage` | |
| `GET /api/public/posts` | publik | CORS portofolio. |
| `GET /api/public/comments` | publik | Daftar dan tantangan kiriman. |
| `POST /api/public/comments` | publik + verifikasi anti-bot | Kirim komentar atau balasan. |
| `PUT /api/public/comments` | sesi pengunjung | Simpan atau batalkan reaksi Suka. |
| `GET /api/health` | publik | `{ status, db, worker, disk }`, tanpa detail sensitif. |

---

## 6. Rendering, Caching & Invalidasi

- Halaman publik memakai **ISR** dengan `revalidate` 1 jam sebagai jaring pengaman, ditambah **revalidasi on-demand** (`revalidatePath` / `revalidateTag`) saat ada publish, update, unpublish, hapus, perubahan taksonomi, atau komentar disetujui.
- Setelah revalidasi, worker memanggil **Cloudflare API Purge by URL** untuk URL yang terdampak: artikel, indeks, halaman kategori/tag/seri terkait, feed, sitemap, `/api/public/posts`, dan OG image. Token API Cloudflare hanya diberi izin `Zone.Cache Purge`.
- Halaman artikel mengirim `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`. Cloudflare Cache Rule: *Cache Everything* untuk path publik, *Bypass* untuk `/admin*`, `/api/admin*`, `/api/auth*`, dan untuk request yang membawa cookie sesi.
- Komentar dimuat melalui `/api/public/comments?post=`. Respons komentar memakai `no-store` agar kiriman yang disetujui langsung terlihat dan halaman artikel tetap bisa di-cache.
- **Scheduled publish:** saat artikel dijadwalkan, job pg-boss dibuat dengan `startAfter = published_at`. Selain itu, cron worker tiap menit mem-publish artikel `scheduled` yang sudah lewat waktunya (sebagai pengaman jika job hilang).

---

## 7. Keamanan

| Area | Kontrol |
|---|---|
| Akses admin | Cloudflare Access di `/admin*` dan `/api/admin*` (lapis 1), login aplikasi + 2FA (lapis 2). |
| Autentikasi | Argon2id, session DB dengan cookie `__Host-` `HttpOnly; Secure; SameSite=Lax`, idle timeout 7 hari, absolut 30 hari, rotasi session ID setelah login. 2FA TOTP **wajib** untuk Super Admin dan opsional untuk user lain. |
| Brute force | Rate limit login per IP+email, penundaan progresif, kunci sementara setelah 10 kali gagal, serta pesan error generik ("email atau password salah"). |
| CSRF | `SameSite=Lax` + validasi header `Origin` pada semua request yang mengubah data. Server Actions Next.js sudah memeriksa origin. |
| XSS | HTML selalu dirender ulang dari JSON TipTap di server, lalu disaring dengan allowlist `sanitize-html` (tag, atribut, skema URL `http/https/mailto`, iframe hanya ke domain allowlist). CSP dengan nonce: `default-src 'self'; frame-src youtube-nocookie.com player.vimeo.com challenges.cloudflare.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'`. |
| Upload | Validasi magic bytes, batas ukuran, nama file acak, tidak pernah dieksekusi, disajikan dengan `Content-Type` yang benar + `X-Content-Type-Options: nosniff` dan `Content-Disposition` untuk file non-media. |
| Header | HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` minimal, `X-Frame-Options: DENY` untuk admin. |
| Secrets | Semua secret di `.env` (tidak di-commit; ada `.env.example`). `AUTH_SECRET`, `ENCRYPTION_KEY`, `CF_API_TOKEN`, `TUNNEL_TOKEN`, `DATABASE_URL`, `SMTP_*`, `TURNSTILE_*`. |
| Database | PostgreSQL tidak diekspos ke host/jaringan luar (hanya network Docker internal). User aplikasi bukan superuser. |
| Container | Image non-root, filesystem read-only kecuali `/uploads` dan `/tmp`, `no-new-privileges`. |
| Dependensi | `npm audit` / Dependabot / Renovate di CI, plus lockfile wajib. |
| Privasi | IP disimpan dalam bentuk hash bergaram, EXIF dihapus, tanpa cookie pelacak di halaman publik. Halaman Kebijakan Privasi singkat disediakan. |

---

## 8. Kebutuhan Non-Fungsional

| Kategori | Kebutuhan |
|---|---|
| Performa | TTFB < 200 ms saat cache hit. JS halaman artikel publik < 100 KB gzip (tanpa bundle editor). Gambar lazy-load dengan `width`/`height` eksplisit (CLS < 0,1). |
| Aksesibilitas | WCAG 2.1 AA: kontras warna di kedua tema, navigasi keyboard penuh di editor dan dialog, `skip-to-content`, label form, alt text wajib, `prefers-reduced-motion` dihormati. |
| Responsif | Halaman publik nyaman dibaca dari 320 px hingga 1920 px. Admin dioptimalkan untuk ≥ 1024 px, tetapi tetap bisa dipakai di tablet. |
| Browser | 2 versi terakhir Chrome, Edge, Firefox, Safari (desktop & iOS), serta Chrome Android. |
| Kapasitas | Mampu menangani ≥ 5.000 artikel dan ≥ 50 GB media tanpa penurunan performa admin yang terasa. |
| Ketersediaan | Mengikuti uptime server rumah. Edge cache melayani halaman publik saat origin down (`stale-if-error`; aktifkan *Always Online* di Cloudflare). |
| Observability | Log JSON terstruktur (pino) ke stdout, dirotasi oleh Docker (`max-size`). `/api/health` dipantau Uptime Kuma (sebaiknya dari lokasi di luar jaringan rumah) dengan notifikasi Telegram/email. |
| Zona waktu | Penyimpanan dalam UTC (`TIMESTAMPTZ`), tampilan dalam `Asia/Jakarta`. |
| i18n | String UI admin dalam Bahasa Indonesia. String UI publik tersedia dalam ID/EN (mengikuti bahasa artikel). |

---

## 9. Deployment & Infrastruktur

### 9.1 Layanan Docker Compose
| Service | Image | Keterangan |
|---|---|---|
| `app` | Build dari `Dockerfile` (Next.js standalone, Node 22 LTS, non-root) | Port 3000 hanya di network internal. Mount `/uploads` (read-write). |
| `worker` | Image yang sama, perintah `node dist/worker.js` | pg-boss: pemrosesan media, impor Notion, scheduled publish, purge cache, cleanup. Mount `/uploads`. |
| `db` | `postgres:16-alpine` | Volume `pgdata`. Healthcheck `pg_isready`. Tanpa `ports:`. |
| `cloudflared` | `cloudflare/cloudflared` | `tunnel run` dengan `TUNNEL_TOKEN`, ingress `blog.learnwithriko.my.id → http://app:3000`. |
| `backup` | Image ringan (misalnya `postgres:16-alpine` + `restic`) | Cron harian (lihat §9.3). |

- Semua service memakai `restart: unless-stopped`, healthcheck, dan `depends_on: condition: service_healthy`.
- Migrasi DB dijalankan otomatis saat `app` start (`drizzle-kit migrate` sebagai entrypoint step), dengan advisory lock agar tidak berjalan ganda.
- Seed Super Admin pertama dilakukan dari env `SEED_ADMIN_EMAIL` lewat perintah `npm run seed:admin`, yang menampilkan link undangan di log satu kali. Password tidak disimpan di env.

### 9.2 Konfigurasi Cloudflare (checklist)
- [ ] Tunnel + DNS `blog` (CNAME ke tunnel).
- [ ] SSL/TLS mode *Full*. Aktifkan *Always Use HTTPS* dan HSTS.
- [ ] Cache Rules sesuai §6.
- [ ] Access Application untuk `blog.learnwithriko.my.id/admin*` dan `/api/admin*`, dengan policy hanya untuk email yang diizinkan.
- [ ] Turnstile site key untuk form komentar.
- [ ] API Token dengan izin `Zone.Cache Purge` saja.
- [ ] WAF rate limiting rule untuk `/api/auth/*` dan `/api/public/*`.

### 9.3 Backup & Restore (strategi 3-2-1)
- **Harian 02:00 WIB:** `pg_dump -Fc` + snapshot `/uploads` memakai **restic** (incremental, terenkripsi, deduplikasi).
- **Tujuan:** (1) disk lokal kedua/NAS, (2) offsite, misalnya Cloudflare R2 atau Backblaze B2 (gratis/murah untuk volume kecil).
- **Retensi:** 7 harian, 4 mingguan, 6 bulanan.
- **Verifikasi:** `restic check` mingguan. **Uji restore bulanan** ke stack sementara (`docker compose -p restore-test`) yang dijalankan oleh script `scripts/restore-test.sh`, dan hasilnya dicatat.
- Status backup terakhir tampil di dashboard admin. Notifikasi dikirim jika backup gagal.
- Dokumentasi `docs/RESTORE.md`: langkah pemulihan penuh dari nol (server baru) dengan target ≤ 2 jam.

### 9.4 Lingkungan
- **Development:** `docker compose -f compose.dev.yml up` (db saja) + `npm run dev`, dengan seed data contoh.
- **Production:** server rumah. Update via `git pull && docker compose up -d --build`, atau image dari GHCR yang di-build oleh GitHub Actions.
- **CI (GitHub Actions):** lint, typecheck, unit test, integration test (Testcontainers), E2E Playwright, build image.

---

## 10. Struktur Repositori (Usulan)

```
/
├─ PRD.md                    ← dokumen ini
├─ AGENTS.md                 ← aturan kerja untuk Codex (konvensi, perintah, DoD)
├─ docker-compose.yml / compose.dev.yml / Dockerfile / .env.example
├─ drizzle/                  ← file migrasi
├─ scripts/                  ← seed-admin, backup, restore-test
├─ docs/                     ← RESTORE.md, CLOUDFLARE.md, ADR/
├─ src/
│  ├─ app/
│  │  ├─ (public)/           ← indeks, /p/[permalink], kategori, tag, seri, search
│  │  ├─ admin/              ← dashboard, posts, media, import, users, comments, settings
│  │  └─ api/                ← route handlers (admin, public, auth, health)
│  ├─ db/                    ← schema.ts, client, triggers.sql
│  ├─ server/
│  │  ├─ auth/               ← session, requirePermission(), 2FA
│  │  ├─ services/           ← posts, media, comments, import (logika bisnis + cek ownership)
│  │  └─ render/             ← tiptap→html, sanitize, toc, reading time, excerpt
│  ├─ editor/                ← konfigurasi TipTap + extension kustom (callout, video, embed, jumpbreak)
│  ├─ worker/                ← handler job pg-boss
│  └─ lib/                   ← zod schemas, utils, i18n
└─ tests/
   ├─ unit/  ├─ integration/  ├─ e2e/
   └─ fixtures/notion-export-sample.zip
```

> Ekstensi TipTap dan fungsi render didefinisikan **sekali** dan dipakai bersama oleh editor (client) dan renderer (server). Ini syarat agar preview, HTML yang tersimpan, dan halaman publik selalu konsisten.

---

## 11. Strategi Testing

| Lapisan | Alat | Cakupan minimum |
|---|---|---|
| Unit | Vitest | Slugify/permalink, renderer TipTap→HTML + sanitasi (payload XSS dari OWASP cheat sheet), perhitungan TOC/reading time/excerpt, parser nama file Notion, util permission. |
| Integration | Vitest + Testcontainers (PostgreSQL 16 sungguhan) | Semua route handler admin: **test matrix permission** (setiap endpoint × dengan/tanpa permission → 2xx/403/401), optimistic locking 409, soft delete/restore, scheduled publish, impor Notion dari fixture, proteksi zip slip/zip bomb. |
| E2E | Playwright | Login + 2FA, menulis artikel → auto-save → publish → tampil di indeks, upload gambar + alt text wajib, preview 5 mode, komentar → moderasi → tampil, user tanpa `post:delete` tidak melihat tombol hapus **dan** tetap mendapat 403 via API langsung. |
| Visual | Playwright screenshot | Halaman artikel di 3 viewport × 2 tema, dan konsistensi preview dengan halaman publik. |
| Aksesibilitas | `@axe-core/playwright` | Halaman publik utama dan halaman editor: 0 pelanggaran serius/kritis. |
| Performa | Lighthouse CI | Ambang sesuai §1.2 pada halaman artikel contoh. |

Target coverage: ≥ 80% untuk `src/server/**`, dan 100% endpoint admin tercakup di test matrix permission.

---

## 12. Roadmap Eksekusi (7 Fase)

Setiap fase dianggap selesai jika **Definition of Done (DoD)** terpenuhi: kode lolos lint + typecheck, test fase tersebut hijau di CI, migrasi bisa dijalankan dari nol, `README`/`docs` diperbarui, dan tidak ada TODO kritis.

| Fase | Fokus | Deliverable utama | Kriteria selesai khusus |
|---|---|---|---|
| **1** | Fondasi, Docker & DB | Inisialisasi Next.js + TS + Tailwind (preset token dari portofolio), Drizzle + seluruh skema §4 + trigger, `docker-compose.yml` (app, worker, db), seed permission + Super Admin, `/api/health`, CI dasar, `AGENTS.md`. | `docker compose up` dari repo bersih menghasilkan app sehat + DB termigrasi + link undangan admin di log. |
| **2** | Autentikasi & RBAC | Login, logout, undangan, reset password, 2FA TOTP, session DB, `requirePermission()` + cek ownership, halaman `/admin/users` (CRUD, matriks permission, preset role, sesi aktif), audit log, rate limit. | AC-R1 s.d. AC-R5 lolos. Test matrix permission tersedia dan otomatis gagal jika ada endpoint admin baru yang belum terdaftar. |
| **3** | API Artikel, Media & Renderer | CRUD posts + publish/schedule/trash/revisi/redirect, taksonomi, renderer server TipTap→HTML + sanitasi, pipeline media (tus, magic bytes, HEIC, webp, varian, EXIF strip, blurhash), worker pg-boss. | Uji payload XSS lolos (AC-E4). Upload HEIC iPhone menghasilkan webp tanpa GPS. |
| **4** | Editor & Post Settings | UI editor lengkap §3.1 (toolbar, bubble menu, slash command, tabel, callout, code block, media/embed resizable), auto-save + IndexedDB + 409, panel revisi, Post Settings Sidebar §3.2, Media Library. | AC-E1 s.d. AC-E3 lolos. E2E menulis-hingga-publish hijau. |
| **5** | Preview & Impor Notion | Preview 5 mode + share link, pipeline impor Notion lengkap + laporan + fixture test. | AC-P1, AC-N1, AC-N2 lolos. |
| **6** | Halaman Publik, SEO & Komentar | Indeks, artikel, kategori/tag/seri, search, TOC, progress bar, share, related posts, sitemap/RSS/robots/JSON-LD/OG image, komentar + moderasi + Turnstile, revalidasi + purge Cloudflare, endpoint `/api/public/posts`. | Lighthouse & axe sesuai target. Publish artikel langsung terlihat di edge dalam < 1 menit. |
| **7** | Produksi: Tunnel, Backup & Integrasi Portofolio | `cloudflared` + checklist §9.2, Cloudflare Access, backup restic 3-2-1 + `restore-test.sh` + `docs/RESTORE.md`, Uptime Kuma, GitHub Action + section "Tulisan Terbaru" di repo portofolio (dengan fallback JSON). | Uji restore penuh berhasil. Portofolio tetap tampil normal saat container blog dimatikan. |

---

## 13. Panduan Eksekusi dengan Codex AI

1. Simpan dokumen ini sebagai `PRD.md` di root repo blog baru. Buat juga `AGENTS.md` berisi: perintah (`npm run dev/test/lint/typecheck`), konvensi (TypeScript strict, Zod di setiap boundary, logika bisnis di `src/server/services`, bukan di route), aturan "jangan ubah migrasi yang sudah di-merge, buat migrasi baru", dan DoD §12.
2. Kerjakan **satu fase per sesi/PR**. Contoh prompt:
   > "Baca `PRD.md` dan `AGENTS.md`. Kerjakan **Fase 1** saja sesuai §12 dan §4. Jangan mulai fase lain. Sertakan test. Akhiri dengan ringkasan file yang diubah dan cara verifikasi manual."
3. Mulai dari **Fase 1 & 2**. Jadikan test `403 Forbidden` untuk `post:delete` (AC-R1) dan test matrix permission sebagai gerbang wajib sebelum lanjut ke Fase 3.
4. Setelah setiap fase: review PR, jalankan stack lokal, centang DoD, lalu catat keputusan penting di `docs/ADR/` (misalnya ADR-001 "Session DB vs JWT").
5. Jika implementasi menyimpang dari PRD, perbarui PRD di PR yang sama agar dokumen tetap menjadi sumber kebenaran.

---

## 14. Keputusan Final v2.0

1. **Portofolio.** Portofolio tetap statis di GitHub Pages. Bagian “Tulisan Terbaru” menggunakan vanilla JavaScript dengan fallback JSON sesuai §3.10.
2. **SMTP.** SMTP bersifat opsional. Jika SMTP belum dikonfigurasi, tautan undangan dan reset password ditampilkan di UI admin untuk disalin manual. Notifikasi email untuk komentar pending dikirim hanya jika SMTP dikonfigurasi.
3. **Komentar.** Gunakan sistem komentar bawaan blog dengan moderasi dan anti-spam sesuai §3.7.
4. **URL artikel EN.** Artikel ID dan EN sama-sama menggunakan `/p/[permalink]`. Bahasa ditentukan per artikel dan pasangan terjemahan ditandai dengan `hreflang`.
5. **Acuan kapasitas minimum server rumah.** Gunakan 2 vCPU, RAM 4 GB, dan SSD minimal 64 GB di luar kapasitas penyimpanan media.
6. **Analitik.** Umami self-hosted bersifat opsional mulai Fase 7.


## 15. Pembaruan Blog Publik dan Dashboard

- Pembaca dapat memberi satu reaksi per artikel, mengganti pilihan, atau membatalkannya. Kunjungan dan reaksi disimpan melalui endpoint terpisah agar cache dokumen publik tetap bisa dipakai.
- Feedback dan pengajuan iklan masuk ke inbox masing-masing. Keduanya berbagi kuota tiga kiriman per hari WIB dan cooldown 30 detik. Atur SMTP, Telegram, dan WhatsApp dari Pengaturan untuk pengiriman melalui layanan tersebut. Bila aplikasi membuka draft email atau WhatsApp, status berubah saat admin memilih untuk membuka draft.
- Sketsa menyimpan dimensi, objek, gambar, dan atribut gambar hasil ekspor agar bisa diedit ulang. URL gambar memakai izin CORS dari sumber gambar.
- Pengguna dapat menerima preset peran, izin granular, kebijakan 2FA, dan batas sesi. Tester menggunakan tautan aktivasi sekali pakai dengan alamat `.test`. Simulasi menampilkan izin efektif tanpa berpindah akun. Akses audit tetap khusus Super Admin.
- Verifikasi manual mencakup mengganti grafik dan memilih periode, mengubah atau menghapus reaksi, memberi feedback dan pengajuan iklan, membuka detail lewat lonceng, menyiapkan banner dari pengajuan, serta menyisipkan dan membuka ulang sketsa berukuran kustom.

- Tampilan publik memakai varian token Ocean Blue di kedua tema dan font Geist lokal. Beranda memakai hero berpola jaringan, arsip menggabungkan pencarian dengan filter dan urutan, dan Mau Iklan memakai kartu slot dengan ukuran serta posisi dari konfigurasi. Verifikasi manual dalam ID dan EN mencakup navigasi dan pencarian di ponsel, filter dan urutan arsip, fokus keyboard, formulir feedback dan slot iklan, serta artikel dengan callout, wikilink, kode, tabel, daftar isi, reaksi, dan komentar.


### Pembaruan autentikasi dan dashboard

- Registrasi memakai kata sandi dan konfirmasi. Akun aktif dibuat sesudah persetujuan Super Admin. OTP email, WhatsApp, dan Telegram berbagi challenge lima menit, batas percobaan dan pengiriman, serta audit.
- Super Admin mengatur dan menguji kanal OTP. Rahasia dienkripsi, dan mode Sandbox OTP hanya untuk lingkungan pengujian tertutup.
- Pengajuan iklan menerima satu hingga empat posisi. Dashboard dan notifikasi menampilkan posisi beserta data lama yang dibackfill.
- Artikel, notifikasi, serta detail Stats memakai pagination pada query. Notifikasi mempertahankan status baca dan sembunyi per akun. Stats mendukung CSV berfilter dan grafik aktivitas serta komposisi kategori.
- Pustaka Media menyediakan jumlah dan ukuran per tipe, pratinjau dengan navigasi keyboard, alt text, dan salin Markdown.
