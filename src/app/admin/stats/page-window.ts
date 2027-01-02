import { PAGE_SIZE, paginate } from "@/lib/pagination";

export function statsPageSize(value: unknown) {
  return value === "25" ? 25 : value === "50" ? 50 : 10;
}

export function statsPageWindow(total: number, requested: unknown, size: number) {
  const pagination = paginate(total, requested, size);
  const startIndex = Math.max(0, pagination.start - 1);
  const first = Math.floor(startIndex / PAGE_SIZE) + 1;
  const last = Math.max(first, Math.ceil(pagination.end / PAGE_SIZE));
  return {
    ...pagination,
    pages: Array.from({ length: last - first + 1 }, (_, index) => first + index),
    offset: startIndex % PAGE_SIZE,
  };
}
