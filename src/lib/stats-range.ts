export type DateRange = { from: string; to: string };
type Resolution = "day" | "week" | "month";
const dayMs = 86_400_000;
const timestamp = (day: string) => Date.parse(day + "T00:00:00Z");
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const shiftDay = (day: string, offset: number) => iso(timestamp(day) + offset * dayMs);
export const rangeLength = ({ from, to }: DateRange) => Math.round((timestamp(to) - timestamp(from)) / dayMs) + 1;
export const resolutionFor = (range: DateRange): Resolution => {
  const days = rangeLength(range);
  return days <= 31 ? "day" : days <= 180 ? "week" : "month";
};

export function precedingRange(range: DateRange): DateRange {
  return { from: shiftDay(range.from, -rangeLength(range)), to: shiftDay(range.from, -1) };
}

export function statsRanges(range: DateRange, resolution = resolutionFor(range)): DateRange[] {
  const ranges: DateRange[] = [];
  for (let from = range.from; from <= range.to;) {
    const date = new Date(timestamp(from));
    const next = resolution === "month" ? iso(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
      : shiftDay(from, resolution === "week" ? 7 : 1);
    ranges.push({ from, to: next <= range.to ? shiftDay(next, -1) : range.to });
    from = next;
  }
  return ranges;
}

export function calendarStart(end: string) {
  const date = new Date(timestamp(end));
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - 11);
  return date.toISOString().slice(0, 10);
}
