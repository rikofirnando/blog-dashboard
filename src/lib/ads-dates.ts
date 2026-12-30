const jakarta = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
});

export function jakartaDate(instant: Date) {
  return jakarta.format(instant);
}

export function recentJakartaDates(instant: Date, days: number) {
  const current = new Date(jakartaDate(instant) + "T00:00:00Z");
  current.setUTCDate(current.getUTCDate() - days + 1);
  return Array.from({ length: days }, () => {
    const date = current.toISOString().slice(0, 10);
    current.setUTCDate(current.getUTCDate() + 1);
    return date;
  });
}
