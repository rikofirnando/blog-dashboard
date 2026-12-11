# Panduan Wajib Pengembangan

Baca [PRD v2.0](docs/PRD%20Add%20Blog%20Feature%20Page.md) sebelum mengubah repositori. Kerjakan satu fase per sesi atau PR sesuai §12.

## Stack dan arsitektur (§2 dan §10)

- Gunakan Next.js App Router dengan `output: 'standalone'` dan TypeScript dalam mode strict (`strict: true`).
- Gunakan Tailwind CSS dengan preset token bersama *ocean-blue* yang selaras dengan `learnwithriko.my.id`.
- Gunakan PostgreSQL 16 dan Drizzle ORM. Tetapkan `src/db/schema.ts` sebagai sumber kebenaran skema.
- Gunakan Next.js Route Handlers untuk API dan `pg-boss` di container `worker` terpisah untuk job latar belakang. Dilarang memakai Express atau Redis.
- Gunakan Better Auth dengan sesi di database, TipTap untuk editor, dan Zod untuk validasi.

## Konvensi kode

- Validasi seluruh input API dan Server Actions dengan skema Zod bersama di `src/lib/`.
- Tempatkan logika bisnis, pengecekan kepemilikan (`own` vs `any`), dan pencatatan audit di `src/server/services/`. Route Handlers dan Server Actions memanggil service yang sesuai.
- Definisikan ekstensi TipTap sekali di `src/editor/`. Definisikan pipeline render HTML dari JSON TipTap dan sanitasi sekali di `src/server/render/`. Gunakan definisi ekstensi yang sama di editor client, renderer server, dan preview. Preview wajib memakai pipeline render dan sanitasi server yang sama dengan halaman publik.
- Dilarang mengubah file migrasi Drizzle yang sudah dibuat. Setiap perubahan skema wajib menggunakan file migrasi baru di `drizzle/`.

## Perintah standar

| Keperluan | Perintah |
| --- | --- |
| Pengembangan | `npm run dev` |
| Build | `npm run build` |
| Lint | `npm run lint` |
| Pemeriksaan tipe | `npm run typecheck` |
| Unit dan integrasi (Vitest) | `npm run test` |
| End-to-end (Playwright) | `npm run test:e2e` |
| Buat migrasi | `npm run db:generate` |
| Jalankan migrasi | `npm run db:migrate` |
| Seed Super Admin | `npm run seed:admin` |

## Definition of Done (§12)

Fase hanya boleh dinyatakan selesai jika semua syarat berikut terpenuhi.

- `npm run lint` dan `npm run typecheck` lulus.
- Seluruh tes unit dan integrasi terkait fase lulus di CI, beserta tes lain yang diwajibkan fase tersebut.
- Seluruh migrasi berjalan bersih dari database kosong.
- Kriteria selesai khusus fase terpenuhi, dokumentasi terkait diperbarui, dan semua TODO kritis dituntaskan.
- Ringkasan fase mencantumkan file yang diubah dan langkah verifikasi manual.

---

# Aturan Tambahan — Batch Peningkatan Fitur (UI/UX + fitur lanjutan)

Bagian ini berlaku untuk prompt "Batch 1–8" (redesain UI publik, renderer artikel, OTP/login, dashboard, lab `/latihan`). Prompt batch dikerjakan SATU PER SESI. Seluruh aturan di atas (stack, konvensi kode, DoD) tetap mengikat. Jika teks sebuah prompt batch bertentangan dengan bagian "Penyesuaian dengan repo ini" di bawah, bagian itu yang menang.

## Cara kerja & efisiensi token

- Di awal SETIAP sesi, jalankan SEKALI:
  `npx repomix --compress --style markdown -o .agents/repo-map.md --ignore "node_modules,.git,dist,build,.next,public/uploads"`
  Pastikan `.agents/` ada di `.gitignore`. Kerja dari peta ini + `local-cache`. Buka file asli hanya yang akan diedit. Jangan membaca ulang file yang baru ditulis.
- Dokumen PRD: baca hanya bagian yang relevan dengan batch (§2, §10, §12, dan bagian fitur terkait), bukan seluruh dokumen, demi efisiensi token.
- Skill (`~/.agents/skills/`): selalu `token-optimizer`, `local-cache`, `repomix`. JANGAN `token-compact`. Untuk desain UI: `ui-ux-pro-max`, `frontend-design`, `web-design-guidelines`, `vercel-react-best-practices`. Untuk pemetaan sebelum menyentuh DB/auth: `implement-specs`, `spec-driven-development`. `diagnosing-bugs` hanya saat ada error. Baca SKILL.md sekali, ambil yang relevan.
- DILARANG: `webapp-testing`, Playwright, atau simulasi browser otomatis apa pun. Validasi visual dilakukan user.
- Tanpa laporan panjang dan tanpa komentar kode berlebih.
- Jangan commit atau push kecuali diminta.

## Penyesuaian dengan repo ini (MENANG atas teks prompt batch)

- **Verifikasi:** jalankan `npm run lint`, `npm run typecheck`, `npm run test` (Vitest), dan `npm run build`. Jika prompt batch menyebut `npx tsc --noEmit`, pakai `npm run typecheck`.
- **Uji fungsi murni** (pagination, rate-limit, TOTP, kalkulasi harga, parser, escape CSV/Markdown, dsb.): tulis sebagai tes Vitest permanen (`*.test.ts` berdampingan dengan kodenya), BUKAN skrip sementara. Tes harus lulus di `npm run test`. Jangan menambah framework test lain.
- **Playwright / `npm run test:e2e`:** jangan dijalankan, dan jangan menambah spec e2e baru kecuali batch memintanya.
- **Migrasi:** buat dengan `npm run db:generate` (file baru di `drizzle/`, jangan ubah file lama). `npm run db:migrate` hanya boleh dijalankan terhadap database dev lokal, tidak pernah ke database produksi. Tulis perintah yang harus dijalankan user di output akhir.
- **Lokasi kode:**
  - Skema tabel baru di `src/db/schema.ts` (boleh dipecah ke file lain yang di-import dari sana, termasuk tabel `practice_*`).
  - Skema Zod bersama di `src/lib/` (mis. `src/lib/practice/schemas.ts`).
  - Logika bisnis, kepemilikan, dan audit di `src/server/services/`. Route Handler dan Server Action hanya memanggil service.
  - Renderer artikel, callout, wikilink, dan embed video: lewat **ekstensi TipTap di `src/editor/`** dan **pipeline render + sanitasi di `src/server/render/`**. Preview harus memakai pipeline yang sama. Jangan membuat renderer kedua.
- **Next.js versi ini punya breaking changes:** sebelum menulis kode yang memakai API Next.js (middleware/proxy, redirects, caching, route handler, `next/image`, `next/font`), baca panduan yang relevan di `node_modules/next/dist/docs/`. Jika prompt batch menyebut nama API yang berbeda dari docs, ikuti docs.
- **Tanpa Redis/Express:** semua rate-limit, penghitung, dan state sementara disimpan di PostgreSQL. Untuk pembersihan terjadwal (sesi kedaluwarsa, workspace demo lab, OTP lama) boleh memakai `pg-boss` di container `worker`, atau pembersihan oportunistik jika job terlalu berat untuk diubah.
- Teks UI memakai mekanisme i18n yang sudah ada di repo.

## Jangan rusak (kecuali batch secara eksplisit mengubahnya)

Login/sesi/role existing, status `Pending` + approval Super Admin, CAPTCHA, kanal OTP, Reaction, Komentar, editor TipTap, upload media, persistensi Light/Dark, i18n, API routes, dan kontrak payload form Feedback & Mau Iklan.

## Database (Drizzle)

- Perubahan skema harus aditif dan backward-compatible: tabel/kolom baru nullable atau ber-default. DILARANG DROP, rename, atau ubah tipe kolom existing. Data lama di-backfill lewat migrasi baru.
- Seluruh migrasi harus berjalan bersih dari database kosong.

## Keamanan

- Rahasia (password SMTP, API key gateway, token bot, secret TOTP) disimpan terenkripsi AES-256-GCM. Kunci diturunkan (HKDF) dari secret auth yang sudah ada, atau env opsional `SETTINGS_ENCRYPTION_KEY`. Rahasia tidak boleh dikirim ke client, masuk log, atau masuk audit.
- Endpoint dan server action baru: cek sesi + role di server, validasi Zod, error generik ke client. `import "server-only"` untuk modul sensitif. Pakai runtime `nodejs` untuk kode yang memakai `crypto`/`nodemailer`.
- Env baru harus opsional dengan fallback aman agar container tetap boot. Dokumentasikan di `.env.example`.
- Jangan melemahkan sanitasi HTML. Jika perlu mengizinkan elemen atau atribut baru, tambahkan secara minimal di pipeline sanitasi `src/server/render/`.
- Kode OTP tidak boleh ada di respons publik atau log (satu-satunya pengecualian: Mode Sandbox, hanya di log server).

## Dependensi

Jangan menambah dependensi kecuali batch menyebutnya. Jika menambah, taruh di `dependencies` (bukan dev) dan sebutkan di output.

## UI

- Pakai preset token Tailwind *ocean-blue* yang sudah ada + Light/Dark. Perluas preset/varian di tingkat blog, jangan membuat palet terpisah. Jangan mengubah nilai preset jika dipakai bersama situs lain. Pakai ulang komponen bersama yang sudah ada.
- Server Component by default. `"use client"` hanya untuk komponen interaktif yang kecil.
- Aksesibel: label, `focus-visible`, `aria-*`, dialog dengan focus trap + Esc. Hormati `prefers-reduced-motion`. Responsif.
- `data-testid` pada UI baru: kebab-case `halaman-elemen-jenis`, stabil, unik per halaman, tanpa nilai acak.
- Perubahan CSS global tidak boleh merusak halaman dashboard/admin.

## Format output akhir (HANYA ini)

1. Daftar file yang diubah/ditambah.
2. Ringkasan singkat per poin (maks 1–3 baris per poin).
3. Catatan Deploy: file migrasi + perintah, env baru (semua opsional), dependensi baru, pengaturan yang perlu diisi user, asumsi atau hal yang butuh keputusan user, dan 2–4 langkah verifikasi manual yang perlu dicek user.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
