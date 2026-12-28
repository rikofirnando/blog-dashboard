import { z } from "zod";
import type { slotInput } from "./public-submissions";

const notificationId = z.string().regex(/^[1-9]\d{0,18}$/)
  .pipe(z.string().refine((id) => BigInt(id) <= 9_223_372_036_854_775_807n));

export const notificationTypes = ["registration", "feedback", "ad_request", "comment", "security"] as const;
export const notificationQuery = z.object({
  before: notificationId.optional(),
  limit: z.literal("5").optional(),
  unread: z.enum(["true", "false"]).default("false"),
  type: z.enum(notificationTypes).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.string().max(24).optional(),
});

export const notificationReadInput = z.union([z.object({ id: notificationId }), z.object({ all: z.literal(true) }),
  z.object({ hideRead: z.literal(true) })]);

export type DashboardNotification = {
  id: string;
  kind: "comment" | "pending" | "scheduled" | "published" | "feedback" | "ad_request" | "registration" | "security";
  title: string;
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
