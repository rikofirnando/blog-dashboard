import { Icon, type IconName } from "@/components/ui/icon";
import { bannerSlots, feedbackCategories, submissionLimits } from "@/lib/public-submissions";
import { PageBanner } from "./public-ui";
import { PublicShell } from "./public-shell";
import type { Locale } from "./shell";

const categoryLabels = ["Design & Appearance", "Blog Features", "Articles & Content", "Bug Report", "Other"];
const placementLabels = { top: "Top", middle: "Middle", bottom: "Bottom", right: "Right (desktop)" };

function Field({ id, label, icon, children, multiline = false }: {
  id: string; label: string; icon: IconName; children: React.ReactNode; multiline?: boolean;
}) {
  return <div className="public-form-field">
    <label htmlFor={id}>{label}</label>
    <div className="public-field-control" data-multiline={multiline || undefined}><Icon name={icon} />{children}</div>
  </div>;
}

export function SubmissionPage({ kind, locale }: { kind: "feedback" | "ad_request"; locale: Locale }) {
  const ad = kind === "ad_request";
  const en = locale === "en";
  const title = ad ? en ? "Advertise with us" : "Mau Iklan" : "Feedback";
  const page = ad ? "advertise" : "feedback";
  return PublicShell({ locale, currentPath: ad ? "/mau-iklan" : "/feedback", children: <div className="public-contact-layout">
    <PageBanner icon={ad ? "megaphone" : "comment"} title={title}
      description={ad ? en ? "Reach readers interested in technology and engineering. Choose one or more placements and tell us about your campaign."
        : "Jangkau pembaca yang tertarik pada teknologi dan engineering. Pilih posisi iklan dan ceritakan rencana kampanye Anda."
        : en ? "Have a suggestion or found something that needs fixing? Tell us about it."
          : "Punya saran atau menemukan sesuatu yang perlu diperbaiki? Ceritakan kepada kami."} />
    <form method="post" action="/api/public/submissions" data-public-submission={kind} data-testid={page + "-contact-form"} className="public-submission" aria-label={title}>
      <div className="public-form-grid">
        <Field id="submission-name" label={en ? "Name" : "Nama"} icon="person">
          <input id="submission-name" name="name" autoComplete={ad ? "organization" : "name"} required
            minLength={submissionLimits.name.min} maxLength={submissionLimits.name.max}
            placeholder={ad ? en ? "Advertiser / company / brand" : "Pengiklan / perusahaan / brand" : undefined} />
        </Field>
        <Field id="submission-email" label="Email" icon="mail">
          <input id="submission-email" name="email" type="email" autoComplete="email" spellCheck={false} required maxLength={submissionLimits.email} />
        </Field>
        {ad && <Field id="submission-phone" label={en ? "Phone / WhatsApp" : "No. HP / WhatsApp"} icon="phone">
          <input id="submission-phone" name="phone" type="tel" autoComplete="tel" required maxLength={submissionLimits.phone} />
        </Field>}
      </div>
      {ad ? <fieldset className="public-slots" data-testid="advertise-placements-fieldset">
        <legend className="font-semibold">{en ? "Ad placement" : "Posisi Penayangan Iklan"}</legend>
        <div className="public-slot-grid">
          {(Object.keys(bannerSlots) as (keyof typeof bannerSlots)[]).map((key) => {
            const [label, sizes] = bannerSlots[key];
            return <label key={key} className="public-slot">
              <input className="sr-only" type="checkbox" name="positions" value={key} data-testid={`advertise-${key}-checkbox`} />
              <span className="public-slot-card" data-placement-label={en ? placementLabels[key] : label}>
                <span className="public-slot-wireframe" data-slot={key} aria-hidden="true"><i /><i /><i /></span>
                <span className="public-slot-name">{en ? placementLabels[key] : label}<span className="public-slot-selected" aria-hidden="true"><Icon name="check" small /></span></span>
                <span className="public-slot-sizes">{sizes.split(" / ").map((size) => <span className="public-count" key={size}>{size}</span>)}</span>
              </span>
            </label>;
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" data-slots-all data-testid="advertise-select-all-button" className="public-button public-secondary">{en ? "Select all slots" : "Pilih Semua Slot"}</button>
          <button type="button" data-slots-reset data-testid="advertise-reset-button" className="public-button public-secondary">{en ? "Clear selection" : "Reset Pilihan"}</button>
        </div>
        <div className="mt-3 rounded-lg border border-rule bg-paper p-3" aria-live="polite" aria-atomic="true" data-testid="advertise-placements-summary">
          <p className="font-semibold">{en ? "Selected placements" : "Posisi terpilih"}</p>
          <p className="text-sm text-muted" data-slots-empty>{en ? "Select at least one slot." : "Pilih minimal satu slot."}</p>
          <ul className="space-y-1" data-slots-summary />
        </div>
        <p className="mt-3 text-sm text-muted">.png, .jpg, .webp, .gif · {en ? "Up to 2 MB" : "Maksimal 2 MB"}</p>
      </fieldset> : <Field id="submission-category" label={en ? "Category" : "Kategori Masukan"} icon="tag">
        <select id="submission-category" name="category" required data-testid="feedback-category-select">
          {feedbackCategories.map((label, index) => <option key={label} value={label}>{en ? categoryLabels[index] : label}</option>)}
        </select><span className="public-field-chevron"><Icon name="chevron" small /></span>
      </Field>}
      <div>
        <Field id="submission-body" label={ad ? en ? "Description" : "Deskripsi" : en ? "Your feedback" : "Deskripsi Saran & Masukan"}
          icon="compose" multiline>
          <textarea id="submission-body" name="body" required minLength={submissionLimits.body.min} maxLength={submissionLimits.body.max}
            rows={6} aria-describedby="submission-counter"
            placeholder={ad ? en ? "Product or service, destination URL, dates, and duration…" : "Produk atau jasa, URL tujuan, tanggal, dan durasi penayangan…" : undefined} />
        </Field>
        <p id="submission-counter" data-submission-counter className="mt-2 text-right text-sm tabular-nums text-muted">0 / {submissionLimits.body.max}</p>
      </div>
      <label hidden aria-hidden="true">Company<input name="company" tabIndex={-1} autoComplete="off" /></label>
      <div className="public-submission-actions">
        <button type="submit" disabled className="public-button public-primary" data-testid={page + "-submit-button"}>
          <span data-submission-idle>{ad ? en ? "Submit request" : "Kirim Pengajuan" : en ? "Send feedback" : "Kirim Feedback"}</span>
          <span data-submission-idle><Icon name="arrow" /></span>
          <span data-submission-loading hidden><i className="public-spinner" aria-hidden="true" />{en ? "Sending…" : "Mengirim…"}</span>
        </button>
        <p data-submission-status role="status" className="text-sm text-muted empty:hidden" />
      </div>
      <div role="status" aria-atomic="true" className="public-submission-result">
        <div data-submission-success className="public-submission-success" hidden>
          <span className="public-icon-tile"><Icon name="check" /></span>
          <p>{en ? "Thank you. We received your submission." : "Terima kasih. Kiriman Anda sudah diterima."}</p>
        </div>
      </div>
      <noscript>{en ? "Enable JavaScript to send this form." : "Aktifkan JavaScript untuk mengirim formulir."}</noscript>
    </form>
    <script src="/public-submissions.js" type="module" defer />
  </div> });
}
