# Cloudflare untuk Blog Dashboard

Panduan ini memakai hostname `blog.learnwithriko.my.id` pada zona `learnwithriko.my.id`. Jalankan operasi lokal dari direktori repositori blog.

## Tunnel dan DNS

1. Buka dashboard Cloudflare **Zero Trust → Networks → Connectors → Cloudflare Tunnels**. Buat Tunnel tipe **Cloudflared**, misalnya `riko-blog`, dengan konfigurasi yang dikelola Cloudflare.
2. Tambah **Published application** untuk hostname `blog.learnwithriko.my.id`. Pilih jenis layanan **HTTP** dan isi `app:3000`. URL origin lengkapnya `http://app:3000` dalam jaringan Compose. Simpan route. Periksa record DNS **proxied CNAME** `blog` ke `<UUID>.cfargotunnel.com`. Bila masih ada record lama untuk hostname yang sama, alihkan setelah origin baru siap.
3. Salin token konektor ke `TUNNEL_TOKEN` dalam `.env`. Isi `APP_URL=https://blog.learnwithriko.my.id`. Jalankan `docker compose --profile production up -d --no-deps --wait cloudflared` setelah app sehat. Periksa **Healthy** di dashboard Tunnel dan jalankan `docker compose logs --tail=50 cloudflared`.
4. Tutup akses langsung ke origin. Compose memakai koneksi keluar melalui cloudflared dan layanan blog tidak menerbitkan port host. Firewall perlu mengizinkan konektivitas keluar Tunnel. Setelah itu, aktifkan `AUTH_TRUST_CLOUDFLARE=true` agar app memakai `CF-Connecting-IP` untuk rate limit. Rotasi token konektor melalui dashboard jika bocor.

Rujukan [setup Tunnel](https://developers.cloudflare.com/tunnel/get-started/), [parameter konektor](https://developers.cloudflare.com/tunnel/reference/run-parameters/), dan [firewall Tunnel](https://developers.cloudflare.com/tunnel/configuration/).

## TLS dan HSTS

1. Pada zona, buka **SSL/TLS → Overview**, pilih **Full** sesuai PRD, dan periksa efeknya pada hostname lain di zona. Tunnel mengenkripsi jalur Cloudflare ke cloudflared. Layanan app tetap HTTP pada jaringan internal Compose.
2. Setelah sertifikat edge aktif, buka **SSL/TLS → Edge Certificates** dan aktifkan **Always Use HTTPS**. Uji redirect dengan `curl -I http://blog.learnwithriko.my.id/` serta respons HTTPS.
3. Aktifkan **HSTS** setelah HTTPS stabil. Mulai dengan durasi pendek, lalu naikkan sesuai kebijakan zona. Aktifkan `includeSubDomains` dan preload hanya setelah seluruh hostname yang tercakup lulus pemeriksaan HTTPS. Periksa header `Strict-Transport-Security`.

Rujukan [mode Full](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full/), [TLS pada Tunnel](https://developers.cloudflare.com/tunnel/troubleshooting/https-origins/), [redirect HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) dan [HSTS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/http-strict-transport-security/).

## Cloudflare Access

1. Di **Zero Trust → Access controls → Applications**, buat aplikasi **Self-hosted**. Tambahkan path `/admin`, `/admin/*`, `/api/admin`, dan `/api/admin/*` untuk hostname blog dalam aplikasi yang sama. Entri tanpa wildcard melindungi endpoint dasar.
2. Tambahkan policy **Allow** dengan daftar email atau grup staf yang disetujui. Gunakan penyedia identitas yang ditetapkan untuk blog. Untuk satu penyedia, aktifkan autentikasi instan jika sesuai kebijakan.
3. Uji path dasar dan subpath dari jendela privat. Pengunjung anonim harus diarahkan ke Access. Akun yang diizinkan tetap masuk melalui login aplikasi dan menjalani 2FA sesuai aturan akun. Pastikan halaman publik, preview bertanda tangan, dan API publik tetap dapat dipakai sesuai kontraknya.
4. Tambahkan custom WAF rule **Block** untuk hostname blog dan `starts_with(http.request.uri.path, "/api/internal/")`. Worker memanggil endpoint revalidasi dari `http://app:3000` melalui jaringan Compose.

Rujukan [aplikasi self-hosted](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/).

## Cache Rules

Buka **Caching → Cache Rules → Create rule** pada zona. Gunakan pembatasan hostname blog pada kedua rule. Tempatkan rule bypass setelah rule eligible agar bypass menang bila terjadi konflik.

1. **Blog public** memilih **Eligible for cache** untuk GET/HEAD di indeks, artikel, taksonomi, `/lang/en`, sitemap, robots, feed, OG image, media, aset statis dan dua endpoint API publik. Gunakan **Edge TTL** yang mengikuti header origin dan melewati cache bila header tidak tersedia, jika opsi itu tersedia pada paket. Atur **Browser TTL** ke **Respect origin**. Simpan query string dan `Origin` dalam cache key. Pemanggil portofolio memakai urutan `limit` lalu `lang` agar cocok dengan URL yang di-purge worker.
2. **Blog private** memilih **Bypass cache** untuk `/admin*`, `/api/admin*`, `/api/auth*`, `/api/practice*`, `/latihan*`, `/api/internal/*`, `/api/public/submissions`, `/api/public/engagement`, `/preview*`, `/search*`, dan request dengan cookie sesi. Hanya GET/HEAD boleh eligible. Biarkan rule ini berlaku juga pada request publik yang membawa cookie sesi.
3. Periksa artikel anonim yang terbit dengan dua request GET berturut-turut, lalu cek `CF-Cache-Status` dan `Age`. Verifikasi admin dan preview tetap punya `Cache-Control: private, no-store` serta tidak menunjukkan `HIT`. Uji juga respons 404 dan draft. 
4. Terapkan kebijakan ketersediaan zona yang sesuai, misalnya Always Online jika tersedia. Aplikasi memberi `s-maxage=3600` pada artikel, `300` detik pada API portofolio, dan `60` detik pada komentar.

Contoh expression bypass:

```text
(http.host eq "blog.learnwithriko.my.id" and (
  starts_with(http.request.uri.path, "/admin") or
  starts_with(http.request.uri.path, "/api/admin") or
  starts_with(http.request.uri.path, "/api/auth") or
  starts_with(http.request.uri.path, "/api/practice") or
  starts_with(http.request.uri.path, "/latihan") or
  starts_with(http.request.uri.path, "/api/internal/") or
  http.request.uri.path in {"/api/public/submissions" "/api/public/engagement"} or
  starts_with(http.request.uri.path, "/preview") or
  starts_with(http.request.uri.path, "/search") or
  http.cookie contains "__Host-riko-session=" or
  not http.request.method in {"GET" "HEAD"}
))
```

Rujukan [pengaturan cache](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/), [prioritas rule](https://developers.cloudflare.com/cache/how-to/cache-rules/order/), dan [cache key](https://developers.cloudflare.com/cache/how-to/cache-keys/).

## Turnstile dan rate limiting

1. Pada **Turnstile**, tambah widget Managed dengan hostname `blog.learnwithriko.my.id`. Isi `TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` di `.env`, lalu buat ulang app. Kirim komentar uji melalui browser. Server memverifikasi Siteverify, hostname dan action `comment`.
2. Di **Security → WAF → Rate limiting rules**, batasi request per IP untuk path yang dimulai `/api/auth/` dan `/api/public/`. Filter berdasarkan hostname blog. Bila kuota rule terbatas, gabungkan kedua path dan pakai ambang yang sesuai trafik. Mulai misalnya dari 20 request/menit untuk mutasi autentikasi dan 120 request/menit untuk API publik, sesuai opsi paket. Sesuaikan setelah melihat peristiwa WAF.
3. Gunakan aksi limit sesuai jalur API dan kemampuan paket. Uji dari akun atau lingkungan tes. Pembatasan di app tetap berlaku, termasuk lima komentar per IP per sepuluh menit.

Rujukan [konfigurasi Turnstile](https://developers.cloudflare.com/turnstile/get-started/) dan [rate limiting Cloudflare](https://developers.cloudflare.com/waf/rate-limiting-rules/).

## Token purge dan verifikasi edge

1. Di **My Profile → API Tokens**, pilih **Create Custom Token** dengan izin **Zone → Cache Purge → Purge**. Batasi resource ke zona `learnwithriko.my.id`. Salin ID zona dan token ke `CF_ZONE_ID` serta `CF_API_TOKEN`. Worker juga memerlukan `PUBLIC_REVALIDATE_SECRET` yang identik dengan app.
2. Buat ulang worker. Terbitkan artikel uji, baca URL yang sebelumnya sudah `HIT`, dan periksa judul baru dalam waktu kurang dari satu menit. Ulangi untuk endpoint portofolio dengan header `Origin: https://learnwithriko.my.id`. Jika versi lama tetap muncul, periksa job `public.invalidate`, konfigurasi cache key, dan status API purge.
3. Untuk pemantauan dari luar jaringan, arahkan HTTP monitor misalnya di Uptime Kuma ke `https://blog.learnwithriko.my.id/api/health` dan periksa isi status DB serta worker. Siapkan kanal notifikasi terpisah dari server blog.

Rujukan [API purge Cloudflare](https://developers.cloudflare.com/api/resources/cache/methods/purge/) dan [purge per URL](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/).

## Crawl dan indeks

- Pastikan `APP_URL=https://blog.learnwithriko.my.id`. Gunakan tautan `/p/<permalink>` untuk artikel. Alias `/<permalink>.html` tetap bisa dibuka dan mengikuti canonical artikel. Riwayat permalink dari CMS mengirim 301. Uji tujuan redirect dan lakukan purge URL lama setelah perubahan permalink yang disetujui.
- Periksa `/robots.txt` di edge. Pada 17 Desember 2026, bagian yang dikelola Cloudflare memuat `Content-Signal: search=yes,ai-train=no,use=reference` dan `Google-Extended: Disallow: /` sebagai aturan bot terpisah. Jika kebijakan AI ingin diubah, audit **AI Crawl Control → Policies/Bots** (termasuk Bot Preference Sync) dan **Security → Events** untuk aturan WAF/Bots terkait hostname blog. Google-Extended mengatur penggunaan tertentu untuk produk AI Google. [Bot Preference Sync](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/) · [Google-Extended](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers#google-extended)
- Kirim ulang `/sitemap.xml` di Google Search Console setelah deploy. Tag dengan kurang dari dua artikel publik, koleksi kosong, pencarian, dan variasi pengurutan masuk aturan `noindex` sesuai jenis halaman. Arsip dasar dengan paginasi yang valid menggunakan canonical per halaman. `lastmod` memakai tanggal artikel yang tercatat. Halaman tanpa tanggal perubahan signifikan yang tercatat tidak mengirim `lastmod`. [Panduan sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) · [Paginasi](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading)

Feedback dan Mau Iklan berbagi cooldown 30 detik dan kuota tiga kiriman per hari WIB. Formulir memakai tantangan sekali pakai yang terikat pada cookie pengunjung dan hash IP. Aktifkan IP asli dari proxy tepercaya sesuai langkah di atas agar setiap pengunjung mendapat kuota IP sendiri. Tanpa IP tepercaya, aplikasi memakai satu kuota IP bersama.
