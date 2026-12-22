import { localDate, manualPublicationDate, publicationDate } from "../posts/editor/model";

export function calendarMonth(key: string, offset = 0) {
  const [year, month] = key.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + offset, 1));
  const id = first.toISOString().slice(0, 7);
  const length = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
  const days = Array.from({ length }, (_, i) => id + "-" + String(i + 1).padStart(2, "0"));
  return { first, id, days, start: (first.getUTCDay() + 6) % 7 + 1 };
}

export function dayLabel(day: string) { return day.split("-").reverse().join("/"); }
export function parseDay(text: string) {
  return manualPublicationDate(text.trim() + " 00:00")?.slice(0, 10);
}

export type Preset = "today" | "week" | "month" | "currentMonth" | "year" | "all";
export function presetRange(preset: Preset, now: Date) {
  const end = localDate(now.toISOString()).slice(0, 10);
  if (preset === "all") return ["", ""];
  if (preset === "year") return [end.slice(0, 4) + "-01-01", end];
  if (preset === "currentMonth") return [end.slice(0, 7) + "-01", end];
  const back = preset === "week" ? 6 : preset === "month" ? 29 : 0;
  return [new Date(Date.parse(end) - back * 86400000).toISOString().slice(0, 10), end];
}

export function wibRange(from: string, until: string) {
  if (!from && !until) return null;
  const start = publicationDate(parseDay(from) + "T00:00");
  const end = publicationDate(parseDay(until) + "T23:59");
  if (start && end && start <= end) return { start, end: new Date(+end + 59999) };
}

export function futureSlot(day: string, time: string, now: Date) {
  const result = publicationDate(day + "T" + time.replace(".", ":"));
  return result && result > now ? result : undefined;
}
