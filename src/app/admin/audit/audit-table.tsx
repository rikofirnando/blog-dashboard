"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  Bot, Check, ChevronLeft, ChevronRight, CircleMinus, Copy, Eye, History, TriangleAlert, UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { useDashboardEnglish } from "../language";
import { auditAction } from "./audit-actions";
import { auditDayLabel, auditSections, auditTimeZone, browserSummary, type AuditEntry } from "./audit-display";

const control = "h-10 rounded-lg [&_svg]:size-4 [&_svg]:shrink-0";
const columns = "lg:grid-cols-[6rem_minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.2fr)_8rem]";
const badge = "inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium [&_svg]:size-3.5 [&_svg]:shrink-0";

const metadataLabels: Record<string, [string, string]> = {
  userAgent: ["Browser", "Browser"],
  count: ["Jumlah", "Count"],
  version: ["Versi", "Version"],
  reason: ["Alasan", "Reason"],
  kind: ["Jenis", "Type"],
  channel: ["Kanal", "Channel"],
  status: ["Status", "Status"],
  ids: ["ID", "IDs"],
  postId: ["ID artikel", "Article ID"],
  grants: ["Izin", "Permissions"],
  role: ["Peran", "Role"],
  target: ["Target", "Target"],
  active: ["Aktif", "Active"],
  superAdmin: ["Super Admin", "Super Admin"],
  requireTotp: ["Wajib 2FA", "Require 2FA"],
  sessionLimit: ["Batas sesi", "Session limit"],
};

function CopyButton({ value, label, testId, english }: {
  value: string; label: string; testId: string; english: boolean;
}) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return <div className="inline-flex min-w-0 flex-col items-start">
    <Button type="button" variant="ghost" className={control + " px-2"} data-testid={testId} onClick={copy}>
      {result === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
      {result === "copied" ? (english ? "Copied" : "Tersalin") : label}
    </Button>
    <span className="sr-only" role="status">{result === "copied" && (english ? "Copied" : "Tersalin")}</span>
    {result === "failed" && <span role="status" className="text-xs text-muted">{english ? "Could not copy." : "Gagal menyalin."}</span>}
  </div>;
}

function Actor({ name, english }: { name: string | null; english: boolean }) {
  return name === null
    ? <span className={badge + " bg-[var(--ui-surface-2)] text-[var(--ui-link)]"}><Bot aria-hidden />{english ? "System" : "Sistem"}</span>
    : <span className="flex min-w-0 items-center gap-2"><UserRound aria-hidden className="size-4 shrink-0 text-muted" />
      <span className="truncate" title={name}>{name}</span></span>;
}

function AuditDetails({ entries, close, returnFocus, english, formatTime }: {
  entries: AuditEntry[];
  close: () => void;
  returnFocus: () => void;
  english: boolean;
  formatTime: (date: string) => string;
}) {
  const [selected, setSelected] = useState(0);
  const entry = entries[selected];
  const detail = new Intl.DateTimeFormat(english ? "en-GB" : "id-ID", {
    timeZone: auditTimeZone, dateStyle: "long", timeStyle: "medium", hourCycle: "h23",
  }).format(new Date(entry.createdAt));
  const raw = JSON.stringify(entry.metadata ?? null, null, 2);
  const fields = entry.metadata != null && typeof entry.metadata === "object"
    ? Object.entries(entry.metadata)
    : entry.metadata == null ? [] : [[english ? "Value" : "Nilai", entry.metadata] as const];
  const action = auditAction(entry.action, english);
  const t = (id: string, en: string) => english ? en : id;

  return <Modal drawer open onOpenChange={open => { if (!open) close(); }} returnFocus={returnFocus}
    testId="audit-detail-drawer" title={t("Detail audit", "Audit details")}
    description={t("Catatan aktivitas · hanya baca", "Activity record · read-only")} closeLabel={t("Tutup", "Close")}>
    {entries.length > 1 && <fieldset className="mb-5 rounded-lg border border-rule p-3">
      <legend className="px-1 text-sm font-semibold">{t("Catatan dalam kelompok", "Records in this group")} ({entries.length})</legend>
      <div className="flex flex-wrap gap-2">{entries.map((item, index) =>
        <Button key={item.id} variant={selected === index ? "default" : "outline"} className={control}
          aria-pressed={selected === index} onClick={() => setSelected(index)}>{index + 1}. {formatTime(item.createdAt)}</Button>
      )}</div>
    </fieldset>}
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-lg border border-rule bg-card p-4 text-sm">
      <dt className="text-muted">{t("Aktor", "Actor")}</dt><dd>{entry.actor ?? <Actor name={null} english={english} />}</dd>
      <dt className="text-muted">{t("Aksi", "Action")}</dt><dd>{action.label}{action.label !== entry.action &&
        <code className="block text-xs text-muted">{entry.action}</code>}</dd>
      <dt className="text-muted">{t("Waktu", "Time")}</dt><dd><time dateTime={entry.createdAt}>{detail} WIB</time></dd>
      <dt className="text-muted">Target</dt><dd>{[entry.targetType, entry.targetId].filter(Boolean).join(" · ") || "—"}</dd>
    </dl>
    <h3 className="mb-2 mt-5 text-sm font-semibold">{t("Rincian", "Details")}</h3>
    {fields.length ? <dl className="divide-y divide-rule rounded-lg border border-rule bg-card text-sm">
      {fields.map(([key, value]) => <div key={key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2">
        <dt className="text-muted">{Object.hasOwn(metadataLabels, key) ? metadataLabels[key][english ? 1 : 0] : key}</dt>
        <dd className="min-w-0 whitespace-pre-wrap">{key === "userAgent"
          ? typeof value === "string" ? browserSummary(value) : "—"
          : value == null ? "—" : typeof value === "string" ? value : JSON.stringify(value, null, 2)}</dd>
      </div>)}
    </dl> : <p className="text-sm text-muted">{t("Tidak ada rincian tambahan.", "No additional details.")}</p>}
    <details key={entry.id} className="mt-5 rounded-lg border border-rule bg-card p-3">
      <summary className="min-h-10 cursor-pointer rounded-lg py-2 text-sm font-semibold focus-visible:outline-focus">
        {t("Data mentah (JSON)", "Raw data (JSON)")}
      </summary>
      <CopyButton value={raw} label={t("Salin", "Copy")} english={english} testId="audit-json-copy-button" />
      <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--ui-surface-2)] p-3 text-xs [overflow-wrap:anywhere]">{raw}</pre>
    </details>
  </Modal>;
}

export function AuditTable({ entries, page, hasNext, now }: { entries: AuditEntry[]; page: number; hasNext: boolean; now: number }) {
  const english = useDashboardEnglish();
  const [selection, setSelection] = useState<AuditEntry[] | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const t = (id: string, en: string) => english ? en : id;
  const clock = new Intl.DateTimeFormat(english ? "en-GB" : "id-ID", {
    timeZone: auditTimeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const formatTime = (date: string) => clock.format(new Date(date));
  const sections = auditSections(entries);
  const headings = [t("Waktu (WIB)", "Time (WIB)"), t("Aktor", "Actor"), t("Aksi", "Action"), "Target", t("Detail", "Details")];

  return <div className="min-w-0 space-y-4">
    {entries.length ? <div role="table" aria-label={t("Catatan audit", "Audit records")}
      className="min-w-0 text-sm lg:max-h-[70dvh] lg:overflow-y-auto lg:rounded-panel lg:border lg:border-rule lg:bg-card">
      <div role="row" data-tour="audit-table"
        className={`sr-only lg:not-sr-only lg:sticky lg:top-0 lg:z-10 lg:grid lg:border-b lg:border-rule lg:bg-[var(--ui-surface-2)] ${columns}`}>
        {headings.map(heading => <div role="columnheader" className="px-3 py-3 font-semibold" key={heading}>{heading}</div>)}
      </div>
      {sections.map(({ day, runs }, index) => <div role="rowgroup" key={day + index} className="mb-4 space-y-2 lg:mb-0 lg:space-y-0">
        <div role="row" className="bg-[var(--ui-surface-2)] text-xs font-semibold text-ink lg:border-b lg:border-rule">
          <div role="cell" aria-colspan={5} className="px-3 py-2">{auditDayLabel(day, now, english)}</div>
        </div>
        {runs.map(({ entries: run }) => {
          const entry = run[0];
          const { label, Icon, risky } = auditAction(entry.action, english);
          const LevelIcon = risky ? TriangleAlert : CircleMinus;
          return <div key={entry.id} role="row" data-testid="audit-entry-row"
            className={`grid min-w-0 grid-cols-2 items-center rounded-panel border border-rule bg-card px-1 py-1 lg:min-h-[5.5rem] lg:rounded-none lg:border-0 lg:border-b lg:bg-transparent lg:p-0 lg:hover:bg-[var(--ui-surface-2)] ${columns}`}>
            <div role="cell" className="min-w-0 px-3 py-2 tabular-nums text-muted">
              <time dateTime={entry.createdAt}>{formatTime(entry.createdAt)} <span className="lg:hidden">WIB</span></time>
            </div>
            <div role="cell" className="min-w-0 px-3 py-2"><Actor name={entry.actor} english={english} /></div>
            <div role="cell" className="col-span-2 min-w-0 px-3 py-2 lg:col-span-1">
              <div className="flex min-w-0 items-start gap-2">
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--ui-link)]" />
                <div className="min-w-0">
                  <span className="line-clamp-1 font-semibold" title={label}>{label}</span>
                  {label !== entry.action && <code className="block truncate text-xs text-muted" title={entry.action}>{entry.action}</code>}
                  <span className={badge + (risky
                    ? " mt-1 bg-[var(--ui-danger-bg)] text-[var(--ui-danger)]"
                    : " mt-1 bg-[var(--ui-surface-2)] text-muted")}>
                    <LevelIcon aria-hidden />{risky ? t("Berisiko", "Risky") : t("Netral", "Neutral")}
                  </span>
                </div>
              </div>
            </div>
            <div role="cell" className="min-w-0 px-3 py-2">
              <span className="block truncate text-muted" title={entry.targetType ?? undefined}>{entry.targetType ?? "—"}</span>
              {entry.targetId && <div className="flex flex-wrap items-center gap-x-1">
                <code className="text-xs">{entry.targetId.slice(0, 8)}</code>
                <CopyButton value={entry.targetId} label={t("Salin ID", "Copy ID")} english={english} testId="audit-target-copy-button" />
              </div>}
            </div>
            <div role="cell" className="min-w-0 justify-self-end px-3 py-2">
              <Button variant="outline" className={control + " px-2"} data-testid="audit-detail-open-button"
                aria-haspopup="dialog" onClick={event => { opener.current = event.currentTarget; setSelection(run); }}>
                <Eye aria-hidden />{t("Lihat", "View")}{run.length > 1 && <span className="rounded bg-[var(--ui-surface-2)] px-1 text-xs">×{run.length}</span>}
              </Button>
            </div>
          </div>;
        })}
      </div>)}
    </div> : <div data-tour="audit-table" className="grid justify-items-center gap-2 rounded-panel border border-rule bg-card p-8 text-center">
      <History aria-hidden className="size-6 text-muted" />
      <p className="text-sm text-muted">{t("Belum ada catatan di halaman ini.", "There are no records on this page.")}</p>
    </div>}
    <nav aria-label={t("Halaman audit", "Audit pages")} data-tour="audit-pagination" className="flex flex-wrap justify-end gap-2">
      {[
        { enabled: page > 1, href: `?page=${page - 1}`, label: t("Sebelumnya", "Previous"), icon: ChevronLeft, next: false },
        { enabled: hasNext, href: `?page=${page + 1}`, label: t("Berikutnya", "Next"), icon: ChevronRight, next: true },
      ].map(({ enabled, href, label, icon: Icon, next }) => {
        const content = <>{!next && <Icon aria-hidden />}{label}{next && <Icon aria-hidden />}</>;
        return enabled
          ? <Button key={href} asChild variant="outline" className={control}><Link href={href}>{content}</Link></Button>
          : <Button key={href} variant="outline" className={control} disabled>{content}</Button>;
      })}
    </nav>
    {selection && <AuditDetails entries={selection} english={english} formatTime={formatTime}
      close={() => setSelection(null)} returnFocus={() => opener.current?.focus()} />}
  </div>;
}
