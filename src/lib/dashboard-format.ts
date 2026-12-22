export function mediaSize(bytes: number) {
  const unit = bytes >= 1e9 ? "GB" : bytes >= 1e6 ? "MB" : bytes >= 1e3 ? "kB" : "B";
  const scale = unit === "GB" ? 1e9 : unit === "MB" ? 1e6 : unit === "kB" ? 1e3 : 1;
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(bytes / scale) + " " + unit;
}

export const dashboardNumber = new Intl.NumberFormat("id-ID");

const dates = ["id-ID", "en-GB"].map(locale => new Intl.DateTimeFormat(locale, {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
}));

export function dashboardDate(value: string | Date, english = false) {
  return dates[Number(english)].format(new Date(value)) + " WIB";
}
