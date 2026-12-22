export const chapters = [
  "Dasar & Mindset",
  "Tim & Environment",
  "Jenis Tes & Tanggung Jawab",
  "Dokumen & Template Sheet",
  "10 Contoh Test Case",
  "Status, Bug & Severity",
  "Cara Lapor WA & Email",
  "Istilah Dunia Kerja",
];
export const glossary = [
  [
    "BRD / FSD / User Story",
    "BRD menjelaskan kebutuhan bisnis, FSD merinci fungsi, user story menyebut tujuan pengguna. Contoh, calon mahasiswa ingin mendaftar dengan satu nama.",
  ],
  ["Acceptance Criteria (AC)", "Syarat yang bisa dicek. Nama belakang kosong tetap menghasilkan nomor REG."],
  ["RTM (Requirement Traceability Matrix)", "Peta syarat ke tes dan bug. AC email → TC-REG-006 → BUG-001."],
  ["Smoke Test", "Cek cepat kelayakan build. Buka form dan kirim contoh valid."],
  ["Sanity Test", "Cek terfokus setelah perubahan. Coba pencarian jurusan setelah daftar diperbarui."],
  ["Happy Path", "Jalur normal. Isi data valid hingga nomor REG muncul."],
  ["Negative Path", "Uji penolakan. Masukkan 08123 dan cari pesan format."],
  ["Edge Case", "Kondisi di tepi aturan. Unggah PDF tepat 2 MB."],
  ["Exploratory Testing", "Belajar sambil menguji. Ubah alamat saat domisili terkunci, lalu buka kuncinya."],
  ["Retesting", "Ulangi kasus gagal setelah perbaikan. Coba kembali email tanpa @."],
  ["Test Evidence", "Bukti hasil. Lampirkan tangkapan layar pesan email dengan data fiktif."],
  ["Sign-Off / Go-No-Go", "Persetujuan hasil dan keputusan rilis. PM menahan rilis saat semua pendaftaran gagal."],
  ["Bug Triage", "Tim memilah dampak dan urutan perbaikan. Dahulukan crash saat kirim dibanding typo catatan."],
  ["Workaround", "Jalan sementara. Pakai Browse bila drag & drop gagal."],
  ["Hotfix", "Perbaikan mendesak di luar jadwal. Tim menambal tombol kirim yang macet."],
  ["Rollback", "Kembali ke versi stabil jika rilis baru merusak pengiriman form."],
  [
    "Reproducible vs Intermittent (Flaky)",
    "Masalah konsisten muncul tiap percobaan. Yang sporadis hanya kadang muncul, misalnya reset gagal 2 dari 10 kali.",
  ],
  [
    "Root Cause Analysis (RCA)",
    "Telusuri penyebab dan cegah pengulangan. Validasi email terlewat karena flag simulasi aktif, lalu tambah tes default OFF.",
  ],
  ["Release Notes", "Catatan perubahan per versi. v1.3 kini menolak email tanpa @."],
];
export const bugReport = [
  [
    "BUG-001 · Validasi email",
    `BUG-001 | Email tanpa @ lolos ke konfirmasi
SIT v1.2 · Chrome desktop · TC-REG-006 · Major / High (usulan)
Prasyarat — buka /latihan/form-mahasiswa, klik Auto-Fill, aktifkan Mode Simulasi Bug.
1. Ganti Email Aktif menjadi budi.mahasiswa.com.
2. Klik Kirim Pendaftaran.
Harapan — pesan format di bawah email, dialog tetap tertutup.
Aktual — dialog Periksa ulang data muncul pada 3/3 percobaan.
Dampak di aplikasi nyata — peserta bisa kehilangan pemberitahuan.
Kontrol — Mode Bug OFF menolak input yang sama.
Bukti — [tautan rekaman data dummy]. PIC — tim form. Mohon cek aturan email.`,
  ],
];
export const whatsapp = [
  [
    "Update Harian",
    `*Progress SIT · Form Mahasiswa · 12 Agu*
10 TC • 7 Passed • 1 Failed • 2 Not Run
BUG-001 — email tanpa @ lolos. PIC form, mohon kabari estimasi fix sebelum 15.00 WIB. QA lanjut dua TC dokumen.
Sheet & bukti https://example.com/qa/sit`,
  ],
  [
    "Bug Kritis / Blocker",
    `*BLOCKER · SIT v1.3 · BUG-002*
Kirim dengan Auto-Fill selalu crash (3/3). Semua peserta gagal daftar. 4 TC Blocked.
@DevLead mohon tunjuk PIC segera. @PM mohon tahan rilis sampai retest.
Rekaman https://example.com/qa/002`,
  ],
  [
    "Sign-Off",
    `*Sign-Off QA · UAT v1.4*
10/10 Passed, 0 Blocked. BUG-001 dan BUG-002 lolos retest, regresi selesai.
Rekomendasi GO. @PO mohon konfirmasi jadwal rilis.
Sheet https://example.com/qa/uat`,
  ],
];
export const emails = [
  [
    "PASS / GO",
    `Subject: [QA Report][UAT][Form Mahasiswa][Staging] PASS / GO — 14 Agu 2026

Halo tim,
Pengujian v1.4 dari pengisian form sampai unduh bukti selesai.

Total | Passed | Failed | Blocked | Not Run
10    | 10     | 0      | 0       | 0

BUG-001 dan BUG-002 ditutup setelah retest. Regresi alamat dan dokumen lulus. QA merekomendasikan GO untuk cakupan ini. Mohon PO mengonfirmasi keputusan rilis.
Bukti https://example.com/qa/uat

Terima kasih,
Tim QA`,
  ],
  [
    "HOLD / ADA BLOCKER",
    `Subject: [QA Report][SIT][Form Mahasiswa][QA] HOLD / ADA BLOCKER — 13 Agu 2026

Halo tim,
Mohon tahan rilis v1.3. Dari 10 TC, 4 Passed, 2 Failed dan 4 Blocked.
1. BUG-002 · Critical / High — submit crash. Seluruh pendaftaran berhenti.
2. BUG-001 · Major / High — format email salah diterima. Peserta berisiko kehilangan notifikasi.

Dev Lead, mohon estimasi patch sebelum 15.00 WIB atau usulkan kembali ke build stabil. QA akan retest lalu menjalankan regresi. PM, mohon konfirmasi HOLD sampai hasil baru tersedia.
Bukti https://example.com/qa/sit

Terima kasih,
Tim QA`,
  ],
];
