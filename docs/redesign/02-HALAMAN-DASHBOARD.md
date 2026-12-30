# Spesifikasi per Halaman Dashboard

Dipakai bersama `01-FONDASI-DESAIN.md`. Baca hanya bagian halaman yang sedang dikerjakan.

Cara membaca tiap halaman:
- **Wajib ada:** inventaris dari screenshot. Boleh dipindah atau digabung, tidak boleh hilang. Kalau di kode ada aksi lain yang tidak tercantum, pertahankan juga.
- **Susunan / perilaku:** hasil yang diinginkan.
- **[BACKEND]:** usulkan saja. Hal yang ternyata belum didukung data atau API diperlakukan sama.
- **Cek manual:** masukkan ke laporan untuk saya uji.

Semua judul halaman yang sekarang punya ikon info (i) tetap mempertahankannya.

---

## Dashboard

**Tujuan:** dalam 5 detik tahu apa yang perlu ditangani, apa yang akan terbit, dan bagaimana performa blog.

**Masalah:** kartu sama besar tanpa prioritas, banyak angka 0, backup kosong tidak menonjol.

**Wajib ada:** tanggal dan sapaan, ringkasan jadwal; Tulis Artikel, Unggah Media, Lihat Blog Publik; angka Draf, Terjadwal, Terbit, Arsip, Total Views, Feedback Baru, Pengajuan Iklan, Pending Approval User, Komentar Menunggu; Draf Terakhir dengan Edit; Jadwal Publikasi dengan Jadwalkan Artikel; Artikel Terpopuler (views, reaksi); Ruang Kosong Media, Backup Terakhir, Pemeriksaan Backup Terakhir.

```
[ Sapaan · tanggal            [Tulis artikel] [Unggah media] [Lihat blog ↗] ]
[ Perlu tindakan                                                             ]
[ Total views ] [ Terbit ] [ Draf ] [ Terjadwal ] [ Arsip ]
[ Jalur Terbit (8/12)                         ] [ Jadwal berikutnya (4/12)   ]
[ Artikel terpopuler (8/12)                   ] [ Kategori: donut (4/12)     ]
[ Draf terakhir (6/12)                        ] [ Aktivitas terbaru (6/12)   ]
[ Status sistem: ruang media · backup · pemeriksaan backup                   ]
```

- **Sapaan:** satu baris ringkas, tinggi secukupnya, gradasi biru tipis.
- **Perlu tindakan:** baris chip untuk Komentar Menunggu, Feedback Baru, Pengajuan Iklan, Pending Approval, jadwal gagal, dan backup belum pernah tercatat. Hanya yang > 0, masing-masing bertaut ke daftarnya. Kalau tidak ada: "Tidak ada yang perlu ditangani". Keempat angka pertama tetap terlihat walau 0 sebagai teks kecil di bawahnya.
- **KPI:** klik membuka daftar terfilter. Sparkline hanya kalau ada histori.
- **Jalur Terbit:** kalender panas 6 bulan (mobile 3 bulan). Intensitas = jumlah artikel terbit per hari, slot mendatang bergaris putus. Hover/fokus menampilkan tanggal dan jumlah; klik membuka daftar artikel hari itu atau form jadwal. Sertakan legend "sedikit ke banyak".
- **Jadwal berikutnya:** maksimal 5 slot (artikel, waktu WIB, rule) + Jadwalkan Artikel.
- **Terpopuler:** bar horizontal 5 teratas, judul terbaca, views di ujung bar, reaksi sebagai teks.
- **Kategori:** donut 5 teratas + "Lainnya", total di tengah.
- **Aktivitas:** 5 entri audit dengan label terbaca. Tampilkan hanya untuk role yang boleh melihat Audit.
- **Status sistem:** "Belum ada catatan" memakai gaya peringatan. Angka media adalah **ruang kosong**; bar terpakai hanya kalau total kapasitas tersedia.

**Kosong:** blog tanpa artikel menampilkan ajakan menulis artikel pertama, bukan chart kosong.

**Cek manual:** angka sama dengan sebelum redesign; tiap chip membuka daftar yang benar.

## Statistik

**Wajib ada:** filter Tahun, Bulan, Status Artikel; Bulan Ini, Tahun Ini, Semua Waktu; Export CSV; KPI Total Views, Total Pembaca, Total Postingan, Rata-rata Posting/Bulan, Tanggal Paling Produktif; chart Bar, Line, Area, Donut/Pie, Heatmap dengan pilihan Metrik; tabel Detail Artikel (Judul, Tanggal, Jam tayang, Kategori, Status, Views, Pembaca, Buka artikel/Buka editor), Cari, Urutkan.

```
[ Rentang tanggal ▾ ] [ Status ▾ ]                              [Export CSV]
[ Views ] [ Pembaca ] [ Artikel ] [ Rata-rata/bulan ] [ Hari paling produktif ]
[ Tren: Metrik ▾   (Area | Line | Bar)                                        ]
[ Komposisi: donut (5/12)           ] [ Kalender aktivitas: heatmap (7/12)    ]
[ 10 artikel teratas: bar horizontal                                          ]
[ Detail artikel: tabel                                                       ]
```

- Tahun, Bulan, dan tombol cepat digabung ke date range picker dengan preset yang sama. Parameter yang dikirim ke API tetap seperti sekarang; kalau API hanya mendukung tahun/bulan, pertahankan select dan jangan mengaku mendukung rentang bebas **[BACKEND]**.
- Semua panel dan Export CSV mengikuti filter yang sama.
- Hari paling produktif ditulis "11 Des 2026" + "7 artikel".
- Granularitas tren mengikuti §5 di file 01.
- Kalau data hanya satu periode, tampilkan angka dan penjelasan, bukan satu batang raksasa.
- Tabel: pagination dan sort; semua header rata tengah, isi Judul/Kategori rata kiri, isi lain termasuk angka dan bar Views rata tengah. Aksi memakai ikon berlabel Buka artikel atau Buka editor.
- Perbandingan periode sebelumnya hanya kalau datanya ada.

**Cek manual:** ganti filter, cocokkan KPI, chart, tabel, dan isi CSV.

## Artikel

**Wajib ada:** cari judul/permalink, toggle daftar/grid, Filter, Sort, Trash, Tulis artikel; pilih, Jadwalkan Terpilih, Hapus Terpilih, Hapus Semua, jumlah item; kolom Artikel, Status, Kategori, Penulis, Bahasa, Views, Pembaca, Diubah; aksi Lihat, Edit, Jadwalkan, Hapus.

```
Artikel                                                        [+ Tulis artikel]
[Semua 17] [Terbit 13] [Terjadwal 0] [Draf 3] [Arsip 1] [Sampah 0]
[Cari…          ] [Filter] [Urutkan] [Kolom] [≡ | ▦] [⋯]
[tabel]
[1–17 dari 17]                                                  [25 per halaman]
```

- Baris: thumbnail 4:3 (placeholder bila tanpa sampul), judul bertaut ke editor, slug kecil di bawahnya.
- Filter: kategori (combobox), tag, bahasa, penulis, rentang tanggal; hanya yang didukung data.
- Aksi: Edit terlihat; `⋯` berisi Lihat, Jadwalkan, Arsipkan (bila ada), Hapus. Untuk draf, "Lihat" berarti pratinjau mengikuti perilaku sekarang.
- "Hapus semua" di bilah aksi, di samping "Hapus terpilih", dengan konfirmasi tingkat massal. Jelaskan apakah masuk Sampah atau permanen sesuai kode.
- Grid: sampul, judul, status, kategori, views, tanggal, menu aksi.
- Keenam tab selalu menampilkan jumlah sesuai cakupan akses, termasuk nol, terlepas dari filter daftar. Semua tidak mencakup Sampah.
- Sampah: tab status menjadi navigasi kembali. Bilah kiri berisi Pulihkan terpilih, Hapus terpilih, dan Hapus semua; jumlah hasil di kanan. Hapus semua mencakup seluruh Sampah yang dapat diakses, termasuk di luar filter aktif, dan memerlukan konfirmasi.
- Duplikat, ubah kategori massal **[BACKEND]**.

**Kosong:** bedakan "belum ada artikel" dan "tidak ada yang cocok dengan filter".

**Cek manual:** jumlah per tab, cari, filter, sort, pilih massal, hapus lalu pulihkan.

## Tulis / edit artikel

**Halaman paling berisiko.** Jangan mengganti editor, format simpan, atau sanitasi. Buka artikel lama, pastikan secara kode tidak ada transformasi konten saat memuat.

**Wajib ada:** status draf, judul, Terbitkan, simpan, pratinjau, bantuan (?), tombol ikon dokumen (cek fungsinya di kode); mode Compose, Markdown, HTML; seluruh tombol toolbar; penghitung kata, karakter, baris, menit baca; pengaturan: permalink otomatis/kustom, kategori + Kelola kategori, tag (0/10), seri, waktu terbit, bahasa, sampul (unggah dan pilih dari media), judul SEO, deskripsi meta, URL kanonis, noindex, komentar, Featured.

```
[← Artikel  Draf · status simpan          [Pratinjau] [Simpan draf] [Terbitkan ▾]]  sticky
[ Judul besar                                  ] [ Pengaturan artikel       « ]
[ Toolbar (sticky)                 mode: ▢▢▢   ] [ ▾ Publikasi                ]
[                                              ] [ ▸ Organisasi               ]
[ Area tulis ±760px di tengah                  ] [ ▸ Sampul                   ]
[                                              ] [ ▸ SEO                      ]
[ kata · karakter · baris · menit baca         ] [ ▸ Lainnya                  ]
```

- **Terbitkan ▾:** Terbitkan sekarang, Jadwalkan.
- **Toolbar:** kelompok Riwayat, Gaya teks, Paragraf, Daftar, Sisipkan. Di layar sempit, kelebihan masuk menu `⋯`. Tooltip berisi nama dan shortcut.
- **Publikasi:** permalink, waktu terbit (date time picker WIB), bahasa. Peringatkan bila mengubah permalink artikel yang sudah terbit.
- **Organisasi:** kategori combobox (kosong = Uncategorized, seperti sekarang), tag chip, seri.
- **Sampul:** dropzone, pratinjau, ganti, hapus.
- **SEO:** penghitung deskripsi 120–160 (peringatan, bukan blokir), pratinjau hasil pencarian.
- **Riwayat revisi:** tombol berikon Pulihkan Revisi berada di footer dan tetap meminta konfirmasi.
- **Daftar periksa sebelum terbit:** dibangun dari syarat publikasi yang sudah ada di kode, dengan tautan ke field yang kurang. Jangan menambah syarat baru.
- Panel bisa disembunyikan, ada mode fokus. Mobile: pengaturan jadi sheet, bar aksi tetap terlihat.
- Peringatan saat keluar dengan perubahan belum tersimpan. Autosave hanya bila sudah ada **[BACKEND]**.

**Cek manual:** buka artikel lama, simpan tanpa mengubah, bandingkan tampilan publik; coba tiap mode, sisip media, jadwalkan.

## Notifikasi

**Wajib ada:** cari, filter, Tandai Semua Dibaca, Hapus yang Sudah Dibaca, Tandai dibaca per item; jenis artikel terbit otomatis, pendaftaran, feedback, komentar baru, komentar menunggu moderasi.

- Tab geser berikon: Semua, Belum dibaca (dengan hitungan), Komentar, Feedback, Keamanan & Audit, Publikasi, Pendaftaran, Pengajuan iklan. Tombol info di judul menjelaskan fungsi halaman.
- Toolbar: pencarian berikon dan tiga kontrol surface setinggi 40 px. Halaman juga bisa dibuka dari `/dashboard/notifikasi`.
- Filter menggabungkan urutan Terbaru/Terlama dan rentang Semua waktu/7/14/30 hari, diterapkan sebelum pagination. Grup Hari ini, Kemarin, 7 hari terakhir, dan Lebih lama mengikuti urutan pilihan.
- Baris ringkas: ikon jenis, judul, pelaku dan cuplikan, waktu relatif, titik belum dibaca.
- Klik membuka sumber dan menandai dibaca. Sumber yang sudah dihapus menampilkan pesan, bukan halaman error.
- Teks status mengikuti kondisi terkini bila datanya tersedia: komentar yang sudah disetujui tidak tampil "menunggu moderasi" **[BACKEND bila perlu]**.
- "Hapus yang sudah dibaca" di `⋯` dengan jumlah di konfirmasi.
- Popover menampilkan maksimal lima notifikasi terbaru tanpa scroll internal, dengan aksi baca per baris, baca semua, dan tautan Lihat semua.
- Badge sidebar, topbar, dan kedua daftar berubah bersamaan. Status baca dikembalikan bila penyimpanan gagal.

**Cek manual:** tandai satu dan semua, lalu cek ketiga badge.

## Komentar

**Masalah:** pengaturan panjang menutupi daftar moderasi.

**Wajib ada:** KPI Total, Menunggu, Disetujui, Ditolak/Spam; tab Semua, Menunggu, Disetujui, Disembunyikan, Ditolak, Spam; massal Setujui, Tolak, Tampilkan, Sembunyikan, Hapus; Reload; kolom Nama, Email, Komentar (jumlah balasan), Postingan, Waktu, Status; aksi setujui, tolak, sembunyikan, balas, hapus. Semua pengaturan berikut beserta nilai tersimpannya:
- Alur: mode komentar, wajib email, izinkan anonim, balasan bertingkat, kedalaman maksimal, tutup otomatis.
- Keamanan: cooldown, maksimal per jam, jeda duplikat, anti-bot.
- Filter: kebijakan tautan, minimal/maksimal karakter, blokir huruf kapital, tindakan saat kena filter, kata terlarang, domain email sekali pakai.
- Simpan Pengaturan, Reset Default.

Susunan:
- Tab halaman **Moderasi** (default) dan **Pengaturan**.
- Moderasi: KPI ringkas yang berfungsi sebagai filter, tab status, cari, tabel. Menunggu muncul paling atas.
- Drawer: isi komentar, info penulis, dan tautan artikel; aksi Balas membuka composer di bawah baris komentar induk.
- Baris: Waktu Posting, Status, dan Aksi rata tengah. Setujui, Tolak, Sembunyikan/Tampilkan, Balas, dan Hapus tetap di slot yang sama; tombol Balas nonaktif menjelaskan alasannya.
- Composer: hanya satu baris aktif, dengan fokus ke pesan, penghitung karakter, Ctrl/⌘+Enter untuk kirim, dan Esc untuk batal. Galat tidak menghapus draf.
- Pengaturan: dropdown memakai varian surface 40px dan input angka sejajar; daftar kata dan domain terlipat, bisa dicari, menampilkan jumlah. Tambah dengan Enter, hapus lewat chip. Sticky save bar; Reset dengan konfirmasi.

**Cek manual:** ubah status, balas, simpan pengaturan, muat ulang.

## Feedback

**Wajib ada:** jumlah baru, filter Status, nama, email, kategori, isi, waktu, Balas via Email, Ubah status.

- Inbox dua kolom: daftar (nama, kategori, cuplikan, waktu, status) dan detail. Mobile: daftar lalu drawer.
- Item pertama yang baru terpilih, tanpa otomatis mengubah statusnya.
- Tambah cari dan filter kategori bila datanya mendukung.
- Modal Balas via Email memakai tombol Batal dan Kirim balasan yang sama dengan composer komentar.
- Catatan internal **[BACKEND]**.

**Cek manual:** ubah status, pastikan badge sidebar ikut berubah.

## Interview

**Wajib ada:** Tambah item, Lihat halaman, cari, filter Status/Kategori/Level; metadata item; Edit, Terbitkan, Unggulan, urutan, Duplikat, Hapus.

- Baris: pegangan seret, pertanyaan sebagai judul, badge level, kategori, status, bintang unggulan. Metadata mentah diberi label.
- Seret untuk mengurutkan memakai endpoint urutan yang ada; sediakan juga naik/turun untuk keyboard. Kalau nilai urutan tidak bisa dipetakan aman, pertahankan input angka.
- Urut ulang dinonaktifkan saat filter aktif, dengan penjelasan.
- Kolom Aksi: ikon Edit, Terbitkan/Tarik ke draf, Unggulan, lalu `⋯`. Baris bisa dibuka untuk melihat jawaban.
- Menu `⋯` memuat Duplikat, Atur urutan (beserta nilai saat ini), Lihat untuk item terbit, dan Hapus. Urutan diedit di dialog terpisah; Hapus meminta konfirmasi.

**Cek manual:** buka menu di desktop dan mobile; uji navigasi panah dan Esc, simpan urutan dengan Enter, muat ulang dan cek urutan publik, lalu batalkan konfirmasi hapus.

## Unduhan

**Wajib ada:** Tambah item, Lihat halaman, cari judul/slug, filter Status dan Kategori, semua field dan aksi item di kode.

- Tabel: judul + slug, kategori, status, diubah, aksi. Kolom lain (versi, ukuran, jumlah unduhan) hanya kalau datanya ada.
- Tambah/edit memakai header dan footer tetap, dengan area field yang bisa digulir. Ikon dan Status memakai `SingleSelect` surface; preview dan simpan tetap memakai alur yang ada.
- Screenshot kosong, jadi baca kode untuk bentuk item.
- Kosong: jelaskan gunanya halaman ini + Tambah item.

**Cek manual:** di tema terang dan gelap, buka modal pada desktop dan ponsel. Pilih Ikon dan Status tanpa menutup dialog, gulir field sambil memastikan footer tetap terlihat, lalu uji pratinjau, simpan, terbitkan, dan cek halaman publik.

## Scheduler

**Masalah:** 18 template nonaktif menenggelamkan satu aturan aktif, dan namanya sama ("Scheduler 1").

**Wajib ada:** Tambah rule; keterangan WIB; status webhook; kolom Nama, Frekuensi, Hari, Waktu, Target, Status; aksi ikon kalender (cek fungsinya), edit, hapus; Antrean dengan Segarkan, kolom Artikel, Rule, Waktu, Status, Catatan.

- Tab: **Aturan saya** (default), **Antrean**, **Kalender**, **Template**.
- Aturan: kartu dengan saklar aktif (bila toggle didukung), frekuensi, chip hari dan jam, target, jadwal berikutnya.
- Template: daftar ringkas, dikelompokkan Harian, Mingguan, Bulanan, dengan "Gunakan template" dan edit. Jangan mengubah nama data.
- Form rule: frekuensi, pemilih hari, daftar jam yang bisa ditambah, pratinjau 5 jadwal berikutnya (hitung dengan logika yang sama seperti server).
- Antrean: Gagal tampil paling atas dengan alasan, "Buka artikel", "Jadwalkan ulang". Alasan rinci per syarat **[BACKEND]** bila catatan hanya umum.
- Kalender: bulanan, klik tanggal melihat isi. Seret untuk jadwal ulang **[BACKEND]**.

**Cek manual:** buat rule, cek jadwal berikutnya, jadwalkan satu artikel, cek antrean.

## Iklan

**Wajib ada:** tab Banner dan Pengajuan (jumlah baru); KPI Banner Aktif, Tayangan, Klik, CTR; tampilkan semua iklan, posisi Atas/Tengah/Bawah/Kanan, teks "Ruang Iklan Tersedia" per posisi, setelah paragraf ke-, minimal paragraf, batas per sesi, jumlah klik tutup, jeda antar klik; interval slideshow, mode rotasi, efek transisi, jeda saat hover; Simpan pengaturan; tabel Pengiklan, Posisi/urutan, Mulai, Berakhir, Status, Views, Clicks, CTR; edit, reset statistik, hapus, Segarkan statistik, Tambah banner.

- Tab: **Banner** (default), **Pengajuan**, **Pengaturan slot**.
- Banner: KPI, lalu daftar dengan pratinjau sesuai rasio asli, posisi, periode, sisa hari, performa. CTR dengan tayangan < 100 diberi catatan "data masih sedikit".
- Header Banner menempatkan Segarkan statistik dan Tambah banner di kanan. Bilah aksi memakai kotak yang sama dengan Artikel: Matikan terpilih, Matikan semua, Hapus terpilih, Hapus semua, dan Tong Sampah di kiri; jumlah pilihan di kanan.
- Aksi per baris: switch pengaturan tayang, Edit, Reset statistik, dan Hapus. Badge tetap menunjukkan status efektif (termasuk Terjadwal dan Kedaluwarsa). Draf dapat diatur lewat Edit. Jika perubahan switch gagal, posisi switch dan badge dikembalikan.
- Form: dropzone, rasio per posisi (ambil dari kode), date time picker, pratinjau pada posisi.
- Pengaturan slot: diagram kerangka artikel dengan empat posisi yang bisa diklik, di samping field.
- Di bawah field jumlah klik beri saran bahwa 1 klik lebih nyaman; nilai tidak diubah.
- Pengajuan: daftar + drawer dengan aksi yang ada.

**Cek manual:** tambah banner per posisi, cek di artikel publik, reset statistik.

## Import

**Wajib ada:** tab Notion dan Markdown/Obsidian; dropzone; batas format dan ukuran per tab; Impor Semua (n file); riwayat dengan Hapus Terpilih, Hapus Semua, kolom Waktu, Sumber, File, Berhasil, Gagal, Status, Aksi.

- Stepper sederhana: Unggah, Periksa, Hasil. Langkah Periksa menampilkan nama dan ukuran file yang dipilih; pratinjau isi **[BACKEND]**.
- Validasi tipe dan ukuran di browser sebagai tambahan, validasi server tetap.
- Hasil: berhasil dan gagal beserta alasan yang tersedia.
- Tulis jelas bahwa menghapus riwayat tidak menghapus artikel, kalau memang begitu di kode.

**Cek manual:** impor satu file valid dan satu yang tidak valid.

## Export

**Wajib ada:** cari, Status, Kategori, Cari; format file (semua opsi yang ada); Export Terpilih (n), Export Semua; kolom Artikel, Status, Kategori, Bahasa, Diubah.

- Filter satu baris, kategori combobox.
- Format sebagai segmented control atau kartu bila lebih dari satu.
- Bulk bar "Export N artikel". Beri tahu apakah "Export semua" mengikuti filter, sesuai kode.
- Progres dan toast selesai.

**Cek manual:** export terpilih dan semua, buka filenya.

## Media

**Wajib ada:** tab Semua, Gambar, Sampul, Video, Dokumen, Audio, Sampah; cari, toggle daftar/grid, Fit/Cover, Filter, Sort, Unggah Media; Pilih Semua, Hapus Terpilih, Hapus Semua; per item Lihat, Salin, Kode embed, Hapus; Buka/Unduh dokumen; pemutar video dan audio.

- Satu koleksi dengan tab: Semua, Gambar, Sampul, Video, Dokumen, Audio, Sampah. Tidak ada tabel berulang atau section kosong.
- Grid default: rasio 4:3, `object-fit: contain` berlatar netral supaya banner lebar utuh. Aksi muncul saat hover atau fokus, selalu terlihat di perangkat sentuh.
- Tabel: kolom detail menyesuaikan tab (dimensi, halaman, durasi). Format ukuran konsisten.
- Unggah: seret ke mana saja di halaman, progres per file, coba lagi per file. Info format file tertutup saat dialog dibuka; tampil saat ikon disorot atau diaktifkan.
- Drawer: pratinjau besar, metadata, aksi.
- PDF siap langsung terbuka di penampil browser: dokumen di kiri dan detail yang dapat digulir di kanan pada desktop, bertumpuk pada layar sempit. Jika penampil inline tidak tersedia, gunakan Buka dokumen atau Unduh.
- Bilah seleksi Pustaka dan Sampah memakai kotak luar yang sama dengan Artikel, termasuk saat belum ada pilihan.
- Pada Grid dan List, kontrol pilih, Pulihkan (khusus Sampah), Hapus terpilih dan Hapus semua berada dalam grup kiri; jumlah hasil di kanan. Hapus semua tetap terlihat tetapi nonaktif jika kosong atau sedang diproses.
- Sebelum hapus, peringatkan bahwa file mungkin dipakai artikel.
- Alt text, "dipakai di", deteksi duplikat **[BACKEND]**.

**Cek manual:** buka PDF beberapa halaman dan gulir, pindah PDF dengan Sebelumnya/Berikutnya, dan coba Buka dokumen serta Unduh. Cek bilah seleksi sebelum/sesudah mencentang di Pustaka dan Sampah; unggah tiap tipe, salin URL/embed, hapus lalu pulihkan.

## Taksonomi

**Wajib ada:** tab Kategori, Tag, Seri; Filter, Sort, Tambah; pilih, Hapus Terpilih, Hapus Semua; Nama, Slug, Deskripsi, Jumlah Artikel; Lihat, Edit, Hapus; navigasi halaman.

- Tambah **cari nama/slug** (103 kategori) dan pagination bernomor. Pencarian harus mencakup semua data, bukan hanya halaman yang tampil **[BACKEND bila API belum mendukung]**.
- Kolom "No." dibuang. Deskripsi maksimal 2 baris.
- Jumlah artikel bertaut ke daftar terfilter. Filter "Belum dipakai".
- Kategori, Tag, dan Seri memakai kotak bilah aksi yang sama dengan Artikel: Hapus terpilih dan Hapus semua di kiri, jumlah hasil di kanan. Pemilihan tetap melalui checkbox tabel.
- Drawer tambah/edit, slug otomatis. Peringatkan bila mengubah slug yang sudah dipakai.
- Hapus: sebutkan jumlah artikel terdampak dan akibatnya sesuai kode.
- Gabungkan kategori **[BACKEND]**.

**Cek manual:** cari, tambah, edit, hapus kategori yang punya artikel.

## Pengaturan

**Wajib ada:**
- Identitas: judul situs, deskripsi, portofolio, tentang; tautan LinkedIn, GitHub, X, Instagram, Threads, YouTube, Telegram, Website, email publik; Simpan.
- SMTP: host, port, TLS langsung, pengirim, nama pengguna, kata sandi, petunjuk, email uji; Simpan, Uji Koneksi, Kirim Email Uji.
- WhatsApp Gateway: provider, URL, session, API key, petunjuk, nomor uji; Simpan, Kirim Pesan Uji.
- Telegram OTP: token bot, petunjuk, chat ID uji; Simpan, Uji Token, Kirim Pesan Uji.
- Sandbox OTP + Simpan sandbox.
- Lab: aktifkan lab, endpoint performa, Simpan, Reset global data latihan.
- Notifikasi: email admin; Telegram ID chat dan token; WhatsApp Cloud API nomor admin, Phone Number ID, template, access token; Simpan notifikasi.
- Info layanan (SMTP, embed).

Susunan:
- Sub-navigasi kiri (mobile: tab geser): Identitas, Kanal OTP, Notifikasi admin, Lab latihan, Layanan. Tautan profil di dalam Identitas.
- Tiap bagian tetap punya tombol simpan sendiri, dijadikan sticky.
- Kanal OTP sebagai accordion dengan badge status; hasil uji tampil di bawah tombol dengan pesan yang tersanitasi.
- Bedakan "Telegram untuk OTP" dan "Telegram untuk notifikasi".
- Field rahasia mengikuti §4.3 file 01.
- Reset global di "Zona berbahaya". Sandbox diberi peringatan jangan aktif di produksi.

**Cek manual:** simpan tiap bagian, pastikan rahasia lama tidak terhapus.

## Pengguna

**Wajib ada:** KPI Menunggu, Aktif, 2FA aktif, Suspended; tab Permintaan Pendaftaran, Daftar Pengguna Aktif, Aturan Registrasi & Keamanan; kolom Pendaftar (nama, email, telepon), Kontribusi, Info keamanan, Tanggal daftar, Status/role, Tindakan.

- KPI berfungsi sebagai filter. Avatar inisial, badge role dan 2FA.
- Telepon disamarkan di tabel, lengkap di drawer (tampilan saja; kalau perlu disamarkan dari server, **[BACKEND]**).
- Info keamanan di drawer. Aksi mengikuti yang ada di tab aktif, dengan konfirmasi yang menyebut nama.
- Pengguna tidak boleh bisa menghapus atau men-suspend dirinya sendiri bila kode sudah mencegahnya; bila belum, laporkan.

**Cek manual:** setujui/tolak pendaftaran uji, ubah aturan registrasi.

## Audit

**Wajib ada:** Waktu, Aktor, Aksi, Target, Detail, navigasi halaman.

- Filter: rentang tanggal, aktor, jenis aksi, cari; harus berlaku ke seluruh data **[BACKEND bila belum]**.
- Label terbaca dengan kode asli di bawahnya, contoh: `ads.save` Menyimpan iklan, `ads.delete` Menghapus iklan, `ads.reset_stats` Reset statistik iklan, `media.queued` Media diproses, `auth.login` Login, `auth.totp_failed` Kode 2FA salah, `post.created` Artikel dibuat, `post.updated` Artikel diubah, `post.publish` Artikel diterbitkan, `interviews.created` Interview dibuat, `submission.reply` Balasan pengajuan. Kode tak dikenal tampil apa adanya.
- ID dipendekkan + tombol salin. Dikelompokkan per hari. Gagal login diberi penanda.
- Detail di drawer, JSON rapi, nilai sensitif disamarkan.
- Pagination dua arah. Hanya baca: tanpa edit atau hapus.

**Cek manual:** bandingkan beberapa entri dengan tampilan lama.

## Login, registrasi, 404, error

Tidak ada screenshot. Baca kodenya, terapkan token dan komponen yang sama tanpa mengubah alur auth, OTP, TOTP, atau Turnstile. Pertahankan nama field dan atribut autofill. Pesan error tidak boleh membocorkan apakah sebuah akun ada.

**Cek manual:** login, gagal login, 2FA, registrasi.

## Audit Batch 1: SingleSelect

| Area | File | Kontrol yang dimigrasikan |
| --- | --- | --- |
| Statistik & pagination | [stats/panel.tsx](../../src/app/admin/stats/panel.tsx), [ui/list.tsx](../../src/app/admin/ui/list.tsx) | Tahun, Bulan, Status Artikel, Metrik, Urutkan, dan baris per halaman pada tabel yang memakai PageControls. |
| Artikel, media & taksonomi | [posts/page.tsx](../../src/app/admin/posts/page.tsx), [media/library.tsx](../../src/app/admin/media/library.tsx), [data-controls.tsx](../../src/app/admin/data-controls.tsx) | Status, kategori, penulis, bahasa, jenis media, dan pengurutan bersama Artikel, Media, dan Taksonomi. |
| Editor artikel | [sidebar.tsx](../../src/app/admin/posts/editor/sidebar.tsx), [category-combobox.tsx](../../src/app/admin/posts/editor/category-combobox.tsx), [toolbar.tsx](../../src/app/admin/posts/editor/toolbar.tsx), [toolbar-controls.tsx](../../src/app/admin/posts/editor/toolbar-controls.tsx), [rich-editor.tsx](../../src/app/admin/posts/editor/rich-editor.tsx) | Kategori yang bisa dicari, seri, bahasa, komentar, ukuran dan jenis huruf, blok teks, perataan, callout, ukuran video/PDF, dan pintasan keyboard toolbar. |
| Dialog & preview editor | [revisions.tsx](../../src/app/admin/posts/editor/revisions.tsx), [preview-studio.tsx](../../src/app/admin/posts/editor/preview-studio.tsx), [tool-dialog.tsx](../../src/app/admin/posts/editor/tool-dialog.tsx), [publication-picker.tsx](../../src/app/admin/posts/editor/publication-picker.tsx), [paint.tsx](../../src/app/admin/posts/editor/paint.tsx) | Revisi, zoom, bahasa pratinjau, rasio dan ukuran embed, bulan/jam/menit, latar, ukuran/gaya font, dan template kanvas. |
| Operasional | [scheduler/panel.tsx](../../src/app/admin/scheduler/panel.tsx), [ads/panel.tsx](../../src/app/admin/ads/panel.tsx), [export/panel.tsx](../../src/app/admin/export/panel.tsx), [ui/select.tsx](../../src/app/admin/ui/select.tsx), [resource-panel.tsx](../../src/app/admin/resource-panel.tsx) | Frekuensi, target dan format scheduler, artikel terjadwal, pengaturan dan status iklan, status/kategori ekspor, filter dan dropdown formulir Unduhan/Interview. |
| Moderasi & akun | [submission-inbox.tsx](../../src/app/admin/submission-inbox.tsx), [comments/settings.tsx](../../src/app/admin/comments/settings.tsx), [notifications/list.tsx](../../src/app/admin/notifications/list.tsx), [users-panel.tsx](../../src/app/admin/users/users-panel.tsx), [registration-panel.tsx](../../src/app/admin/users/registration-panel.tsx), [otp-panel.tsx](../../src/app/admin/settings/otp-panel.tsx), [edit-modal.tsx](../../src/app/admin/profile/edit-modal.tsx) | Status/kategori Feedback dan Pengajuan, pengaturan komentar, filter Notifikasi, preset peran, status akun, provider CAPTCHA/WhatsApp, dan katalog skill. |
| Publik | [register-form.tsx](../../src/app/(account)/register/register-form.tsx), [resource-list.tsx](../../src/app/(public)/resource-list.tsx), [listing.tsx](../../src/app/(public)/listing.tsx), [author route.tsx](../../src/app/(public)/author/%5Bid%5D/route.tsx), [submission-form.tsx](../../src/app/(public)/submission-form.tsx), [article-audio.js](../../public/article-audio.js), [article-video.js](../../public/article-video.js) | Peran kontribusi, level/progres Interview, urutan arsip, cakupan pencarian penulis, kategori Feedback, dan kecepatan pemutaran. HTML publik tanpa hidrasi mempertahankan elemen native sebagai fallback; [public-shell.js](../../public/public-shell.js) memuat enhancer bersama. |
| Tetap native | [latihan/catalog.tsx](../../src/app/latihan/catalog.tsx), [latihan/checkout.tsx](../../src/app/latihan/checkout.tsx), [latihan/inspector.tsx](../../src/app/latihan/inspector.tsx), [latihan/form-mahasiswa/controls.tsx](../../src/app/latihan/form-mahasiswa/controls.tsx), [ads/panel.tsx](../../src/app/admin/ads/panel.tsx) | Katalog, checkout, inspector, dan combobox mahasiswa mempertahankan DOM dan locator latihan QA. Kategori target iklan tetap native karena mendukung beberapa pilihan. |

Tag editor, menu perintah editor, pilihan radio, menu aksi overflow, dan menu navigasi/akun tidak diubah.

## Batch 2: Tag editor dan transisi tab

- Editor baru/edit memakai pemilih tag yang sama. Pencarian tetap memakai API taksonomi; Enter/koma membuat tag baru, Backspace pada pencarian kosong melepas tag terakhir. Maksimal 10 tag, tanpa duplikat nama. Pilihan tetap tersimpan di draf/autosave; payload menggunakan ID tag lama atau nama tag baru.
- Artikel (termasuk Sampah), Pustaka media, Taksonomi, Scheduler, filter status Moderasi komentar, dan Iklan memakai segmented control kompak di kiri dengan indikator geser. Pada layar sempit, gulir deretan tab secara horizontal.
- Import juga memakai segmented control. Semua tab di tujuh halaman ini memakai ikon dekoratif 16 px dengan stroke 1.8, tanpa menambah atau mengurangi jumlah yang sudah ditampilkan. Tombol mode Moderasi dan Pengaturan mempertahankan variannya.
- Pindah fokus dengan panah kiri/kanan, Home, atau End; aktifkan dengan Enter/Spasi. Tab berbasis URL tetap mengikuti riwayat browser. Sampah media berada setelah Audio, tetap mendukung filter jenis media, dan menampilkan jumlah dari ringkasan Sampah setelah dimuat. Pada grid Sampah artikel, Pilih Semua berada sebelum aksi pulihkan dan hapus.
- Di tabel Artikel dan Sampah, Tayangan serta Pembaca rata tengah; di ketiga tabel Taksonomi, Jumlah artikel rata tengah dan tetap bertaut ke daftar terfilter. Konfirmasi hapus massal menebalkan kata **HAPUS** tanpa mengubah aturan input.
- Cek manual: simpan dan buka kembali artikel dengan banyak tag, lalu lepas semuanya; uji keyboard, klik luar, dan kontras di tema terang/gelap. Pada viewport sempit, pindah tab sambil menggulir baris tab, ubah badge, lalu ulangi dengan reduced motion aktif.

### Batch 2: Dropdown filter koleksi

- Artikel dan Media (termasuk Sampah) memakai trigger `surface`. Menu opsi tetap berada di top layer sebagai anak popover Filter, sehingga memilih opsi tidak menutup panel induk.
- Popover Artikel menampilkan keempat filter dan tombol aksi tanpa scroll internal; batas tinggi hanya berlaku di bawah 520px. Unduhan dan Interview menyamakan tinggi filter dengan pencarian: 40px di desktop, 44px di layar kecil.
- Taksonomi tidak memiliki dropdown di dalam popover Filter. Notifikasi tidak termasuk batch ini.

### Batch 2: Statistik, Feedback, dan Scheduler

- Statistik memakai trigger `surface` untuk Tahun, Bulan, Status Artikel, Metrik, dan Urutkan. Pencarian detail dan pengurutan sama-sama 40 px. Paginasi tetap memakai tautan; Export CSV tetap aksi utama.
- Feedback menyatukan Cari, Kategori, dan Status dalam satu kartu filter. Jumlah hasil dan filter hanya berlaku untuk halaman yang sedang dibuka. Detail menempel di desktop dan tetap dibuka lewat drawer di layar sempit.
- Scheduler memakai trigger `surface` juga untuk hari slot mingguan, format sosial, dan pemilihan artikel. Di form rule, input dan select berukuran 40 px dengan pasangan kolom seimbang; popup tetap berada di top layer dengan DOM di dalam dialog.

### Batch 3: Edit Profil

- Avatar dan unggahan berada dalam satu baris; formulir memakai dua kolom di desktop dan satu kolom di ponsel. Hanya badan dialog yang dapat bergulir, sehingga judul dan tombol aksi tetap terlihat.
- Katalog skill memakai trigger `surface` setinggi 36 px. Menu berada di top layer dengan DOM di dalam dialog, dan membuka ke atas jika tidak cukup ruang di bawah.

### Batch 3: Pintasan editor artikel

- [Registry pintasan](../../src/app/admin/posts/editor/shortcuts.ts) dipakai oleh listener, tooltip, dan panduan `?` (`Ctrl+/`). Simpan tetap menerima `Ctrl+Alt+S`, dengan `Ctrl+S` sebagai alias; publikasi tetap terpisah di `Ctrl+Alt+Enter`.
- Ikon dokumen membuka Daftar artikel. Ikon kanan mengembalikan artikel ke draf. Pintasan aksi mengikuti status tombol dan izin yang sama; pindah ke Trash tetap meminta konfirmasi.
- Preferences memakai `Ctrl+Alt+,`; Compose, Markdown, dan HTML memakai `Ctrl+Alt+7/8/9`. `Ctrl+H` / `⌘H` tetap khusus Cari & Ganti di isi editor atau panel cari. Pintasan pencarian global `Ctrl+K` / `⌘K` tidak diubah.
- Format dan sisipan hanya aktif di Compose. Picker dapat dibuka dari isi artikel; PDF, Paint, preset numbered list, serta jenis dan emoji callout kini tercatat di panduan. Opsi individual tetap dinavigasi dengan keyboard melalui kontrol induknya.

### Batch 2: Tur halaman dan skeleton

- Tombol **Tur halaman ini** berada tepat di kiri lonceng notifikasi. Tur hanya terbuka saat diminta. Registry [dashboardTours](../../src/app/admin/tour/dashboardTours.ts) memakai target `data-tour` pada kontrol nyata dan mencakup seluruh menu serta editor baru/edit. Target yang tidak tampak dilewati; jika semua target hilang, kartu panduan umum tetap dapat ditutup. Saat Interview berubah menjadi Quiz, perbarui route, teks, dan target untuk entri Interview di registry bersama panel koleksi.
- Setiap segmen dashboard memakai [siluet route](../../src/app/admin/ui/dashboard-loading.tsx) yang dibangun dari [primitive bersama](../../src/app/admin/ui/skeleton.tsx). Pustaka media, Daftar Artikel di editor, daftar akun, dan popover notifikasi punya skeleton lokal. Refetch tidak menutup data yang masih cocok dengan filter.
- Cek manual di tema terang dan gelap pada 1280×720 dan 390×844: buka tur Dashboard, Statistik, Artikel, Notifikasi, dan Komentar; uji panah, Enter, Esc, fokus kembali, dan coba ulang. Ulangi dengan tabel kosong atau tab berbeda. Gunakan throttling jaringan pada perpindahan halaman dan tab Media, serta cek reduced motion dan perubahan tata letak saat konten tampil.

### Preview artikel: diagram Mermaid

- Tandai fenced code block dengan `mermaid`. Artikel publik serta preview Desktop, Tablet, dan Mobile menampilkan diagram; Compose tetap bisa mengedit kode. Tab **Kode** dan tombol **Salin** mempertahankan sumber asli. Gunakan panah ASCII `-->` atau `-.->`.
- Diagram mengikuti tema pratinjau. Jika gagal dirender, sumber tetap bisa dibaca dan disalin. Konfigurasi Mermaid dari isi diagram tidak dipakai.
