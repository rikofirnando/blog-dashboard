import { z } from "zod";
import { versionInput } from "./article-input";

export const socialPlatforms = {
  facebook: "Facebook", instagram: "Instagram", threads: "Threads", x: "X", whatsapp: "WhatsApp",
  telegram: "Telegram", discord: "Discord", tiktok: "TikTok", linkedin: "LinkedIn",
} as const;
const platformIds = z.enum(Object.keys(socialPlatforms) as [keyof typeof socialPlatforms, ...(keyof typeof socialPlatforms)[]]);
export const platformSelection = z.array(platformIds).min(1).max(9).transform((values) => [...new Set(values)]);
export const socialFormat = z.enum(["post", "story"]);
export const ruleFormat = z.enum(["post", "story", "both"]);
export const maxRuleSlots = 60;
const taskTarget = z.enum(["publish", "social", "both"]);
const hour = z.number().int().min(0).max(23);
const minute = z.number().int().min(0).max(59);
const weekday = z.number().int().min(0).max(6);
const slot = z.object({ hour, minute });
const weeklySlot = slot.extend({ day: weekday });
const monthDay = z.number().int().min(1).max(31);
const monthlySlot = slot.extend({ date: monthDay });
const yearlySlot = monthlySlot.extend({ month: z.number().int().min(1).max(12) });
const ruleScheduleInput = z.discriminatedUnion("frequency", [
  z.object({ frequency: z.literal("daily"), slots: z.array(slot).min(1).max(maxRuleSlots) }),
  z.object({ frequency: z.literal("weekly"), slots: z.array(weeklySlot).min(1).max(maxRuleSlots) }),
  z.object({ frequency: z.literal("monthly"), slots: z.array(monthlySlot).min(1).max(maxRuleSlots) }),
  z.object({ frequency: z.literal("yearly"), slots: z.array(yearlySlot.refine(({ month, date }) =>
    date <= new Date(Date.UTC(2000, month, 0)).getUTCDate())).min(1).max(maxRuleSlots) }),
  z.object({ frequency: z.literal("once"), date: z.iso.date(), slots: z.array(slot).min(1).max(maxRuleSlots).optional() }).extend(slot.shape),
]).refine(({ slots }) => !slots || new Set(slots.map((slot) => JSON.stringify(slot))).size === slots.length);
export type RuleSchedule = z.infer<typeof ruleScheduleInput>;

export const ruleInput = z.object({
  name: z.string().trim().min(1).max(80),
  dayMode: z.enum(["daily", "weekday", "weekend", "days"]).nullable().optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).transform((days) => [...new Set(days)].sort()),
  hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59),
  target: taskTarget, active: z.boolean(),
  schedule: ruleScheduleInput.nullable().optional(),
  platforms: z.array(platformIds).max(9).transform((values) => [...new Set(values)]),
  format: ruleFormat,
}).refine((value) => value.target === "publish" || value.platforms.length > 0, { path: ["platforms"] })
  .refine(({ schedule, days }) => schedule?.frequency !== "weekly" || !days.length || schedule.slots.every(({ day }) => days.includes(day)), { path: ["days"] });

export const schedulerFocus = z.object({ focus: z.uuid().optional(), task: z.uuid().optional() });

export const schedulerInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), id: z.uuid().optional(), rule: ruleInput }),
  z.object({ action: z.literal("delete"), id: z.uuid() }),
  z.object({ action: z.literal("assign"), id: z.uuid(), postId: z.uuid() }),
]);
const jakartaTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const publicationBatchLimit = 100;
export const publicationBatchInput = z.object({
  entries: z.array(versionInput.extend({ id: z.uuid(), date: z.iso.date(), time: jakartaTime })).min(1).max(publicationBatchLimit),
}).refine(({ entries }) => new Set(entries.map(({ id }) => id)).size === entries.length, { path: ["entries"] });

export const socialScheduleInput = z.object({
  postId: z.uuid(),
  platforms: platformSelection,
  format: socialFormat,
  date: z.iso.date().optional(),
  time: jakartaTime.optional(),
}).refine(({ date, time }) => Boolean(date) === Boolean(time), { path: ["time"] });

export type SchedulerRule = z.infer<typeof ruleInput>;
export type SocialPlatform = keyof typeof socialPlatforms;
export type SocialFormat = z.infer<typeof socialFormat>;
export type SocialSchedule = z.infer<typeof socialScheduleInput>;

const jakartaOffset = 7 * 60 * 60 * 1000;
type RuleTime = Pick<SchedulerRule, "days" | "hour" | "minute" | "schedule">;
export function nextRuleSlot(rule: Pick<RuleTime, "days" | "hour" | "minute"> & { schedule?: undefined }, after: Date): Date;
export function nextRuleSlot(rule: RuleTime, after: Date): Date | undefined;
export function nextRuleSlot(rule: RuleTime, after: Date) {
  const schedule = rule.schedule;
  if (schedule?.frequency === "once") {
    const start = Date.parse(schedule.date + "T00:00:00+07:00");
    const next = Math.min(...(schedule.slots ?? [schedule]).map(({ hour, minute }) => start + (hour * 60 + minute) * 60_000)
      .filter((candidate) => candidate > +after));
    return Number.isFinite(next) ? new Date(next) : undefined;
  }
  const firstDay = new Date(+after + jakartaOffset);
  let next = Infinity;
  if (schedule?.frequency === "monthly" || schedule?.frequency === "yearly") {
    for (const slot of schedule.slots) {
      const monthly = !("month" in slot);
      for (let offset = 0; offset <= (monthly ? 12 : 8); offset++) {
        const year = firstDay.getUTCFullYear() + (monthly ? 0 : offset);
        const month = "month" in slot ? slot.month - 1 : firstDay.getUTCMonth() + offset;
        const date = new Date(Date.UTC(year, month, slot.date, slot.hour, slot.minute));
        const due = +date - jakartaOffset;
        if (date.getUTCDate() !== slot.date || due <= +after) continue;
        next = Math.min(next, due);
        break;
      }
    }
    return Number.isFinite(next) ? new Date(next) : undefined;
  }
  const slots = schedule?.slots ?? [rule];
  for (const slot of slots) {
    const candidate = new Date(firstDay);
    candidate.setUTCHours(slot.hour, slot.minute, 0, 0);
    const allowedDays = "day" in slot ? [slot.day] : rule.days;
    while (+candidate - jakartaOffset <= +after || (allowedDays.length > 0 && !allowedDays.includes(candidate.getUTCDay()))) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
    }
    next = Math.min(next, +candidate - jakartaOffset);
  }
  return new Date(next);
}
