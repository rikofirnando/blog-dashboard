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

export function NotificationItem({ item, english = false, referenceTime }: {
  item: DashboardNotification; english?: boolean; referenceTime?: number;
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
  return <span className="flex min-w-0 items-start gap-3">
    <span className="grid size-10 shrink-0 place-items-center rounded-full border border-rule bg-[var(--color-hover)] text-accent relative">
      <Icon name={icon} />
      <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-card bg-accent text-[var(--color-on-accent)]">
        <Icon name={item.kind === "pending" ? "history" : item.kind === "comment" ? "reply" : item.kind === "scheduled" ? "calendar" : "check"} small />
      </span>
    </span>
    <span className="min-w-0 flex-1 space-y-1 break-words">
      <span className="block text-xs font-semibold text-accent">{english ? en : id}</span>
      <strong className="block text-sm text-ink">{item.title}</strong>
      {context && <span className="block text-xs text-muted">{context}</span>}
      {!!item.positions?.length && <span className="flex flex-wrap gap-1">{item.positions.map((slot) => <span key={slot}
        className="rounded-full border border-rule bg-paper px-2 py-0.5 text-xs text-accent">{bannerSlots[slot][0]}</span>)}</span>}
      {item.missing && <span className="block text-xs text-muted">{english ? "Details are unavailable." : "Detail sudah tidak tersedia."}</span>}
      {item.snippet && <span className="block text-sm text-muted">{item.snippet}</span>}
      <time className="block text-xs text-muted" dateTime={item.createdAt} title={timestamp}>{time}</time>
    </span>
    {item.unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-accent" aria-label={english ? "Unread" : "Belum dibaca"} />}
  </span>;
}
