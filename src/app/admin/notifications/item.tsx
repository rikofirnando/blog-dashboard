import { CalendarClock, Check, CircleCheck, ClipboardList, Image, MessageCircle, Shield, TriangleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { dashboardDate } from "@/lib/dashboard-format";
import { notificationTime, type DashboardNotification } from "@/lib/dashboard-notifications";
import { bannerSlots } from "@/lib/public-submissions";

const neutral = "bg-sky-100 text-sky-800 [[data-theme=dark]_&]:bg-sky-950 [[data-theme=dark]_&]:text-sky-200";
const warning = "bg-amber-100 text-amber-900 [[data-theme=dark]_&]:bg-amber-950 [[data-theme=dark]_&]:text-amber-200";
const success = "bg-teal-100 text-teal-900 [[data-theme=dark]_&]:bg-teal-950 [[data-theme=dark]_&]:text-teal-200";

const labels = {
  security: ["Keamanan & Audit", "Security & Audit", Shield, neutral],
  registration: ["Pendaftaran baru", "New registration", UserPlus, neutral],
  feedback: ["Feedback baru", "New feedback", ClipboardList, neutral],
  ad_request: ["Pengajuan iklan baru", "New advertising inquiry", Image, neutral],
  comment: ["Komentar baru", "New comment", MessageCircle, success],
  pending: ["Menunggu moderasi", "Awaiting moderation", MessageCircle, warning],
  scheduled: ["Artikel dijadwalkan", "Article scheduled", CalendarClock, neutral],
  published: ["Artikel terbit otomatis", "Article published automatically", CircleCheck, success],
} as const;

export const notificationIconButton = "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card hover:text-accent focus-visible:outline-focus disabled:opacity-50";

export function notificationSurface(unread: boolean) {
  return unread ? "border-l-accent bg-accent/5 hover:bg-accent/10 focus-within:bg-accent/10"
    : "border-l-transparent hover:bg-ui-surface-2 focus-within:bg-ui-surface-2";
}

export function NotificationItem({ item, english = false, referenceTime, compact, marking, onMark, onOpen }: {
  item: DashboardNotification; english?: boolean; referenceTime: number; compact?: boolean; marking: boolean;
  onMark: (item: DashboardNotification) => void; onOpen: (item: DashboardNotification) => void;
}) {
  const timestamp = item.kind === "published" ? item.airingAt ?? item.createdAt : item.createdAt;
  const time = notificationTime(timestamp, referenceTime, english);
  const [id, en, KindIcon, tone] = labels[item.kind];
  const Icon = item.otpWarning ? TriangleAlert : KindIcon;
  const label = english ? en : id;
  const scheduled = item.kind === "scheduled" && item.airingAt ? dashboardDate(item.airingAt, english) : null;
  const context = item.kind === "published"
    ? [label, item.rule && `via ${item.rule}`]
    : [!compact && (item.kind === "pending" || item.kind === "comment") ? null : label,
      item.otpChannel, item.actorName, item.snippet, item.rule, scheduled,
      ...(item.positions?.map(slot => bannerSlots[slot][0]) ?? [])];
  const summary = item.missing ? (english ? "Details are unavailable." : "Detail sudah tidak tersedia.")
    : context.filter(Boolean).join(" · ") || label;
  const markLabel = english ? "Mark as read" : compact ? "Tandai sudah dibaca" : "Tandai dibaca";
  const action = item.missing ? null : item.kind === "pending" ? (english ? "Moderate" : "Moderasi")
    : item.href === "/admin/settings#otp-delivery" ? (english ? "Check channel" : "Cek kanal")
    : ["feedback", "registration", "ad_request"].includes(item.kind) ? (english ? "Review" : "Tinjau")
    : (english ? "View" : "Lihat");

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!marking) onOpen(item);
  }

  return <li data-tour={compact ? undefined : "notifications-item"} data-testid={compact ? "notification-popover-row" : "notifications-feed-row"} data-unread={item.unread}
    className={`group flex min-w-0 items-start gap-1 border-l-[3px] px-2 py-2 sm:px-3 motion-safe:transition-colors motion-safe:duration-200 ${notificationSurface(item.unread)}`}>
    <Link href={item.href} prefetch={false} onClick={open}
      className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-lg py-0.5 focus-visible:outline-focus">
      <span aria-hidden className={`relative row-span-2 grid shrink-0 place-items-center self-center rounded-lg ${compact ? "size-7" : "size-9"} ${item.otpWarning ? warning : tone}`}>
        <Icon size={compact ? 15 : 17} />
        <span className={`absolute -right-0.5 -top-0.5 size-2 rounded-full bg-accent ring-2 ring-card motion-safe:transition-[opacity,transform] motion-safe:duration-200 ${item.unread ? "" : "scale-0 opacity-0"}`} />
      </span>
      {item.unread && <span className="sr-only">{english ? "Unread" : "Belum dibaca"}</span>}
      <span className="flex min-w-0 items-center gap-1.5">
        <span title={item.title} className="truncate text-sm font-semibold text-ink">{item.title}</span>
        {!compact && (item.kind === "pending" || item.kind === "comment") &&
          <span title={label} className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline ${tone}`}>{label}</span>}
      </span>
      <time className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted" dateTime={timestamp} title={time.title}>{time.label}</time>
      <span title={summary} className="truncate text-xs text-muted sm:text-sm">
        {!compact && (item.kind === "pending" || item.kind === "comment") && summary !== label && <span className="sm:hidden">
          {label} ·{" "}
        </span>}
        {summary}
      </span>
      {!compact && action && <span className="justify-self-end whitespace-nowrap text-xs font-medium text-accent underline-offset-2 group-hover:underline">{action}</span>}
    </Link>
    <button type="button" className={`self-end motion-safe:transition-opacity motion-safe:duration-150 ${notificationIconButton} ${item.unread ? "[@media(hover:hover)]:opacity-65 group-hover:opacity-100 group-focus-within:opacity-100" : "invisible"}`}
      disabled={marking || !item.unread} aria-label={markLabel} title={markLabel} onClick={event => {
        event.currentTarget.closest("li")?.querySelector("a")?.focus();
        onMark(item);
      }}><Check size={16} aria-hidden="true" /></button>
  </li>;
}
