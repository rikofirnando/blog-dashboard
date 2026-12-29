import { z } from "zod";
import { dashboardDate } from "./dashboard-format";
import type { slotInput } from "./public-submissions";

const notificationId = z.string().regex(/^[1-9]\d{0,18}$/)
  .pipe(z.string().refine((id) => BigInt(id) <= 9_223_372_036_854_775_807n));

export const notificationTypes = ["registration", "feedback", "ad_request", "comment", "security", "publication"] as const;
export const notificationQuery = z.object({
  before: notificationId.optional(),
  limit: z.literal("5").optional(),
  unread: z.enum(["true", "false"]).default("false"),
  type: z.enum(notificationTypes).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.string().max(24).optional(),
});

export const notificationDays = ["7", "14", "30"] as const;
export const notificationPageQuery = notificationQuery.omit({ before: true, limit: true }).extend({
  sort: z.enum(["newest", "oldest"]).optional(),
  days: z.enum(notificationDays).optional(),
});
export type NotificationPageFilters = z.infer<typeof notificationPageQuery>;

export const notificationReadInput = z.union([z.object({ id: notificationId }),
  z.object({ ids: z.array(notificationId).min(1).max(100) }), z.object({ all: z.literal(true) }),
  z.object({ hideRead: z.literal(true) })]);

export type DashboardNotification = {
  id: string;
  kind: "comment" | "pending" | "scheduled" | "published" | "feedback" | "ad_request" | "registration" | "security";
  title: string;
  postId?: string | null;
  otpChannel?: "Telegram" | "Email" | "WhatsApp";
  otpWarning?: boolean;
  href: string;
  missing?: boolean;
  positions?: z.infer<typeof slotInput>[];
  rule: string | null;
  actorName: string | null;
  snippet: string | null;
  airingAt: string | null;
  createdAt: string;
  unread: boolean;
};

export type NotificationFeed = { items: DashboardNotification[]; unread: number; next: string | null };

const relative = ["id-ID", "en-GB"].map(locale => new Intl.RelativeTimeFormat(locale, { style: "short", numeric: "auto" }));
const shortDates = ["id-ID", "en-GB"].map(locale => new Intl.DateTimeFormat(locale, {
  day: "numeric", month: "short", timeZone: "Asia/Jakarta",
}));

export function notificationTime(value: string, now: number, english: boolean) {
  const date = new Date(value);
  const minutes = Math.trunc((date.getTime() - now) / 60_000);
  const locale = Number(english);
  const abs = Math.abs(minutes);
  const label = abs >= 10_080 ? shortDates[locale].format(date)
    : abs >= 1440 ? relative[locale].format(Math.trunc(minutes / 1440), "day")
    : abs >= 60 ? relative[locale].format(Math.trunc(minutes / 60), "hour")
    : relative[locale].format(minutes, "minute");
  return { label, title: dashboardDate(date, english) };
}

export const notificationDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
});

export function groupConsecutiveComments(items: DashboardNotification[]) {
  const groups: DashboardNotification[][] = [];
  for (const item of items) {
    const previousGroup = groups.at(-1);
    const previous = previousGroup?.[0];
    if (previousGroup && previous && (item.kind === "comment" || item.kind === "pending")
      && !!item.postId && item.postId === previous.postId && item.kind === previous.kind
      && notificationDay.format(new Date(item.createdAt)) === notificationDay.format(new Date(previous.createdAt))) {
      previousGroup.push(item);
    } else groups.push([item]);
  }
  return groups;
}
