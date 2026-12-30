# Catatan penggabungan dashboard dan Mermaid — 30 Desember 2026

## Cakupan
Seluruh perubahan lokal pada branch `redesign/ui`, termasuk pekerjaan dashboard dan iklan yang sudah ada sebelum implementasi Mermaid, disimpan lalu digabungkan ke `main`. Riwayat commit dipertahankan tanpa squash atau force push.

## Perubahan utama
- Renderer Mermaid lazy-load untuk artikel publik dan preview Desktop/Tablet/Mobile: tema mengikuti `data-theme`, sumber Shiki, salin sumber asli, dialog zoom, fallback sintaks rusak, aksesibilitas dan print.
- Keamanan diagram: mode strict, konfigurasi dalam sumber diabaikan, DOMPurify dan gambar SVG inert. Paket Mermaid 13.0.0 stabil dan DOMPurify 3.5.2.
- Dialog konfirmasi dashboard bersama menggantikan konfirmasi browser pada panel, navigasi dengan perubahan belum disimpan, pengaturan, pemulihan revisi, draf balasan komentar, dan undangan pengguna. Termasuk animasi dan pengembalian fokus.
- Form undangan pengguna mempertahankan state email, memeriksa isian sebelum berpindah tab atau menutup panel, dan mengosongkan isian setelah undangan berhasil.
- Statistik iklan harian: skema dan migrasi aditif 0029, ringkasan API untuk 7/30/90 hari dengan filter banner/posisi, kalender Asia/Jakarta, penghitung tayangan/klik/penutupan transaksional, serta pengelolaan histori saat trash/purge.
- Pengujian permanen Mermaid, kalender statistik iklan, service iklan, dan tambahan GET iklan pada matriks permission. Dokumentasi dashboard/UI/iklan diperbarui.

## Validasi pada sesi implementasi
- Lint, typecheck dan build produksi lulus memakai Node.js 22.
- Enam tes Mermaid lulus; pemeriksaan esbuild memastikan Mermaid tidak berada dalam bundle awal toolbar.
- Suite Vitest penuh: 285 lulus, 12 gagal (Auth/RBAC dan Lab), 3 dilewati. Belum seluruh Definition of Done terpenuhi; kegagalan tersebut tidak disembunyikan atau diubah ekspektasinya.
- Tidak menjalankan Playwright sesuai aturan batch. Tampilan mobile/desktop, light/dark, clipboard, zoom dan cetak masih membutuhkan pemeriksaan manual.
- Artikel SDLC tidak ditemukan pada database lokal maupun seed yang diperiksa; panah ASCII diuji dengan fixture sintetis.

## Catatan deploy
- Migrasi baru: [0029_ad_banner_daily_stats.sql](../drizzle/0029_ad_banner_daily_stats.sql). Tidak dijalankan pada database produksi dalam sesi ini.
- Backup database sebelum deployment; ikuti mekanisme migrasi container yang terdokumentasi di [panduan iklan](../src/app/admin/ads/README.md). Untuk dev lokal: `npm run db:migrate`.
- Tidak ada env baru. Gunakan `npm ci` dan `npm run build` pada Node.js 22.
- Penggabungan/push Git bukan deployment production; tidak ada restart layanan yang dilakukan.

## Commit branch yang ikut digabung


## Inventaris file perubahan lokal

- [docs/redesign/02-HALAMAN-DASHBOARD.md](../docs/redesign/02-HALAMAN-DASHBOARD.md)
- [drizzle/0029_ad_banner_daily_stats.sql](../drizzle/0029_ad_banner_daily_stats.sql)
- [drizzle/meta/0029_snapshot.json](../drizzle/meta/0029_snapshot.json)
- [drizzle/meta/_journal.json](../drizzle/meta/_journal.json)
- [package-lock.json](../package-lock.json)
- [package.json](../package.json)
- [public/public-ads.js](../public/public-ads.js)
- [src/app/admin/ads/README.md](../src/app/admin/ads/README.md)
- [src/app/admin/comments/panel.tsx](../src/app/admin/comments/panel.tsx)
- [src/app/admin/foundation.css](../src/app/admin/foundation.css)
- [src/app/admin/posts/editor/revisions.tsx](../src/app/admin/posts/editor/revisions.tsx)
- [src/app/admin/settings/settings-controls.tsx](../src/app/admin/settings/settings-controls.tsx)
- [src/app/admin/ui/README.md](../src/app/admin/ui/README.md)
- [src/app/admin/ui/confirm-dialog.tsx](../src/app/admin/ui/confirm-dialog.tsx)
- [src/app/admin/ui/controls.tsx](../src/app/admin/ui/controls.tsx)
- [src/app/admin/ui/feedback.tsx](../src/app/admin/ui/feedback.tsx)
- [src/app/admin/users/registration-panel.tsx](../src/app/admin/users/registration-panel.tsx)
- [src/app/admin/users/users-panel.tsx](../src/app/admin/users/users-panel.tsx)
- [src/app/api/admin/ads/route.ts](../src/app/api/admin/ads/route.ts)
- [src/app/globals.css](../src/app/globals.css)
- [src/components/article/code-toolbar.ts](../src/components/article/code-toolbar.ts)
- [src/components/article/mermaid-block.tsx](../src/components/article/mermaid-block.tsx)
- [src/components/article/mermaid-island.tsx](../src/components/article/mermaid-island.tsx)
- [src/components/article/mermaid-source.test.ts](../src/components/article/mermaid-source.test.ts)
- [src/components/article/mermaid-source.ts](../src/components/article/mermaid-source.ts)
- [src/db/schema.ts](../src/db/schema.ts)
- [src/lib/ads-dates.test.ts](../src/lib/ads-dates.test.ts)
- [src/lib/ads-dates.ts](../src/lib/ads-dates.ts)
- [src/lib/ads-input.ts](../src/lib/ads-input.ts)
- [src/lib/code-language.ts](../src/lib/code-language.ts)
- [src/server/render/sanitize.ts](../src/server/render/sanitize.ts)
- [src/server/services/ads.test.ts](../src/server/services/ads.test.ts)
- [src/server/services/ads.ts](../src/server/services/ads.ts)
- [tests/integration/auth-rbac.test.ts](../tests/integration/auth-rbac.test.ts)
- [Catatan penggabungan ini](./CHANGELOG-2026-12-30.md)

## Resolusi merge ke main
- Satu konflik pada kontrol Pengaturan diselesaikan dengan mempertahankan API `panels`, struktur form baru, nama tab dan persistensi isian milik `main`.
- Dialog konfirmasi bersama diterapkan pada perpindahan tab dan navigasi history. Teks dialog menjelaskan bahwa isian tetap tersimpan selama halaman terbuka.
- Validasi ulang hasil resolusi: lint, typecheck, dan build produksi lulus pada Node.js 22. Suite Vitest penuh tidak diulang pada langkah Git; hasil sesi implementasi tetap dicantumkan di atas.
