import { ShellScript } from "../shell-script";
import Script from "next/script";
import { publicPageMetadata } from "@/lib/public-seo";
import { PublicShell } from "../public-shell";
export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicPageMetadata("Privasi", "Kebijakan privasi untuk komentar, reaksi, dan formulir di blog Learn with Riko.", "/privacy");
}
export default function Privacy() {
  return <PublicShell><section className="mx-auto max-w-2xl space-y-4 py-12">
    <header className="public-open"><span className="public-eyebrow">Kebijakan</span><h1 className="public-title text-accent">Privasi</h1></header>
    <p>Jika kamu berlangganan, kami menyimpan alamat email dan status persetujuan. Setelah konfirmasi, kami mengirim ringkasan artikel baru paling banyak sekali sehari. Gunakan tautan berhenti di email untuk menonaktifkannya.</p>
    <p>Email komentar digunakan untuk moderasi. Nama, isi komentar yang disetujui, dan tautan situs dapat terlihat oleh pembaca.</p>
    <p>Blog menyimpan hash IP untuk membatasi spam. Cloudflare Turnstile memverifikasi pengiriman komentar.</p>
    <p>Blog memakai cookie pengunjung pihak pertama dan hash dari karakteristik browser serta IP untuk menghitung pembaca, menyimpan reaksi, dan membatasi kiriman berulang.</p>
    <p>Nama, email, dan nomor WhatsApp dari formulir feedback atau kerja sama iklan dipakai pengelola untuk menindaklanjuti kiriman.</p>
    <p>Untuk meminta penghapusan data, hubungi pengelola melalui kontak di <a className="text-accent underline" href="https://learnwithriko.my.id">portofolio</a>.</p>
  </section>
    <Script src="/public-translate.js" strategy="afterInteractive" />
    <ShellScript />
  </PublicShell>;
}
