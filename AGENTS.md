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
|---|---|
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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
