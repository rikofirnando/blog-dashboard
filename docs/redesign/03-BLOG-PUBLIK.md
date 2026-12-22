# Spesifikasi Blog Publik

Memakai token, tipografi, dan komponen dari `01-FONDASI-DESAIN.md` agar serasi dengan dashboard. Disusun tanpa screenshot blog publik, jadi audit kode halamannya dulu dan jangan menghapus fitur yang sudah ada. `/latihan` tidak disentuh.

## Karakter

Majalah teknologi yang nyaman dibaca lama. Mode terang memakai latar, header, footer, dan blok pembuka putih atau sangat muda dengan teks gelap. Navy hanya untuk mode gelap; biru untuk tautan. Judul Plus Jakarta Sans, isi Source Serif 4.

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
[ Daftar isi (sticky) ] [ Isi, maks 70ch ] [ rel / iklan ]
```

- Isi 18px, line-height 1.75, jarak heading jelas, tautan bergaris bawah.
- Daftar isi dengan penanda posisi; di mobile menjadi drawer. Bar progres baca tipis.
- Blok kode: syntax highlight (Shiki, cek yang sudah dipakai), nama bahasa, tombol salin, scroll horizontal, kontras benar di light/dark.
- Callout, tabel yang bisa digeser, gambar bisa diperbesar, anchor heading.
- Bawah artikel: reaksi, bagikan/salin tautan, artikel seri sebelumnya/berikutnya, artikel terkait, komentar berutas dengan state kirim/menunggu moderasi.
- Iklan tidak boleh menyebabkan layout shift atau menutupi teks; hormati pengaturan posisi yang ada.

## Lainnya

Halaman unduhan, interview, feedback, pengajuan iklan, tentang, dan 404 mengikuti sistem yang sama. Pertahankan metadata SEO, sitemap, RSS, dan URL.
