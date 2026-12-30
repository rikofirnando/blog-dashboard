export type AuditEntry = {
  id: string;
  actor: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
  metadata: unknown;
};

type Run = { entries: AuditEntry[]; earliest: number; latest: number };

export const auditTimeZone = "Asia/Jakarta";
const dayFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: auditTimeZone });
const dayKey = (date: Date | number) => dayFormatter.format(date);

export function auditSections(entries: AuditEntry[]) {
  const sections: { day: string; runs: Run[] }[] = [];
  for (const entry of entries) {
    const time = Date.parse(entry.createdAt);
    const day = dayKey(time);
    let section = sections.at(-1);
    if (!section || section.day !== day) {
      section = { day, runs: [] };
      sections.push(section);
    }
    const run = section.runs.at(-1);
    const first = run?.entries[0];
    if (run && first && first.actor === entry.actor && first.action === entry.action &&
        first.targetType === entry.targetType && first.targetId === entry.targetId &&
        Math.max(run.latest, time) - Math.min(run.earliest, time) <= 5 * 60_000) {
      run.entries.push(entry);
      run.earliest = Math.min(run.earliest, time);
      run.latest = Math.max(run.latest, time);
    } else {
      section.runs.push({ entries: [entry], earliest: time, latest: time });
    }
  }
  return sections;
}

export function auditDayLabel(day: string, now: number, english: boolean) {
  if (day === dayKey(now)) return english ? "Today" : "Hari ini";
  if (day === dayKey(now - 86_400_000)) return english ? "Yesterday" : "Kemarin";
  return new Intl.DateTimeFormat(english ? "en-GB" : "id-ID", {
    timeZone: auditTimeZone, dateStyle: "long",
  }).format(new Date(day + "T00:00:00+07:00"));
}

export function redactAuditMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditMetadata);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key, /password|token|secret|apikey|recoverycodes/i.test(key.replace(/[^a-z]/gi, ""))
      ? "[REDACTED]"
      : redactAuditMetadata(item),
  ]));
}

export function browserSummary(agent: string) {
  const match = agent.match(/\b(Edg(?:A|iOS)?|OPR|Firefox|FxiOS|Chrome|CriOS|Version)\/(\d+)/);
  const names: Record<string, string> = {
    Edg: "Edge", EdgA: "Edge", EdgiOS: "Edge", OPR: "Opera",
    Firefox: "Firefox", FxiOS: "Firefox", Chrome: "Chrome", CriOS: "Chrome", Version: "Safari",
  };
  const browser = agent.match(/\b(Edg(?:A|iOS)?|OPR)\/(\d+)/) ?? match;
  const system = [
    [/Android/, "Android"], [/iPhone|iPad|iPod/, "iOS"], [/Windows/, "Windows"],
    [/CrOS/, "ChromeOS"], [/Macintosh|Mac OS/, "macOS"], [/Linux/, "Linux"],
  ] as const;
  return [browser && `${names[browser[1]]} ${browser[2]}`, system.find(([pattern]) => pattern.test(agent))?.[1]]
    .filter(Boolean).join(" · ") || "—";
}
