import { Check } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { dashboardDate } from "@/lib/dashboard-format";
import { bannerSlots } from "@/lib/public-submissions";
import { Icon } from "@/components/ui/icon";
import type { DashboardNotification } from "@/lib/dashboard-notifications";

const labels = {
  security: ["Keamanan & Audit", "Security & Audit", "lock"],
  registration: ["Pendaftaran baru", "New registration", "history"],
  feedback: ["Feedback baru", "New feedback", "comment"],
  ad_request: ["Pengajuan iklan baru", "New advertising inquiry", "image"],
  comment: ["Komentar baru", "New comment", "comment"],
  pending: ["Komentar menunggu moderasi", "Comment awaiting moderation", "comment"],
  scheduled: ["Artikel dijadwalkan", "Article scheduled", "calendar"],
  published: ["Artikel terbit otomatis", "Article published automatically", "publish"],
} as const;

const relativeDate = [new Intl.RelativeTimeFormat("id-ID"), new Intl.RelativeTimeFormat("en")];

export const notificationIconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted hover:border-rule hover:bg-card hover:text-accent focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:text-muted";

export function NotificationItem({ item, english = false, referenceTime, compact, marking, onMark, onOpen }: {
  item: DashboardNotification; english?: boolean; referenceTime?: number; compact?: boolean; marking: boolean;
  onMark: (item: DashboardNotification) => void; onOpen: (item: DashboardNotification) => void;
}) {
  const timestamp = dashboardDate(item.createdAt, english);
  const minutes = referenceTime === undefined ? undefined : Math.trunc((new Date(item.createdAt).getTime() - referenceTime) / 60_000);
  const time = minutes === undefined || Math.abs(minutes) >= 7 * 24 * 60 ? timestamp :
    Math.abs(minutes) >= 24 * 60 ? relativeDate[Number(english)].format(Math.trunc(minutes / (24 * 60)), "day") :
      Math.abs(minutes) >= 60 ? relativeDate[Number(english)].format(Math.trunc(minutes / 60), "hour") :
        relativeDate[Number(english)].format(minutes, "minute");
  const [id, en, icon] = labels[item.kind];
  const context = [item.actorName, item.rule && (item.kind === "security" ? item.rule : `Rule ${item.rule}`),
    item.airingAt && `${item.kind === "published" ? (english ? "Published" : "Terbit") : (english ? "Scheduled for" : "Jadwal tayang")} ${dashboardDate(item.airingAt, english)}`,
  ].filter(Boolean).join(" · ");
  const markLabel = english ? "Mark as read" : "Tandai dibaca";
  const surface = item.unread
    ? "bg-slate-100 hover:bg-slate-200/70 [[data-theme=dark]_&]:bg-slate-800/[.85] [[data-theme=dark]_&]:hover:bg-slate-800"
    : "bg-white hover:bg-slate-50 [[data-theme=dark]_&]:bg-card [[data-theme=dark]_&]:hover:bg-slate-800/40";
  const titleStyle = item.unread ? "font-semibold text-slate-950 [[data-theme=dark]_&]:text-slate-50" : "font-medium text-slate-700 [[data-theme=dark]_&]:text-slate-300";
  const summary = item.rule || item.actorName || item.snippet;
  const detail = <time dateTime={item.createdAt} title={timestamp}>{time}</time>;

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!marking) onOpen(item);
  }

  return <li data-unread={item.unread} className={`relative flex min-w-0 items-center gap-1 px-3 py-2 focus-within:z-10 motion-safe:transition-colors ${surface}`}>
    <Link href={item.href} prefetch={false} onClick={open}
      className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus">
      <span className={`size-2 shrink-0 rounded-full ${item.unread ? "bg-accent" : "invisible"}`}
        role={item.unread ? "img" : undefined} aria-label={item.unread ? (english ? "Unread" : "Belum dibaca") : undefined} />
      {!compact && <span className="grid size-10 shrink-0 place-items-center rounded-full border border-rule bg-card text-accent">
        <Icon name={icon} />
      </span>}
      <span className={`min-w-0 flex-1 break-words ${item.unread ? "text-slate-600 [[data-theme=dark]_&]:text-slate-300" : "text-slate-500 [[data-theme=dark]_&]:text-slate-400"}`}>
        <span className="grid text-sm">
          <span aria-hidden="true" className={`invisible col-start-1 row-start-1 font-semibold ${compact ? "line-clamp-2" : ""}`}>{item.title}</span>
          <span className={`col-start-1 row-start-1 ${titleStyle} ${compact ? "line-clamp-2" : ""}`}>{item.title}</span>
        </span>
        {compact ? <span className="line-clamp-1 text-xs">{english ? en : id}{summary && ` · ${summary}`} · {detail}</span> : <>
          <span className="block text-xs">{english ? en : id}</span>
          {context && <span className="block text-xs">{context}</span>}
          {!!item.positions?.length && <span className="flex flex-wrap gap-1">{item.positions.map((slot) => <span key={slot}
            className="rounded-full border border-rule bg-card px-2 py-0.5 text-xs text-accent">{bannerSlots[slot][0]}</span>)}</span>}
          {item.missing && <span className="block text-xs">{english ? "Details are unavailable." : "Detail sudah tidak tersedia."}</span>}
          {item.snippet && <span className="line-clamp-2 text-sm">{item.snippet}</span>}
          <span className="block text-xs">{detail}</span>
        </>}
      </span>
    </Link>
    <span className="flex min-w-[44px] shrink-0 items-center justify-end self-center">
      {item.unread && <button type="button" className={`relative ${notificationIconButton}`}
        disabled={marking} aria-label={markLabel} title={markLabel} onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.currentTarget === document.activeElement) {
            event.currentTarget.closest("li")?.querySelector("a")?.focus();
          }
          onMark(item);
        }}><Check size={16} aria-hidden="true" /></button>}
    </span>
  </li>;
}
