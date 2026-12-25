"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Card } from "@/components/ui/surface";
import { bannerSlots, readAdPositions } from "@/lib/public-submissions";
import type { inboxEntries } from "@/server/services/public-submissions";
import { dateLabel, field, request } from "./client";
import { LoadState } from "./ui/feedback";
import { useDashboardEnglish } from "./language";
import { StatusBadge } from "./status-badge";

type Inbox = Awaited<ReturnType<typeof inboxEntries>>;
export type InboxRow = Inbox["rows"][number];
const labels = { new: "Baru", replied: "Sudah Dibalas", archived: "Diarsipkan", approved: "Disetujui", rejected: "Ditolak" };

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
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const filters = ad ? ["new", "replied", "approved", "rejected"] as const : ["new", "replied", "archived"] as const;
  const phrase = query.trim().toLowerCase();
  const visible = rows.filter((row) => (!filter || row.status === filter) && (ad || (
    (!category || row.category === category) &&
    (!phrase || [row.name, row.email, row.body, row.category].some((value) => value?.toLowerCase().includes(phrase)))
  )));
  const current = visible.find((row) => row.id === (selected ?? focus)) ??
    visible.find((row) => row.status === "new") ?? visible[0];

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
      return <Card key={entry.id} className={`scroll-mt-24 space-y-3 break-words ${entry.id === focus ? "border-accent" : ""}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-bold">{entry.name}</h3><p className="text-sm text-muted">{entry.email}{entry.phone && " · +" + entry.phone}</p></div>
          <StatusBadge tone={entry.status === "new" ? "amber" : entry.status === "rejected" ? "red" : "gray"}>{ad && entry.status === "replied" ? "Dibalas" : labels[entry.status]}</StatusBadge>
        </div>
        {slots.length > 0 ? <ul aria-label="Posisi iklan" className="flex flex-wrap gap-2">{slots.map((slot) => <li key={slot}>
          <StatusBadge tone="gray">{bannerSlots[slot].join(" · ")}</StatusBadge></li>)}</ul> : <p className="text-sm font-medium text-accent">{entry.category}</p>}
        <p className="whitespace-pre-wrap">{entry.body}</p>
        <p className="text-xs text-muted"><time dateTime={entry.createdAt}>{dateLabel(entry.createdAt)} WIB</time></p>
        <div className="flex flex-wrap items-end gap-2 border-t border-rule pt-3">
          <Button variant="outline" onClick={() => { openMobile(false); setLink(""); setMessage(""); setReply({ entry, channel: "email", id: crypto.randomUUID() }); }}>Balas via Email</Button>
          {ad && entry.phone && <Button variant="outline" onClick={() => { openMobile(false); setLink(""); setMessage(""); setReply({ entry, channel: "whatsapp", id: crypto.randomUUID() }); }}>Balas via WhatsApp</Button>}
          {slots.length > 0 && onBanner && <Button variant="outline" onClick={() => { openMobile(false); onBanner(entry); }}>Jadikan Banner</Button>}
          <label className="text-xs">Ubah status<span className="sr-only"> {entry.name}</span>
            <SingleSelect className="mt-1 block min-w-0" disabled={busy} value={entry.status} onValueChange={nextValue => void update({ action: "status", id: entry.id, status: nextValue })}>
              {filters.map((status) => <option key={status} value={status}>{ad && status === "replied" ? "Dibalas" : labels[status]}</option>)}
            </SingleSelect>
          </label>
        </div>
      </Card>;
  }

  return <section id={ad ? "ad-requests" : "feedback-inbox"} aria-labelledby="inbox-title" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="inbox-title" className="font-display text-xl font-bold">{ad ? "Pengajuan Kerja Sama Iklan" : "Masukan pembaca"}</h2>
        <StatusBadge tone="amber">{newCount} baru</StatusBadge>
      </div>
      <label className="text-sm">Status<SingleSelect className="mt-1 block min-w-0" value={filter} onValueChange={nextValue => setFilter(nextValue)}>
        <option value="">Semua</option>{filters.map((status) => <option key={status} value={status}>{ad && status === "replied" ? "Dibalas" : labels[status]}</option>)}
      </SingleSelect></label>
    </div>
    {!ad && <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">{en ? "Search this page" : "Cari di halaman ini"}
        <input type="search" className={field} value={query} onChange={(event) => setQuery(event.target.value)} data-testid="feedback-search-input" />
      </label>
      <label className="text-sm">{en ? "Category on this page" : "Kategori di halaman ini"}
        <SingleSelect className="mt-1 block min-w-0" value={category} onValueChange={nextValue => setCategory(nextValue)} data-testid="feedback-category-select">
          <option value="">{en ? "All categories" : "Semua kategori"}</option>
          {[...new Set(rows.map((row) => row.category))].map((value) => <option key={value}>{value}</option>)}
        </SingleSelect>
      </label>
    </div>}
    {busy && <p role="status" className="text-sm text-muted">{en ? "Updating…" : "Memperbarui…"}</p>}
    {message && !reply && <p role={failed ? "alert" : "status"}>{message}</p>}
    {!visible.length && <Card><LoadState empty={ad ? "Belum ada pengajuan." : rows.length ? (en ? "No feedback matches these filters." : "Tidak ada feedback yang cocok.") : (en ? "No feedback yet." : "Belum ada masukan.")} /></Card>}
    {current && <div className={ad ? "grid gap-4" : "grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"}>
      <ul className="divide-y divide-rule rounded-panel border border-rule bg-card">
        {visible.map((entry) => <li key={entry.id} id={"submission-" + entry.id} className="scroll-mt-24">
          <Button variant="ghost" aria-pressed={current.id === entry.id} className="h-auto w-full min-w-0 justify-start whitespace-normal px-4 py-3 text-left aria-pressed:bg-ui-surface-2 aria-pressed:text-accent"
            onClick={(event) => {
              select(entry.id);
              if (ad || !window.matchMedia("(min-width: 1024px)").matches) {
                mobileTrigger.current = event.currentTarget;
                openMobile(true);
              }
            }}>
            <span className="grid min-w-0 flex-1 gap-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <strong className="break-all">{entry.name}</strong>
                <StatusBadge tone={entry.status === "new" ? "amber" : "gray"}>{ad && entry.status === "replied" ? "Dibalas" : labels[entry.status]}</StatusBadge>
              </span>
              <span className="truncate text-xs text-muted">{entry.category} · {dateLabel(entry.createdAt)}</span>
              <span className="line-clamp-2 break-words text-sm font-normal text-muted">{entry.body}</span>
            </span>
          </Button>
        </li>)}
      </ul>
      {!ad && <div className="hidden min-w-0 lg:block">{details(current)}</div>}
    </div>}
    {current && <Modal drawer title={ad ? (en ? "Ad request details" : "Detail pengajuan iklan") : (en ? "Feedback details" : "Detail feedback")} description={current.name}
      open={mobileOpen} onOpenChange={openMobile} returnFocus={() =>
        (mobileTrigger.current ?? document.getElementById("submission-" + current.id)?.querySelector("button"))?.focus()}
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
          void update({ action: "reply", id: reply.entry.id, channel: reply.channel, replyId: reply.id, body });
        }}>
          <label className="block">Pesan<textarea name="body" className={field} rows={6} required minLength={3} maxLength={4000}
            defaultValue={ad ? `Halo ${reply.entry.name}, terima kasih atas pengajuan kerja sama iklan di Blog Dashboard. Kami ingin mendiskusikan penawaran dan jadwal tayangnya. Kapan Anda bisa dihubungi?` : `Halo ${reply.entry.name}, terima kasih atas masukan Anda untuk Blog Dashboard.\n\n`} /></label>
          {message && <p role="alert">{message}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Mengirim…" : "Kirim balasan"}</Button>
        </form>}
    </Modal>}
  </section>;
}
