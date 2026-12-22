import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/app/(public)/shell";
import { Button } from "@/components/ui/button";
import { link, practiceHref, translate } from "../common";
import { bugReport, chapters, emails, whatsapp } from "./data";
import { columns } from "./sheet";
import { Csv, Glossary, Jump, Messages, Sheet } from "./tools";
import "./academy.css";

function Chapter({ n, children }: { n: number; children: ReactNode }) {
  return (
    <section id={"bab-" + n} data-testid={"qa-chapter-" + n}>
      <h2>
        <small>Bab 0{n}</small>
        {chapters[n - 1]}
      </h2>
      {children}
    </section>
  );
}
function Cards({ items }: { items: string[][] }) {
  return (
    <dl className="qa-grid">
      {items.map(([term, desc]) => (
        <div key={term}>
          <dt data-status={term}>{term}</dt>
          <dd>{desc}</dd>
        </div>
      ))}
    </dl>
  );
}
function Flow({ steps }: { steps: string[] }) {
  return (
    <ol className="qa-flow">
      {steps.map((step, i) => (
        <li key={step}>
          <small>0{i + 1} →</small>
          {step}
        </li>
      ))}
    </ol>
  );
}
function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="qa-scroll" role="region" aria-label={head.join(", ")} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) =>
                i ? (
                  <td key={i}>{cell}</td>
                ) : (
                  <th scope="row" key={i}>
                    {cell}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Academy({ locale }: { locale: Locale }) {
  const t = (id: string, en: string) => translate(locale, id, en);
  const form = practiceHref(locale, "/form-mahasiswa");
  return (
    <article className="qa-book" lang="id">
      <header className="space-y-4">
        <span className="public-eyebrow">— AKADEMI QA MANUAL · DARI NOL SAMPAI DUNIA KERJA</span>
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-6xl">
          Pahami alur.
          <br />
          Temukan celah sebelum <span className="text-accent">user.</span>
        </h1>
        <p className="max-w-3xl text-lg text-muted">
          Panduan berurutan belajar QA Manual dengan bahasa santai — dari cara berpikir, bikin test case di
          spreadsheet, bedain Bug vs Blocker, sampai cara lapor ke grup WhatsApp & email kantor.
        </p>
        <div className="qa-actions">
          <Button asChild>
            <a data-testid="qa-start-link" href="#bab-1">
              {t("Mulai baca bab 1", "Start chapter 1")} ↓
            </a>
          </Button>
          <Button variant="outline" asChild>
            <Link href={form} data-testid="qa-form-link">
              {t("Praktik di Form Mahasiswa", "Try student registration")} →
            </Link>
          </Button>
        </div>
      </header>
      <Jump />
      <Chapter n={1}>
        <h3>Apa itu QA Manual?</h3>
        <p>
          Bayangkan kamu pengunjung pertama gedung baru. Sebelum pintu dibuka untuk umum, kamu mencoba tombol lift,
          pintu keluar dan petunjuk arah. QA Manual melakukan hal serupa pada aplikasi. Kamu membandingkan
          perilakunya dengan kebutuhan pengguna dan mencatat bukti.
        </p>
        <aside>
          Coba daftar dengan satu nama. Kalau labelnya bilang opsional tapi form menolak, calon mahasiswa bisa
          menyerah. Kampus kehilangan pendaftar dan tim bantuan menghabiskan waktu menjawab keluhan.
        </aside>
        <h3>Kapan perlu manusia dan kapan pakai skrip?</h3>
        <Table
          head={["QA Manual", "QA Automation"]}
          rows={[
            [
              "Jelajahi fitur baru yang masih berubah. Coba ganti alamat saat sedang terkunci.",
              "Jalankan regresi alur daftar di setiap build CI/CD secara konsisten.",
            ],
            [
              "Nilai layout, keterbacaan, dan rasa bingung saat pesan error jauh dari input.",
              "Periksa ratusan kombinasi email dan nomor telepon dengan cepat.",
            ],
            [
              "Uji kasus sekali pakai, misalnya teks promo penerimaan hari ini.",
              "Ulangi aturan stabil seperti batas ukuran file setiap ada perubahan.",
            ],
          ]}
        />
        <p>
          <strong>Keduanya saling melengkapi.</strong> Skrip bisa memastikan pesan muncul. Kamu menilai apakah
          pesannya membantu orang memperbaiki kesalahan.
        </p>
        <h3>Enam bekal kerja</h3>
        <Cards
          items={[
            ["Ketelitian", "Bandingkan 14 dan 15 digit telepon."],
            ["Komunikasi", "Katakan “email tanpa @ diterima” tanpa menyalahkan orang."],
            ["Dokumentasi", "Catat mode, data, langkah dan hasil agar teman bisa mengulang."],
            ["Empati", "Coba daftar lewat ponsel dengan satu tangan."],
            [
              "Dasar teknis",
              "Cek HTTP/API di DevTools, baca SQL di DB tes bila ada, hubungkan perubahan Git ke tiket Jira. Form ini lokal.",
            ],
            ["Manajemen waktu", "Dahulukan gagal daftar sebelum jarak ikon."],
          ]}
        />
        <h3>Lima kebiasaan saat menguji</h3>
        <Cards
          items={[
            ["Curiga sehat", "Bandingkan isi bukti dengan form, meski status sukses."],
            ["Positif, negatif, batas", "Coba nilai 85, 101 dan tepat 100."],
            ["Cek requirement", "Tanyakan apakah +628 dihitung dalam panjang nomor."],
            ["Risiko bisnis", "Email salah bisa memutus komunikasi dengan pendaftar."],
            ["Kolaborasi", "Tunjukkan rekaman ke Dev dan sepakati contoh yang harus lolos."],
          ]}
        />
      </Chapter>
      <Chapter n={2}>
        <h3>Kapan QA bekerja? STLC di dalam SDLC</h3>
        <Flow
          steps={[
            "Requirement Review · batas usia",
            "Test Planning · risiko daftar",
            "Test Design · tulis TC usia",
            "Deploy build ke QA",
            "Test Execution & Bug Report",
            "Retest & Regression",
            "UAT Support & Sign-Off",
            "Post-Release Sanity Check",
          ]}
        />
        <aside>
          <strong>Shift-left.</strong> Tanyakan sejak membaca requirement apakah calon mahasiswa yang tepat
          berulang tahun ke-15 boleh mendaftar. Setelah rilis, cek akses form sesuai izin tim.
        </aside>
        <h3>Siapa yang kamu ajak bicara?</h3>
        <Cards
          items={[
            ["QA Manual / QC", "Menguji batas umur dan merekam hasil."],
            [
              "Developer Frontend & Backend",
              "FE menangani pesan tanggal. Pada produk terhubung, BE memeriksa ulang input API.",
            ],
            ["PM / Product Owner / Business Analyst", "Menyepakati syarat umur dan prioritas pendaftaran."],
            ["UI/UX Designer", "Membuat status wajib dan opsional mudah dibedakan."],
            ["Tech Lead / QA Lead", "Meninjau risiko dan cakupan regresi."],
            ["DevOps / SRE", "Menyiapkan build dan memantau gangguan akses."],
            ["Business User / End User", "Panitia dan calon mahasiswa menilai apakah bukti sudah berguna."],
          ]}
        />
        <h3>Empat tempat menjalankan aplikasi</h3>
        <Flow steps={["DEV", "QA / SIT", "STAGING / PREPROD (UAT)", "PRODUCTION (PROD)"]} />
        <Table
          head={["Lingkungan", "Akses dan data", "Tujuan", "Risiko"]}
          rows={[
            ["DEV", "Dev, data dummy", "Cek fungsi umur lokal", "Rendah, sering berubah"],
            ["QA / SIT", "QA dan Dev, data tes", "Cek form sampai bukti antar modul", "Sedang, dipakai bersama"],
            [
              "Staging / UAT",
              "QA, PM dan panitia, data sintetis mirip produksi",
              "Latihan penerimaan sebelum rilis",
              "Tinggi, dasar keputusan rilis",
            ],
            [
              "Production",
              "Pendaftar dan petugas berizin, data asli",
              "Operasi pendaftaran resmi",
              "Sangat tinggi, berdampak langsung",
            ],
          ]}
        />
        <aside>
          Jangan pernah eksperimen bug destruktif di Production! Gunakan data fiktif di arena latihan ini.
        </aside>
      </Chapter>
      <Chapter n={3}>
        <Flow
          steps={[
            "Fungsi umur · UT",
            "Modul form · FUT",
            "Integrasi · SIT",
            "Perjalanan penuh · E2E",
            "Penerimaan · UAT",
          ]}
        />
        <p>
          Istilah FUT bisa berbeda antar tim, termasuk di perbankan. Ada yang memakai Functional Unit Testing untuk
          cek awal per modul oleh Dev, ada yang menyebut uji fitur oleh QA sebagai Functional Testing. Sepakati
          batasnya sebelum mulai.
        </p>
        <Table
          head={["Jenis tes", "Yang dibuktikan", "Penanggung jawab", "Lokasi"]}
          rows={[
            [
              "UT · Unit Testing",
              "Fungsi hitung umur mengembalikan 15 tepat pada ulang tahun.",
              "Developer",
              "Lokal / CI / Dev",
            ],
            [
              "FUT · Functional Unit Testing / Functional Testing",
              "Modul input menolak umur 14 sesuai spesifikasi sebelum integrasi.",
              "Developer untuk FUT awal, QA untuk fungsi fitur",
              "Dev / QA",
            ],
            [
              "SIT · System Integration Testing",
              "Di produk terhubung, cocokkan nomor dari API dengan DB dan layanan notifikasi. Di arena, cocokkan form dengan JSON lokal.",
              "QA dibantu Dev dan tim integrasi",
              "QA / SIT",
            ],
            [
              "UAT · User Acceptance Testing",
              "Panitia memastikan bukti cukup untuk proses penerimaan.",
              "Business User / PM / Client didampingi QA",
              "Staging / UAT",
            ],
            [
              "Regression Testing",
              "Setelah perubahan tanggal, pastikan alur alamat lama tetap jalan.",
              "QA Manual dan Automation",
              "QA / Staging",
            ],
            [
              "E2E · End-to-End Testing",
              "Buka form → unduh template → isi → unggah → kirim → terima nomor REG.",
              "QA Manual dan Automation",
              "QA / Staging",
            ],
          ]}
        />
        <aside>
          Smoke mengecek build layak diuji lewat satu pendaftaran. Sanity berfokus pada area yang berubah, misalnya
          tanggal lahir. Retesting mengulang kasus umur yang gagal. Regression mencari efek samping di fitur lama
          seperti salin alamat.
        </aside>
      </Chapter>
      <Chapter n={4}>
        <div className="qa-nest">
          <b>Test Plan</b> · Uji pendaftaran di SIT hari Senin. Risiko utamanya gagal kirim. Selesai bila semua TC
          High lulus dan tidak ada Blocker.
          <div>
            <b>Test Scenario</b> · Periksa syarat usia.
            <div>
              <b>Test Case</b> · Tolak peserta sehari sebelum ulang tahun ke-15.
              <div>
                <b>Test Steps</b> · 1. Auto-Fill. 2. Ganti tanggal lahir. 3. Kirim dan cek pesan usia.
              </div>
            </div>
          </div>
        </div>
        <h3>Panduan mengisi sheet</h3>
        <Table head={["Kolom", "Makna", "Contoh baik", "Hindari"]} rows={columns} />
        <p>
          Simpan Severity di Defect Log bersama Bug ID. Kalau memakai satu sheet, tambahkan kolom Severity untuk
          hasil Failed yang terkait cacat.
        </p>
        <h3>Dari aturan ke data uji</h3>
        <p>
          <b>Equivalence Partitioning (EP)</b> membagi data menurut perilaku yang diharapkan. Ambil contoh dari
          tiap kelompok dengan ukuran sama.
        </p>
        <Flow steps={["Diterima · PDF, PNG, JPG, JPEG", "Ditolak · EXE, ZIP, TXT"]} />
        <p>
          <b>Boundary Value Analysis (BVA)</b> menguji tepat di batas dan di sebelahnya. Buat input lain tetap
          valid.
        </p>
        <Table
          head={["Aturan", "Di bawah", "Di batas", "Di atas"]}
          rows={[
            ["Telepon 10–14 digit", "9 ✗", "10 ✓ dan 14 ✓", "15 ✗"],
            ["File maksimal 2 MB", "1,9 MB ✓", "2,0 MB ✓", "2,1 MB ✗"],
            ["Minimal 15 tahun", "H-1 ulang tahun ✗", "Hari ulang tahun ✓", "H+1 ✓"],
          ]}
        />
        <h3>Checklist menulis test case</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {[
            "Satu tujuan, misalnya format email.",
            "Pakai budi@example.com sebagai data konkret.",
            "Tulis hasil terukur, misalnya nomor REG tampil.",
            "Pastikan teman bisa mengulang dari form kosong.",
            "Pisahkan alamat valid dan alamat terlalu pendek.",
            "Urutkan ID mulai TC-REG-001.",
          ].map((item) => (
            <li key={item}>✓ {item}</li>
          ))}
        </ul>
      </Chapter>
      <Chapter n={5}>
        <p>
          Geser tabel untuk melihat semua kolom. Pilih baris lewat filter, lalu salin TSV langsung ke sel A1 Google
          Sheets atau Excel. Hasil di sini adalah contoh simulasi.
        </p>
        <Sheet />
        <aside>
          <b>TC-REG-010 · Passed.</b> Pada negative test, sistem berhasil menolak input salah sesuai ekspektasi!
          Bandingkan dengan TC-REG-006 saat Mode Bug menerima email tanpa @.
        </aside>
        <Link className={link} href={form} data-testid="qa-sheet-form-link">
          {t("Coba di Form Mahasiswa", "Try the form")} →
        </Link>
      </Chapter>
      <Chapter n={6}>
        <Cards
          items={[
            ["Not Run", "Belum mulai uji email."],
            ["In Progress", "Baru mencoba satu dari tiga tipe file."],
            ["Passed", "Sesuai harapan, termasuk penolakan EXE."],
            ["Failed", "Email tanpa @ lolos padahal harus ditolak."],
            ["Blocked", "Belum bisa uji unggah karena form tidak terbuka."],
            ["Skipped", "Sengaja dilewati. Wajib isi Remark, misalnya sertifikat keluar dari scope."],
          ]}
        />
        <h3>Dari kesalahan sampai gejala</h3>
        <Cards
          items={[
            ["Error", "Manusia keliru menulis regex email."],
            [
              "Bug / Defect",
              "Sering dipakai bergantian. Defect berarti hasil menyimpang dari syarat. Bug adalah cacat yang ditemukan di kode atau fitur, seperti aturan email longgar.",
            ],
            ["Failure", "Gejala saat berjalan. Misalnya tombol Kirim tidak bisa diklik meski email valid."],
            [
              "Blocker vs Blocked",
              "Blocker menghentikan alur utama, seperti crash saat kirim. Blocked adalah status TC yang terhambat, termasuk karena server mati atau data belum siap.",
            ],
          ]}
        />
        <h3>Severity × Priority</h3>
        <p>
          QA biasanya menilai dampak teknis. Critical (Blocker) menghentikan daftar, Major merusak validasi utama,
          Minor mengganggu dengan jalan alternatif, Cosmetic / Low hanya soal tampilan.
        </p>
        <p>
          PM, Lead atau bisnis menentukan urgensi. High perlu segera, Medium masuk jadwal dekat, Low bisa menunggu.
          Cek siapa yang terkena dan kapan form dipakai.
        </p>
        <Table
          head={["Severity ↓", "Priority High", "Priority Low"]}
          rows={[
            [
              "Critical",
              "Submit crash untuk semua peserta aktif.",
              "Arsip tahun lalu tidak bisa dibuka sama sekali, tapi tidak dipakai batch ini.",
            ],
            [
              "Cosmetic",
              "Nama kampus salah di header saat peluncuran.",
              "Tepi tombol Batal meleset 2 px di layar kecil.",
            ],
          ]}
        />
        <h3>Defect Life Cycle · siapa mengubah status?</h3>
        <Flow
          steps={[
            "New · QA",
            "Assigned · QA Lead / PM",
            "Open / In Progress · Dev",
            "Fixed / Ready for Retest · Dev",
            "Retest · QA",
            "Closed · QA jika lolos",
          ]}
        />
        <aside>Cabang BUG-001 bila hasilnya berbeda</aside>
        <Cards
          items={[
            ["Reopened", "QA masih bisa mengirim email salah setelah fix."],
            ["Deferred", "PM menunda perbaikan ke rilis berikutnya."],
            ["Rejected / Not a Bug", "Dev atau PM menunjukkan syarat bahwa Mode Bug sengaja longgar."],
            ["Duplicate", "QA menghubungkan laporan kedua ke tiket email pertama."],
            ["Blocked", "Dev menunggu perubahan pustaka validasi."],
          ]}
        />
        <h3>Bug report · dari bukti ke tindakan</h3>
        <p>
          Tulis ID dan dampak di awal. Sertakan lingkungan, cara mengulang, harapan, hasil, bukti dan PIC. Contoh
          ini memperlakukan Mode Bug sebagai temuan latihan.
        </p>
        <Messages items={bugReport} id="bug" />
      </Chapter>
      <Chapter n={7}>
        <h3>WhatsApp · satu pesan, satu permintaan</h3>
        <p>
          Gunakan contoh sesuai kondisi build. Ganti PIC, angka dan tautan contoh dengan bukti yang sudah
          disamarkan sebelum mengirim.
        </p>
        <Messages items={whatsapp} id="wa" />
        <h3>Email resmi · siapa perlu bertindak?</h3>
        <aside>
          <b>To</b> · PM / Product Owner, PIC Developer / Dev Lead dan QA Lead yang perlu mengambil tindakan.
          <br />
          <b>Cc</b> · Engineering Manager, BA, UI/UX, stakeholder UAT dan DevOps/SRE bila ada masalah environment.
          <br />
          <b>Subject</b> · [QA Report][SIT/UAT][Nama Fitur][Env] Status — DD Mon YYYY
        </aside>
        <Messages items={emails} id="email" />
      </Chapter>
      <Chapter n={8}>
        <Glossary />
        <h3>Checklist hari pertama</h3>
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            <Link className={link} href={form} data-testid="qa-check-form">
              Buka Form Pendaftaran Mahasiswa
            </Link>
          </li>
          <li>
            <Csv all />
          </li>
          <li>Nyalakan Mode Simulasi Bug dan tulis minimal tiga bug report.</li>
          <li>
            <Link className={link} href={practiceHref(locale, "/api")} data-testid="qa-check-api">
              Lanjut ke API Workbench →
            </Link>
          </li>
          <li>
            <Link
              className={link}
              href={locale === "en" ? "/interview?lang=en" : "/interview"}
              data-testid="qa-check-interview"
            >
              Cek Bank Soal Interview QA →
            </Link>
          </li>
        </ol>
      </Chapter>
    </article>
  );
}
