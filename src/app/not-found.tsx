/* eslint-disable @next/next/no-html-link-for-pages -- Public navigation uses document links. */
import { Shell } from "./(public)/shell";
export default function NotFound() {
  return <Shell><section className="space-y-3 py-16"><h1 className="font-display text-3xl font-bold">Halaman tidak ditemukan</h1>
    <a href="/" className="text-accent underline">Kembali ke artikel</a></section></Shell>;
}
