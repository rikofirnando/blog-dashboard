INSERT INTO "practice_users" ("name", "email", "password_hash", "demo") VALUES
  ('Akun Demo Latihan', 'student@learnwithriko.my.id',
   'd6479c9e9eb01e23af98850df313d7ab:c056da9b65961d1c3b9d4ddef9af539ef749340af69d83e41ed6e9c3807d143fa6fbbd3355e9de6206adec43c8e73ea74a6e74d6b83f3a8aa30a05a8cc037872', true)
ON CONFLICT ("email") DO NOTHING;
--> statement-breakpoint
INSERT INTO "practice_products" ("id", "name", "description", "price", "stock", "category", "available_date") VALUES
  (1, 'Keyboard Mekanis TKL', 'Keyboard ringkas dengan switch taktil.', 549000, 40, 'Electronics', '2025-01-01'),
  (2, 'Mouse Nirkabel', 'Mouse optik dengan penerima USB.', 129000, 35, 'Electronics', '2025-01-01'),
  (3, 'Monitor 24 Inci IPS', 'Monitor Full HD dengan masukan HDMI.', 1789000, 0, 'Electronics', '2025-01-01'),
  (4, 'Router Wi-Fi 6', 'Router dual-band untuk jaringan rumah.', 899000, 2, 'Electronics', '2025-01-01'),
  (5, 'Mini PC Studio Ultra', 'Komputer mini untuk stasiun kerja pengujian.', 125000000, 6, 'Electronics', '2025-01-01'),
  (6, 'Kamera Konferensi 4K', 'Produk prarilis untuk latihan validasi tanggal.', 1599000, 20, 'Electronics', '2099-01-01'),
  (7, 'Kabel USB-C 2 m', 'Kabel pengisian dan transfer data.', 59000, 80, 'Accessories', '2025-01-01'),
  (8, 'Dudukan Laptop Lipat', 'Dudukan aluminium dengan sudut yang bisa diatur.', 185000, 21, 'Accessories', '2025-01-01'),
  (9, 'Hub USB-C 7 Port & Pembaca SD — Édition Nusantara', 'Hub dengan HDMI, USB, Ethernet, dan pembaca SD.', 375000, 12, 'Accessories', '2025-01-01'),
  (10, 'Pelindung Laptop 14 Inci', 'Sarung laptop berlapis bahan lembut.', 149000, 24, 'Accessories', '2025-01-01'),
  (11, 'Penata Kabel Magnetik', 'Satu set klip untuk meja kerja.', 33000, 1, 'Accessories', '2025-01-01'),
  (12, 'Adaptor HDMI ke VGA', 'Adaptor layar untuk proyektor lama.', 84500, 0, 'Accessories', '2025-01-01'),
  (13, 'Dasar Pengujian Perangkat Lunak', 'Pengantar desain kasus uji untuk peserta baru.', 119000, 100, 'Books', '2025-01-01'),
  (14, 'Panduan Komprehensif Praktik Pengujian Aplikasi Web untuk Tim Rekayasa Modern', 'Latihan pengujian dari formulir hingga API.', 246500, 30, 'Books', '2025-01-01'),
  (15, 'API Testing — Dari HTTP ke Kontrak', 'Buku latihan membaca respons dan memvalidasi kontrak.', 135009, 50, 'Books', '2025-01-01'),
  (16, 'Catatan Jaringan & Linux', 'Panduan dasar jaringan untuk pengembang.', 97000, 17, 'Books', '2025-01-01'),
  (17, 'Buku Kerja QA: 30 Skenario', 'Kumpulan skenario positif dan negatif.', 72000, 7, 'Books', '2025-01-01'),
  (18, 'Pengujian Kinerja untuk Pemula', 'Edisi prarilis dengan contoh metrik respons.', 159000, 10, 'Books', '2099-06-01'),
  (19, 'Studio Diagram Personal', 'Lisensi simulasi untuk menggambar alur kerja.', 185000, 90, 'Software', '2025-01-01'),
  (20, 'Paket Ikon Vector «Prisma»', 'Kumpulan ikon simulasi untuk prototipe.', 65000, 25, 'Software', '2025-01-01'),
  (21, 'Terminal Toolkit Pro', 'Lisensi simulasi utilitas terminal.', 225000, 12, 'Software', '2025-01-01'),
  (22, 'Editor Markdown Desktop', 'Lisensi simulasi editor dokumen lokal.', 129000, 18, 'Software', '2025-01-01'),
  (23, 'Paket Audit Aksesibilitas', 'Lisensi simulasi dengan persediaan habis.', 245000, 0, 'Software', '2025-01-01'),
  (24, 'Mock API Suite', 'Lisensi simulasi untuk belajar pengujian kontrak.', 315000, 55, 'Software', '2025-01-01')
ON CONFLICT ("id") DO NOTHING;
