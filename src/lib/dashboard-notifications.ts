import { z } from "zod";

const notificationId = z.string().regex(/^[1-9]\d{0,18}$/)
  .pipe(z.string().refine((id) => BigInt(id) <= 9_223_372_036_854_775_807n));

export const notificationQuery = z.object({
  before: notificationId.optional(),
  unread: z.enum(["true", "false"]).default("false"),
});

export const notificationReadInput = z.union([z.object({ id: notificationId }), z.object({ all: z.literal(true) })]);

export type DashboardNotification = {
  id: string;
  kind: "comment" | "pending" | "scheduled" | "published" | "feedback" | "ad_request";
  title: string;
  href: string;
  rule: string | null;
  actorName: string | null;
  snippet: string | null;
  airingAt: string | null;
  createdAt: string;
  unread: boolean;
};

export type NotificationFeed = { items: DashboardNotification[]; unread: number; next: string | null };
