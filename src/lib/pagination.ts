export const PAGE_SIZE = 20;

export function paginate(total: number, requested: unknown, size = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(total / size));
  const page = typeof requested === "string" && /^-?\d+$/.test(requested) ? Number(requested) : 1;
  const current = Math.min(totalPages, Math.max(1, page));
  return { current, totalPages, start: total ? (current - 1) * size + 1 : 0, end: Math.min(current * size, total) };
}

export function pageWindow(current: number, last: number): (number | "start-gap" | "end-gap")[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, "end-gap", last];
  if (current >= last - 3) return [1, "start-gap", last - 4, last - 3, last - 2, last - 1, last];
  return [1, "start-gap", current - 1, current, current + 1, "end-gap", last];
}
