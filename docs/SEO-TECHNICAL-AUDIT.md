# Daftar PR Manual SEO

Audit 17 Desember 2026. Sampel mencakup seluruh 19 artikel di sitemap produksi pada saat pemeriksaan. Tautan editorial dihitung hanya dari badan artikel ke artikel lain di dalam sampel, termasuk satu alias yang berakhir di artikel kanonis.

| Artikel | Tinjau kolom Meta description di CMS | Tautan editorial masuk | Tautan editorial keluar |
| --- | --- | --- | --- |
| [01-dasar-pengujian-perangkat-lunak-error-defect-failure-dan-7-prinsip-testing](https://blog.learnwithriko.my.id/p/01-dasar-pengujian-perangkat-lunak-error-defect-failure-dan-7-prinsip-testing) | Ya, tampil 160 karakter | Kosong | Kosong |
| [01-setup-domain-pribadimu-ke-cloudflare](https://blog.learnwithriko.my.id/p/01-setup-domain-pribadimu-ke-cloudflare) | Ya, tampil 160 karakter | Ada | Ada |
| [02-konfigurasi-env-dan-menjalankan-aplikasi-blog-dashboard](https://blog.learnwithriko.my.id/p/02-konfigurasi-env-dan-menjalankan-aplikasi-blog-dashboard) | Ya, tampil 160 karakter | Ada | Ada |
| [02-tingkatan-testing-unit-integration-system-dan-acceptance-test](https://blog.learnwithriko.my.id/p/02-tingkatan-testing-unit-integration-system-dan-acceptance-test) | Ya, tampil 160 karakter | Kosong | Kosong |
| [03-backup-restic-dan-cloudflare-r2](https://blog.learnwithriko.my.id/p/03-backup-restic-dan-cloudflare-r2) | Ya, tampil 160 karakter | Ada | Ada |
| [03-test-plan-cara-menyusun-perencanaan-dan-strategi-pengujian](https://blog.learnwithriko.my.id/p/03-test-plan-cara-menyusun-perencanaan-dan-strategi-pengujian) | Ya, tampil 160 karakter | Kosong | Kosong |
| [04-hardening-server-dan-container](https://blog.learnwithriko.my.id/p/04-hardening-server-dan-container) | Ya, tampil 160 karakter | Ada | Ada |
| [04-test-case-spesifikasi-desain-dan-manajemennya-ieee-829](https://blog.learnwithriko.my.id/p/04-test-case-spesifikasi-desain-dan-manajemennya-ieee-829) | Ya, tampil 160 karakter | Kosong | Kosong |
| [05-mengelola-eksekusi-test-case-dan-bug-reporting](https://blog.learnwithriko.my.id/p/05-mengelola-eksekusi-test-case-dan-bug-reporting) | Ya, tampil 160 karakter | Kosong | Kosong |
| [05-troubleshooting-blog-dashboard](https://blog.learnwithriko.my.id/p/05-troubleshooting-blog-dashboard) | Ya, tampil 160 karakter | Ada | Ada |
| [06-dokumentasi-defect-worse-bad-dan-good-bug-report](https://blog.learnwithriko.my.id/p/06-dokumentasi-defect-worse-bad-dan-good-bug-report) | Ya, tampil 160 karakter | Kosong | Kosong |
| [07-tutorial-connect-domain-ke-cloudflare](https://blog.learnwithriko.my.id/p/07-tutorial-connect-domain-ke-cloudflare) | Ya, tampil 160 karakter | Kosong | Ada |
| [08-akses-blog-dashboard-dan-akun-super-admin](https://blog.learnwithriko.my.id/p/08-akses-blog-dashboard-dan-akun-super-admin) | Ya, tampil 160 karakter | Ada | Ada |
| [09-akses-blog-dashboard-dan-akun-super-admin](https://blog.learnwithriko.my.id/p/09-akses-blog-dashboard-dan-akun-super-admin) | Ya, tampil 160 karakter | Kosong | Ada |
| [ai-skills-panduan-lengkap-fungsi-manfaat-cara-install-dan-best-practice](https://blog.learnwithriko.my.id/p/ai-skills-panduan-lengkap-fungsi-manfaat-cara-install-dan-best-practice) | Ya, tampil 160 karakter | Kosong | Ada |
| [dokumentasi-defect-worse-bad-dan-good-bug-report](https://blog.learnwithriko.my.id/p/dokumentasi-defect-worse-bad-dan-good-bug-report) | Ya, tampil 160 karakter | Kosong | Kosong |
| [keyboard-cleaning-mode-linux-wayland-windows](https://blog.learnwithriko.my.id/p/keyboard-cleaning-mode-linux-wayland-windows) | Ya, tampil 160 karakter | Kosong | Kosong |
| [panduan-local-cache-untuk-codex-cli](https://blog.learnwithriko.my.id/p/panduan-local-cache-untuk-codex-cli) | Tampil 253 karakter | Kosong | Kosong |
| [update-aplikasi-di-production](https://blog.learnwithriko.my.id/p/update-aplikasi-di-production) | Ya, tampil 160 karakter | Kosong | Ada |

## Deskripsi

Seluruh 19 artikel punya deskripsi di HTML. Renderer dapat menghasilkan excerpt 160 karakter. Angka tersebut menandai kandidat untuk diperiksa di CMS. Database development memakai kumpulan slug berbeda. Pemeriksaan kolom aslinya memerlukan akses baca ke database produksi. Jika perlu daftar field kosong yang pasti, jalankan kueri baca pada database produksi dengan akun baca.

```sql
SELECT permalink
FROM posts
WHERE status = 'published' AND deleted_at IS NULL AND published_at <= now()
  AND NULLIF(btrim(meta_description), '') IS NULL
ORDER BY permalink;
```

## Gambar dan tautan

- HTML 19 artikel menampilkan nol gambar sampul atau gambar konten. Inventaris alt dan nama generik dari sampel publik kosong. Nama asli upload hanya bisa diaudit di Media Library jika tidak tampak di URL publik.
- Audit HTML artikel menemukan nol aset mixed content. Path /cdn-cgi/l/email-protection dari markup Cloudflare merespons 404 saat diambil langsung melalui HTTP. Periksa klik alamat email di browser dengan JavaScript serta fitur Email Address Obfuscation bila link gagal.
- Sitemap memuat satu pasang dengan judul HTML yang sama dan satu pasang dengan judul sangat mirip. Tinjau tujuan editorial sebelum mengisi canonical lintas artikel atau meminta 301.
  - [Dokumentasi Defect lama](https://blog.learnwithriko.my.id/p/dokumentasi-defect-worse-bad-dan-good-bug-report) dan [Dokumentasi Defect seri](https://blog.learnwithriko.my.id/p/06-dokumentasi-defect-worse-bad-dan-good-bug-report).
  - [Akses Blog 08](https://blog.learnwithriko.my.id/p/08-akses-blog-dashboard-dan-akun-super-admin) dan [Akses Blog 09](https://blog.learnwithriko.my.id/p/09-akses-blog-dashboard-dan-akun-super-admin) memiliki judul topik yang hampir sama.

## Cloudflare dan Google

1. Periksa AI Crawl Control, Bot Preference Sync, dan Security Events. Robots produksi mengizinkan crawl umum dan menampilkan Google-Extended: Disallow: / pada bagian yang dikelola Cloudflare. [Dokumentasi Cloudflare](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/)
2. Kirim ulang sitemap.xml di Search Console. Jalankan URL Inspection pada beranda, artikel, dan tag tipis. Cocokkan canonical yang dideklarasikan dengan yang dipilih Google. [Search Console](https://search.google.com/search-console)
3. Uji satu artikel dan satu artikel bahasa Inggris lewat Rich Results Test untuk BlogPosting dan BreadcrumbList. Buka artikel yang punya blok kode lebar dari ponsel. [Rich Results Test](https://search.google.com/test/rich-results)
