import Script from "next/script";
import { PublicShell } from "../public-shell";
export const dynamic = "force-dynamic";
export const metadata = { title: "Privasi · Blog Dashboard" };
export default function Privacy() {
  return <PublicShell><section className="mx-auto max-w-2xl space-y-4 py-12">
    <h1 className="font-display text-3xl font-bold">Privasi</h1>
    <p>Email komentar digunakan untuk moderasi. Nama, isi komentar yang disetujui, dan tautan situs dapat terlihat oleh pembaca.</p>
    <p>Blog menyimpan hash IP untuk membatasi spam. Cloudflare Turnstile memverifikasi pengiriman komentar.</p>
    <p>Blog memakai cookie pengunjung pihak pertama dan hash dari karakteristik browser serta IP untuk menghitung pembaca, menyimpan reaksi, dan membatasi kiriman berulang.</p>
    <p>Nama, email, dan nomor WhatsApp dari formulir feedback atau kerja sama iklan dipakai pengelola untuk menindaklanjuti kiriman.</p>
    <p>Untuk meminta penghapusan data, hubungi pengelola melalui kontak di <a className="text-accent underline" href="https://learnwithriko.my.id">portofolio</a>.</p>
  </section>
    <Script src="/public-translate.js" strategy="afterInteractive" />
    <Script src="/public-shell.js" strategy="afterInteractive" />
  </PublicShell>;
}
