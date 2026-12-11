import type { Locale } from "@/app/(public)/shell";

export const translate = (locale: Locale, id: string, en: string) => locale === "en" ? en : id;
export const practiceHref = (locale: Locale, path = "", query: Record<string, string> = {}) => {
  const params = new URLSearchParams(query);
  if (locale === "en") params.set("lang", "en");
  return "/latihan" + path + (params.size ? "?" + params : "");
};
const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export const money = (amount: number) => rupiah.format(amount);
export const control = "block min-h-10 w-full rounded-md border border-rule bg-card px-3 py-2 text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60";
export const link = "font-semibold text-accent underline underline-offset-4 focus-visible:outline-focus";
