import { bannerSlots, feedbackCategories } from "@/lib/public-submissions";
import { PublicShell } from "./public-shell";
import type { Locale } from "./shell";

const field = "mt-1 block w-full rounded-lg border border-rule bg-paper px-3 py-2 text-ink focus-visible:outline-focus";

export async function SubmissionPage({ kind, locale }: { kind: "feedback" | "ad_request"; locale: Locale }) {
  const ad = kind === "ad_request";
  const en = locale === "en";
  const title = ad ? (en ? "Advertise with us" : "Kerja Sama Iklan") : (en ? "Send feedback" : "Kirim Feedback");
  return PublicShell({ locale, children: <>
    <div className="mx-auto max-w-3xl space-y-4 py-8">
      <h1 className="font-display text-3xl font-bold">{title}</h1>
      <form method="post" action="/api/public/submissions" data-public-submission={kind} className="grid gap-4 rounded-card border border-rule bg-card p-5 sm:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>{en ? "Name" : "Nama"}<input name="name" autoComplete={ad ? "organization" : "name"} required minLength={2} maxLength={120} className={field}
            placeholder={ad ? (en ? "Advertiser / company / brand" : "Pengiklan / perusahaan / brand") : undefined} /></label>
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} className={field} /></label>
          {ad && <label>{en ? "Phone / WhatsApp" : "No. HP / WhatsApp"}<input name="phone" type="tel" autoComplete="tel" required maxLength={30} className={field} /></label>}
          <label>{ad ? (en ? "Ad placement" : "Posisi Penayangan Iklan") : (en ? "Category" : "Kategori Masukan")}
            <select name="category" required className={field}>
              {ad ? Object.entries(bannerSlots).map(([key, [label, sizes]]) => <option key={key} value={key} data-banner-size={sizes}>{label}</option>)
                : feedbackCategories.map((label) => <option key={label}>{label}</option>)}
            </select>
          </label>
        </div>
        {ad && <section className="rounded-lg border border-rule bg-paper p-4 text-sm">
          <h2 className="font-semibold">{en ? "Banner dimensions" : "Ukuran banner yang disarankan"}</h2>
          <p data-slot-size aria-live="polite" className="my-2 text-lg font-semibold text-accent">{bannerSlots.top[1]}</p>
          <table className="w-full text-left">
            <thead><tr><th scope="col">{en ? "Placement" : "Posisi"}</th><th scope="col">{en ? "Dimensions" : "Ukuran"}</th></tr></thead>
            <tbody>{Object.values(bannerSlots).map(([label, sizes]) => <tr key={label} className="border-t border-rule">
              <th scope="row" className="py-1 font-medium">{label}</th><td>{sizes}</td>
            </tr>)}</tbody>
          </table>
          <p className="mt-2 text-muted">.png, .jpg, .webp, .gif · {en ? "Up to 2 MB" : "Maksimal 2 MB"}</p>
        </section>}
        <label>{ad ? (en ? "Description" : "Deskripsi") : (en ? "Your feedback" : "Deskripsi Saran & Masukan")}
          <textarea name="body" required minLength={10} maxLength={4000} rows={6} className={field}
            placeholder={ad ? (en ? "Product or service, destination URL, planned dates and duration" : "Produk atau jasa, URL tujuan klik, tanggal dan durasi penayangan") : undefined} />
        </label>
        <label hidden aria-hidden="true">Company<input name="company" tabIndex={-1} autoComplete="off" /></label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled className="rounded-lg bg-accent px-4 py-2 font-semibold text-[var(--color-on-accent)] disabled:opacity-60">
            {ad ? (en ? "Submit request" : "Kirim Pengajuan") : title}
          </button>
          <p data-submission-status role="status" className="text-sm text-muted" />
        </div>
        <noscript>{en ? "Enable JavaScript to send this form." : "Aktifkan JavaScript untuk mengirim formulir."}</noscript>
      </form>
    </div>
    <script src="/public-submissions.js" type="module" defer />
  </> });
}
