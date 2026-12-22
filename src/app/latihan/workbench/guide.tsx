import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLab } from "../client";

import { Jump } from "./jump";
export const methods = ["GET","POST","PUT","PATCH","DELETE","HEAD"];
export function Method({ name }: { name: string }) {
  return <span className="verb" data-method={name}>{name}</span>;
}

export function Guide({ done, choose, authorize, clear }: {
  done: number; choose: (tag: string) => void; authorize: () => void; clear: () => void;
}) {
  const { t, href, profile, count } = useLab();
  const [open, setOpen] = useState(-1);
  const steps = [
    [t("Kenali & Ambil Token","Get a token"), t("Masuk via Akun lab atau POST login.","Use your lab account or POST login."), t("Pilih endpoint Auth ↓","Choose Auth ↓")],
    ["Authorize Workbench", t("Aktifkan sesi atau pasang Bearer.","Use your session or a Bearer token."), t("Buka Authorize","Open Authorize")],
    [t("Uji Skenario Positif & Negatif","Test both outcomes"), t("Coba katalog, limit=101 atau edit seed.","Try the catalog, limit=101 or editing a seed."), t("Lihat endpoint ↓","View endpoints ↓")],
    [t("Buktikan di UI & Performance","Verify UI & performance"), t("Catat ms lalu buka Shop, Keranjang atau Orders.","Note latency then visit Shop, Cart or Orders."), t("Cek di Shop →","Check Shop →")],
  ];
  const topics = [
    [t("Apa itu REST API & OpenAPI?","What are REST APIs & OpenAPI?"), t("REST API menghubungkan UI dan server lewat HTTP. OpenAPI adalah peta operasi yang bisa diimpor ke Postman. Seperti Swagger, konsol ini bisa langsung mengirim contoh.","REST APIs connect the UI and server over HTTP. OpenAPI maps operations for import into Postman. Like Swagger, this console runs examples directly.")],
    [t("Apa itu Endpoint & Method?","What are endpoints & methods?"), t("Endpoint adalah alamat tujuan. Method menentukan apakah kita membaca, menambah, mengganti, mengubah, menghapus, atau hanya mengecek header.","An endpoint is a destination. Methods let us read, create, replace, edit, delete or check headers.")],
    [t("Apa itu Authorize, Bearer Token & Request Body?","What are authorization, Bearer tokens & bodies?"), t("Authorize memasang bukti sesi di header. Rahasiakan token seperti kata sandi. Body berisi data JSON yang ingin dikirim.","Authorize sets the session credential in a header. Keep tokens private like passwords. A body carries the JSON you send.")],
    [t("Kamus Cepat Status Code","Status code cheat sheet"), "200 OK · 201 Created · 204 No Content · 400 Bad Request · 401 Unauthorized · 403 Forbidden · 404 Not Found"],
  ];
  return <>
    <header className="grid items-center gap-8 py-5 lg:grid-cols-[1.25fr_1fr]">
      <div className="space-y-5">
        <p className="font-mono text-xs font-bold tracking-wider text-accent">— API PLAYGROUND · {t("TERHUBUNG KE SHOP","CONNECTED TO SHOP")}</p>
        <h1 className="font-display text-[clamp(2rem,5vw,4.5rem)] leading-[1.04] font-bold tracking-tight">{t("Uji endpoint.","Test endpoints.")}<br/>{t("Buktikan di","Verify in")} <span className="text-accent">Shop.</span></h1>
        <p className="max-w-xl text-lg text-muted">{t("Latihan API nggak berhenti di status 200. Kirim request langsung dari browser, cek validasi JSON dan token, lalu lihat hasilnya ikut berubah di UI Shop & Orders.","Go beyond status 200. Send requests from your browser, validate JSON and tokens, then check the results in Shop & Orders.")}</p>
        <div className="row">
          <Button asChild><a href="#api-workbench" data-testid="api-start-link" onClick={event => {
            event.preventDefault();
            document.getElementById("api-workbench")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
          }}>{t("Mulai praktik API ↓","Start practicing ↓")}</a></Button>
          <Button asChild variant="outline"><Link href={href("/shop")} data-testid="api-shop-link">{t("Buka UI Shop →","Open Shop →")}</Link></Button>
          <a download="practice.json" href="/api/practice/openapi.json" className="action" data-testid="api-openapi-link">{t("Unduh","Download")} OpenAPI JSON</a>
        </div>
        <div className="row text-xs text-muted" data-testid="api-context-strip">
          <span>{t("Sesi","Session")}: {profile?.name ?? t("Belum login","Signed out")}</span>
          <span>{t("Keranjang","Cart")}: {count} item</span><span>Base: Same-Origin Sandbox</span>
        </div>
      </div>
      <div className="terminal sample space-y-6 p-5 font-mono text-sm shadow-xl sm:p-7">
        <div className="row justify-between text-xs text-slate-300"><span>● ● ●　{t("CONTOH","EXAMPLE")}</span><span className="text-emerald-300">✓ Synced with Shop</span></div>
        <Link prefetch={false} data-testid="api-catalog-json-link" href="/api/practice/products" className="block underline-offset-4 hover:underline"><Method name="GET"/> /api/practice/products</Link>
        <div className="border-t border-slate-700 pt-5 text-emerald-300">↳ 200 OK · 42 ms</div>
        <div>{"{"}<br/>　<span className="text-sky-300">&quot;success&quot;</span>: true,<br/>　<span className="text-sky-300">&quot;meta&quot;</span>: {"{"} {'"limit": 10, "offset": 0, "total": 24'} {"}"}<br/>{"}"}</div>
      </div>
    </header>
    <Jump/>
    <section id="flow" className="panel">
      <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title,copy,label],i) => <li key={i} className="step flex flex-col gap-2" data-testid={"api-step-" + (i+1)}>
          <div className="row font-mono text-sm font-bold text-accent">0{i+1} {Boolean(done & (1<<i)) && t("Selesai ✓","Done ✓")}</div>
          <h2 className="font-semibold">{title}</h2><p className="grow text-sm text-muted">{copy}</p>
          {i === 3 ? <Link className="action" href={href("/shop")}>{label}</Link> :
            <button className="action text-left" onClick={() => i === 1 ? authorize() : choose(i ? "Products" : "Auth")}>{label}</button>}
        </li>)}
      </ol>
      {!!done && <button className="action mt-4" data-testid="api-reset-checklist-button" onClick={clear}>Reset checklist</button>}
    </section>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="panel"><h2 className="mb-3 text-lg font-bold">{t("Mini glosarium","Mini glossary")}</h2>
        {topics.map(([title,copy],i) => <div key={i} className="border-t border-rule">
          <button className="flex w-full justify-between gap-2 py-3 text-left text-sm font-semibold" data-testid={"api-topic-" + i} aria-expanded={open===i} onClick={() => setOpen(open===i?-1:i)}>{title}<span>{open===i?"−":"+"}</span></button>
          <div className="answer" aria-hidden={open!==i}><div className="overflow-hidden text-sm text-muted"><p className="pb-3">{copy}</p>{i===1 && <div className="row pb-3">{methods.map(name => <Method key={name} name={name}/>)}</div>}</div></div>
        </div>)}
      </section>
      <aside className="panel space-y-3 text-sm"><h2 className="text-lg font-bold">{t("Jangan panik ketemu error merah","Troubleshoot errors")}</h2>
        {[
          ["401 Unauthorized", t("Sesi kosong atau habis. Pasang token dari akun lab yang sama.","Missing or expired session. Use the same lab account.")],
          ["403 SEED_PRODUCT_READONLY", t("Produk bawaan dikunci agar semua peserta bisa berlatih.","Seed products stay locked for every learner.")],
          ["400 Validation Error", t("Cek JSON dan parameter. limit=101 melewati batas 100.","Check JSON and parameters. limit=101 exceeds 100.")],
        ].map(([code,tip]) => <p key={code} className="text-muted"><strong className="block font-mono text-accent">{code}</strong>{tip}</p>)}
      </aside>
    </div>
  </>;
}
