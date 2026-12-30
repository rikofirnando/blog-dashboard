"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { ImagePlus, Mail, MessageCircle, Search } from "lucide-react";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Card } from "@/components/ui/surface";
import { dashboardNumber } from "@/lib/dashboard-format";
import { bannerSlots, deliverySettingsInput, readAdPositions } from "@/lib/public-submissions";
import type { inboxEntries } from "@/server/services/public-submissions";
import { dateLabel, field, request, selectAlignedField } from "./client";
import { LoadState } from "./ui/feedback";
import { ReplyButtons } from "./ui/reply-buttons";
import { useDashboardEnglish } from "./language";
import { StatusBadge } from "./status-badge";

type Inbox = Awaited<ReturnType<typeof inboxEntries>>;
export type InboxRow = Inbox["rows"][number];
const labels = { new: "Baru", replied: "Sudah Dibalas", archived: "Diarsipkan", approved: "Disetujui", rejected: "Ditolak" };

const filterLabel = "mb-1.5 block text-xs font-medium text-muted";

export function SubmissionInbox({ inbox, page, ad = false, focus, onBanner }: {
  inbox: Inbox; page: number; ad?: boolean; focus?: string; onBanner?: (entry: InboxRow) => void;
}) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const { rows, newCount, pages } = inbox;
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selected, select] = useState<string>();
  const [mobileOpen, openMobile] = useState(ad && !!focus);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const [failed, setFailed] = useState(false);
  const [reply, setReply] = useState<{ entry: InboxRow; channel: "email" | "whatsapp"; id: string }>();
  const [replyBody, setReplyBody] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const filters = ad ? ["new", "replied", "approved", "rejected"] as const : ["new", "replied", "archived"] as const;
  const phrase = query.trim().toLowerCase();
  const visible = rows.filter(row => (!filter || row.status === filter) &&
    (ad || !category || row.category === category) &&
    (!phrase || (ad ? [row.name, row.email] : [row.name, row.email, row.body, row.category])
      .some(value => value?.toLowerCase().includes(phrase))));
  const current = visible.find((row) => row.id === (selected ?? focus)) ??
    visible.find((row) => row.status === "new") ?? visible[0];

  const hasFilters = !!(phrase || category || filter);
  const resetLabel = en ? "Reset filters" : "Reset filter";
  const statusFilter = (
    <SingleSelect variant="surface" className="block w-full min-w-0"
      data-testid={ad ? undefined : "feedback-status-filter"} value={filter} onValueChange={setFilter}>
      <option value="">{en ? "All" : "Semua"}</option>
      {filters.map((status) => <option key={status} value={status}>{ad ? adStatusLabel(status) : labels[status]}</option>)}
    </SingleSelect>
  );

  function adStatusLabel(status: keyof typeof labels) {
    if (!en) return status === "replied" ? "Dibalas" : labels[status];
    return { new: "New", replied: "Replied", approved: "Approved", rejected: "Rejected", archived: "Archived" }[status];
  }

  function resetFilters() {
    setQuery("");
    setCategory("");
    setFilter("");
  }

  async function update(payload: object) {
    setBusy(true);
    setFailed(false);
    setMessage("");
    try {
      const result = await request<{ delivery?: string; href?: string }>("/api/admin/submissions", "PATCH", payload);
      if (result.href) setLink(result.href);
      else { setReply(undefined); setMessage(result.delivery === "sent" ? "Balasan dikirim." : "Status diperbarui."); }
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Perubahan belum dapat disimpan.");
    } finally { setBusy(false); }
  }

  function details(entry: InboxRow) {
      const slots = ad ? readAdPositions(entry.positions, entry.category) : [];
      const emailHref = !ad && entry.email && deliverySettingsInput.shape.email.safeParse(entry.email).success
        ? "mailto:" + encodeURIComponent(entry.email).replace("%40", "@") : undefined;
      const Container = ad ? "div" : Card;
      return <Container key={entry.id} className={ad ? "min-w-0 break-words" : `scroll-mt-24 break-words rounded-xl p-5 shadow-sm sm:p-6 ${entry.id === focus ? "border-accent" : ""}`}>
        {ad ? <dl className="grid gap-4 text-sm">
          <div>
            <dt className="mb-1.5 font-medium text-muted">{en ? "Contact" : "Kontak"}</dt>
            <dd>{entry.email}{entry.phone && <span className="block">+{entry.phone}</span>}</dd>
          </div>
          <div>
            <dt className="mb-1.5 font-medium text-muted">{en ? "Placement and size" : "Posisi dan ukuran"}</dt>
            <dd>{slots.length ? <ul className="flex flex-wrap gap-2">{slots.map(slot => <li key={slot}>
              <StatusBadge tone="gray">{bannerSlots[slot].join(" · ")}</StatusBadge>
            </li>)}</ul> : "–"}</dd>
          </div>
          <div>
            <dt className="mb-1.5 font-medium text-muted">{en ? "Message" : "Pesan"}</dt>
            <dd className="whitespace-pre-wrap leading-relaxed">{entry.body}</dd>
          </div>
          <div>
            <dt className="mb-1.5 font-medium text-muted">{en ? "Received" : "Waktu pengajuan"}</dt>
            <dd><time dateTime={entry.createdAt}>{dateLabel(entry.createdAt)} WIB</time></dd>
          </div>
        </dl> : <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-semibold">{entry.name}</h3>
              <p className="text-sm text-muted">{emailHref ? <a className="rounded-sm underline-offset-2 hover:underline focus-visible:outline-focus" href={emailHref}>{entry.email}</a> : entry.email}{entry.phone && " · +" + entry.phone}</p>
            </div>
            <StatusBadge tone={entry.status === "new" ? "amber" : entry.status === "rejected" ? "red" : "gray"}>{labels[entry.status]}</StatusBadge>
          </div>
          <p className="mt-3 inline-flex items-center rounded-md bg-ui-surface-2 px-2.5 py-1 text-xs font-medium text-accent">{entry.category}</p>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink sm:text-[15px] sm:leading-relaxed">{entry.body}</p>
          <p className="mt-3 text-xs text-muted"><time dateTime={entry.createdAt}>{dateLabel(entry.createdAt)} WIB</time></p>
        </>}
        <div className={ad ? "mt-5 flex flex-wrap items-end gap-4 border-t border-rule pt-4" : "mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4"}>
          <Button variant={ad ? "outline" : "default"} className="h-10 rounded-lg"
            onClick={() => {
              openMobile(false); setLink(""); setMessage("");
              setReplyBody(`Halo ${entry.name}, terima kasih atas masukan Anda untuk Blog Dashboard.\n\n`);
              setReply({ entry, channel: "email", id: crypto.randomUUID() });
            }}>
            <Mail aria-hidden size={16} />{en ? "Reply by email" : ad ? "Balas email" : "Balas via Email"}
          </Button>
          {ad && entry.phone && <Button variant="outline" className="h-10 rounded-lg" onClick={() => { openMobile(false); setLink(""); setMessage(""); setReply({ entry, channel: "whatsapp", id: crypto.randomUUID() }); }}><MessageCircle aria-hidden size={16} />{en ? "Reply on WhatsApp" : "Balas WhatsApp"}</Button>}
          {slots.length > 0 && onBanner && <Button className="h-10 rounded-lg" onClick={() => { openMobile(false); onBanner(entry); }}><ImagePlus aria-hidden size={16} />{en ? "Create banner" : "Jadikan banner"}</Button>}
          <label className={ad ? "w-full text-sm" : "flex min-w-0 max-w-full items-center gap-2.5"}>
            <span className={ad ? filterLabel : "shrink-0 whitespace-nowrap text-xs font-medium text-muted"}>{en ? "Change status" : "Ubah status"}</span>{!ad && <span className="sr-only"> {entry.name}</span>}
            <SingleSelect variant="surface" className={ad ? "block w-full min-w-0 sm:max-w-60" : "block w-auto min-w-[148px] text-sm"} disabled={busy} value={entry.status} onValueChange={nextValue => void update({ action: "status", id: entry.id, status: nextValue })}>
              {filters.map((status) => <option key={status} value={status}>{ad ? adStatusLabel(status) : labels[status]}</option>)}
            </SingleSelect>
          </label>
        </div>
      </Container>;
  }

  return <section id={ad ? "ad-requests" : "feedback-inbox"} aria-labelledby="inbox-title" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="inbox-title" className="font-display text-xl font-bold">{ad ? (en ? "Ad requests" : "Pengajuan iklan") : en ? "Reader feedback" : "Masukan pembaca"}</h2>
        <StatusBadge tone="amber">{newCount} {en ? "new" : "baru"}</StatusBadge>
      </div>
      {ad ? <div className="grid w-full min-w-0 gap-4 sm:w-auto sm:grid-cols-[minmax(0,14rem)_10rem]">
        <label className="min-w-0">
          <span className={filterLabel}>{en ? "Search this page" : "Cari di halaman ini"}</span>
          <span className="relative block">
            <Search aria-hidden size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input type="search" data-testid="ads-requests-search-input" value={query} onChange={event => setQuery(event.currentTarget.value)}
              className={selectAlignedField + " rounded-lg !pl-9"} placeholder={en ? "Name or email" : "Nama atau email"} />
          </span>
        </label>
        <label className="min-w-0"><span className={filterLabel}>Status</span>{statusFilter}</label>
      </div> : (
        <div className="flex flex-wrap items-center gap-2">
          {hasFilters && <>
            <span className="text-xs text-muted">{en ? "Filters apply to this page" : "Filter aktif pada halaman ini"}</span>
            <Button variant="ghost" className="!min-h-0 px-2 py-1 text-xs" onClick={resetFilters}>{resetLabel}</Button>
          </>}
          <span className="ml-auto shrink-0 rounded-full border border-rule bg-card px-3 py-1 text-sm font-medium tabular-nums text-muted">
            {dashboardNumber.format(visible.length)} {en ? "feedback" : "masukan"}
          </span>
        </div>
      )}
    </div>
    {!ad && <Card data-tour="feedback-filters" className="grid grid-cols-1 items-end gap-3 rounded-xl p-3 shadow-sm sm:gap-4 sm:p-4 md:grid-cols-3" data-testid="feedback-filter-toolbar">
      <label className="min-w-0">
        <span className={filterLabel}>{en ? "Search" : "Cari"}</span>
        <span className="relative block">
          <Search aria-hidden size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" className={`${selectAlignedField} !pl-9`} value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={en ? "Name, email, or message..." : "Nama, email, atau isi masukan..."} data-testid="feedback-search-input" />
        </span>
      </label>
      <label className="min-w-0">
        <span className={filterLabel}>{en ? "Category" : "Kategori"}</span>
        <SingleSelect variant="surface" className="block w-full min-w-0" value={category} onValueChange={setCategory} data-testid="feedback-category-select">
          <option value="">{en ? "All categories" : "Semua kategori"}</option>
          {[...new Set(rows.map((row) => row.category))].map((value) => <option key={value}>{value}</option>)}
        </SingleSelect>
      </label>
      <label className="min-w-0"><span className={filterLabel}>Status</span>{statusFilter}</label>
    </Card>}
    {busy && <p role="status" className="text-sm text-muted">{en ? "Updating…" : "Memperbarui…"}</p>}
    {message && !reply && <p role={failed ? "alert" : "status"}>{message}</p>}
    {!visible.length && <Card><LoadState empty={ad ? (rows.length ? (en ? "No requests match these filters." : "Tidak ada pengajuan yang cocok.") : (en ? "No requests yet." : "Belum ada pengajuan.")) : rows.length ? (en ? "No feedback matches these filters." : "Tidak ada feedback yang cocok.") : (en ? "No feedback yet." : "Belum ada masukan.")} action={hasFilters ?
      <Button variant="outline" onClick={resetFilters}>{resetLabel}</Button> : undefined} /></Card>}
    {current && <div className={ad ? "grid gap-4" : "grid items-start gap-4 lg:grid-cols-12"}>
      <ul data-tour={ad ? undefined : "feedback-list"} className={ad ? "divide-y divide-rule rounded-panel border border-rule bg-card" : "min-w-0 space-y-2.5 lg:col-span-5"}>
        {visible.map((entry) => <li key={entry.id} id={"submission-" + entry.id} className="scroll-mt-24">
          <Button variant="ghost" aria-pressed={ad ? undefined : current.id === entry.id} aria-haspopup={ad ? "dialog" : undefined} className={`h-auto w-full min-w-0 justify-start whitespace-normal px-4 py-3 text-left ${ad
            ? "rounded-none"
            : "rounded-xl border border-rule bg-card hover:bg-ui-surface-2 aria-pressed:border-accent aria-pressed:bg-[var(--color-hover)]"}`}
            onClick={(event) => {
              select(entry.id);
              if (ad || !window.matchMedia("(min-width: 1024px)").matches) {
                mobileTrigger.current = event.currentTarget;
                openMobile(true);
              }
            }}>
            <span className="grid min-w-0 flex-1 gap-1">
              <span className={ad ? "flex flex-wrap items-center justify-between gap-2" : "flex items-start justify-between gap-2"}>
                <strong className={ad ? "break-all" : "min-w-0 break-words font-semibold [overflow-wrap:anywhere]"}>{entry.name}</strong>
                <span className="shrink-0"><StatusBadge tone={entry.status === "new" ? "amber" : "gray"}>{ad ? adStatusLabel(entry.status) : labels[entry.status]}</StatusBadge></span>
              </span>
              {ad && <span className="flex flex-wrap gap-1.5">
                {readAdPositions(entry.positions, entry.category).map(slot => <StatusBadge key={slot} tone="gray">{bannerSlots[slot][0]}</StatusBadge>)}
              </span>}
              <span className="truncate text-xs text-muted">{!ad && entry.category + " · "}{dateLabel(entry.createdAt)}</span>
              <span className="line-clamp-2 break-words text-sm font-normal text-muted">{entry.body}</span>
            </span>
          </Button>
        </li>)}
      </ul>
      {!ad && <div data-tour="feedback-detail" className="hidden min-w-0 lg:sticky lg:top-20 lg:col-span-7 lg:block">{details(current)}</div>}
    </div>}
    {current && <Modal drawer title={ad ? (en ? "Ad request details" : "Detail pengajuan iklan") : (en ? "Feedback details" : "Detail feedback")} description={current.name}
      open={mobileOpen} onOpenChange={openMobile} returnFocus={() =>
        (mobileTrigger.current ?? document.getElementById("submission-" + current.id)?.querySelector("button"))?.focus()}
      closeClassName={ad ? "size-11 rounded-lg p-0 text-xl" : undefined} closeLabel={ad && en ? "Close request details" : undefined}
      testId={ad ? "ads-request-drawer" : "feedback-detail-drawer"}>{details(current)}{message && !reply && <p role={failed ? "alert" : "status"} className="mt-3">{message}</p>}</Modal>}
    {pages > 1 && <nav aria-label="Halaman kiriman" className="flex items-center gap-3">
      {page > 1 && <Button asChild variant="outline"><Link href={`?page=${page - 1}` + (ad ? "&tab=requests" : "")}>Sebelumnya</Link></Button>}
      <span className="text-sm text-muted">{page} / {pages}</span>
      {page < pages && <Button asChild variant="outline"><Link href={`?page=${page + 1}` + (ad ? "&tab=requests" : "")}>Berikutnya</Link></Button>}
    </nav>}
    {reply && <Modal title={reply.channel === "email" ? "Balas via Email" : "Balas via WhatsApp"}
      description={reply.channel === "email" ? reply.entry.email : "+" + reply.entry.phone} open onOpenChange={(open) => { if (!open && !busy) setReply(undefined); }}>
      {link ? <div className="space-y-3"><p>Buka aplikasi pengiriman untuk meneruskan pesan.</p>{message && <p role="alert">{message}</p>}
        <Button asChild><a href={link} target={reply.channel === "whatsapp" ? "_blank" : undefined} rel="noopener noreferrer"
          onClick={() => void update({ action: "confirm-reply", id: reply.entry.id, replyId: reply.id })}>Buka {reply.channel === "email" ? "Email" : "WhatsApp"}</a></Button></div>
        : <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const body = new FormData(event.currentTarget).get("body");
          if (busy || (!ad && (typeof body !== "string" || !body.trim()))) return;
          void update({ action: "reply", id: reply.entry.id, channel: reply.channel, replyId: reply.id, body });
        }}>
          <label className="block">Pesan<textarea name="body" className={field} rows={6} required minLength={3} maxLength={4000}
            value={ad ? undefined : replyBody} onChange={ad ? undefined : (event) => setReplyBody(event.target.value)}
            readOnly={!ad && busy} defaultValue={ad ? `Halo ${reply.entry.name}, terima kasih atas pengajuan kerja sama iklan di Blog Dashboard. Kami ingin mendiskusikan penawaran dan jadwal tayangnya. Kapan Anda bisa dihubungi?` : undefined} /></label>
          {message && <p role="alert">{message}</p>}
          {ad ? <Button type="submit" disabled={busy}>{busy ? "Mengirim…" : "Kirim balasan"}</Button>
            : <ReplyButtons busy={busy} empty={!replyBody.trim()} cancel={() => setReply(undefined)} />}
        </form>}
    </Modal>}
  </section>;
}
