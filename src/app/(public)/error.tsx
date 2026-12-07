"use client";
import { Shell } from "./shell";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Shell><section className="space-y-3 py-16"><h1 className="font-display text-3xl font-bold">Halaman belum dapat dimuat</h1>
    <button className="text-accent underline" onClick={reset}>Coba lagi</button></section></Shell>;
}
