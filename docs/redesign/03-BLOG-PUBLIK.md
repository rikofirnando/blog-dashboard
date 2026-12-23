# Spesifikasi Blog Publik

Memakai token, tipografi, dan komponen dari `01-FONDASI-DESAIN.md` agar serasi dengan dashboard. Disusun tanpa screenshot blog publik, jadi audit kode halamannya dulu dan jangan menghapus fitur yang sudah ada. `/latihan` tidak disentuh.

## Karakter

Majalah teknologi yang nyaman dibaca lama. Latar terang dan bersih, navy untuk header/footer atau blok pembuka, biru untuk tautan. Judul Plus Jakarta Sans, isi Source Serif 4.

## Beranda

- Header sticky dengan blur saat di-scroll: logo, navigasi, cari (`Ctrl K`), tema.
- Pembuka: satu artikel Featured besar + dua artikel lain, bukan hero slogan.
- Daftar artikel terbaru berupa baris editorial (sampul, kategori, judul, ringkasan, tanggal, menit baca), bukan grid kartu seragam.
- Rel samping: seri, kategori populer, terpopuler, slot iklan yang sudah ada.
- Artikel tanpa sampul memakai sampul tipografis dari judulnya.

## Daftar, kategori, tag, seri, pencarian

Filter kategori/tag, urutkan, pagination, jumlah hasil, empty state. Seri ditampilkan sebagai urutan bernomor (memang berurutan).

## Detail artikel

```
[ kategori · judul · ringkasan · penulis · tanggal · menit baca ]
[ sampul                                                       ]
[ Daftar isi (sticky) ] [ Isi, lebar fleksibel ] [ rel / iklan ]
```

- Isi 18px, line-height 1.75, jarak heading jelas, tautan bergaris bawah.
- Daftar isi dengan penanda posisi; di mobile menjadi drawer. Bar progres baca tipis.
- Blok kode: syntax highlight (Shiki, cek yang sudah dipakai), nama bahasa, tombol salin, scroll horizontal, kontras benar di light/dark.
- Callout, tabel yang bisa digeser, gambar bisa diperbesar, anchor heading.
- Bawah artikel: reaksi, bagikan/salin tautan, artikel seri sebelumnya/berikutnya, artikel terkait, komentar berutas dengan state kirim/menunggu moderasi.
- Iklan tidak boleh menyebabkan layout shift atau menutupi teks; hormati pengaturan posisi yang ada.

### Fase 2: alignment artikel dan empat slot iklan publik

- Breadcrumb dan grid mengikuti bingkai header: maksimum 1220px pada mobile, 1320px mulai 1024px; gutter luar .75rem/1rem. Padding mengikuti header (.5rem di bawah 400px, .75rem hingga 1023px, .625rem pada 1024–1120px, 1rem di atasnya), termasuk border transparan 1px untuk menyamakan tepi konten.
- TOC 228px mulai 1024px, gap 24px, rail 300px hanya mulai 1280px bila banner/placeholder tersedia. Kolom tengah tanpa batas lebar; rail yang ditutup sesuai batas klik admin langsung melepas kolom ketiga.
- Slot atas/tengah/bawah dibatasi lebar kolom, gambar responsif dengan fit dan tinggi maksimum preset. Placeholder minimal 90px. Label visual iklan dihilangkan; label aksesibel tetap ada.
- Tombol × berada dalam sudut gambar/kartu, terlihat saat hover/fokus atau samar pada perangkat sentuh. Klik penutup tidak membuka tautan atau mencatat klik iklan; jeda penutup bertahan saat slot dimuat ulang.
- Verifikasi manual: artikel panjang WAHubAutomation pada 1440px dan 1280px, Light/Dark, rail ON/OFF/ditutup; pastikan alignment serta konten melebar. Ulangi pada 375px dan 1024–1279px untuk satu/dua kolom tanpa rail atau scroll halaman horizontal. Uji hover, Tab, sentuhan, batas klik dan jeda admin pada keempat slot.

## Lainnya

Halaman unduhan, interview, feedback, pengajuan iklan, tentang, dan 404 mengikuti sistem yang sama. Pertahankan metadata SEO, sitemap, RSS, dan URL.
