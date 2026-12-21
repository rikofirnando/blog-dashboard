import Link from "next/link";
import type { Locale } from "@/app/(public)/shell";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { practiceHref, translate } from "./common";

const lessons = [
  {
    key: "shop", url: "/shop", icon: "grid", title: "UI Automation",
    intro: ["Uji katalog, keranjang, checkout, dan riwayat pesanan dengan locator yang stabil.", "Test the catalogue, cart, checkout, and order history with stable locators."],
    positive: ["Filter katalog, pilih satu item, dan verifikasi invoice setelah pembayaran PAID.", "Filter the catalogue, select one item, and check its invoice after a PAID payment."],
    negative: ["Cari Monitor 24 Inci IPS (stok 0) dan periksa bahwa tombol beli tidak dapat digunakan.", "Find the 24-inch IPS monitor (stock 0) and verify that purchase controls are unavailable."],
    action: ["Buka marketplace", "Open marketplace"],
  },
  {
    key: "api", url: "/api", icon: "codeBlock", title: "API Testing",
    intro: ["Split API Console dengan Authorize Bearer, Auto-Assertion QA, dan OpenAPI JSON. Cek hasilnya di Shop & Orders.", "Split API Console with Bearer authorization, QA auto-assertions and OpenAPI JSON. Verify in Shop & Orders."],
    positive: ["Ambil 10 produk, cek urutan ID, dan cocokkan limit, offset, dan total.", "Fetch 10 products and check ID order, limit, offset, and total."],
    negative: ["Coba ubah produk seed dan periksa respons 403 SEED_PRODUCT_READONLY.", "Try to update a seed product and verify the 403 SEED_PRODUCT_READONLY response."],
    action: ["Buka latihan API", "Open API practice"],
  },
  {
    key: "performance", url: "/performance", icon: "chart", title: "Performance Testing",
    intro: ["Susun baseline waktu respons dan cek pengaruh ukuran halaman pada hasil.", "Plan a response-time baseline and check how page size affects results."],
    positive: ["Bandingkan p50 dan p95 dari kueri katalog yang sama dengan limit 10 dan 100.", "Compare p50 and p95 for the same catalogue query at limits of 10 and 100."],
    negative: ["Uji limit 101 dan pisahkan respons 400 saat membaca metrik latensi sukses.", "Try limit 101 and separate the 400 responses when reading successful-request latency."],
    action: ["Buka latihan performa", "Open performance practice"],
  },
] as const;

function Scenario({ lesson, locale }: { lesson: typeof lessons[number]; locale: Locale }) {
  const t = (id: string, en: string) => translate(locale, id, en);
  return <div className="space-y-2">
    <h3 className="text-sm font-bold">{t("Ide skenario uji", "Test scenario ideas")}</h3>
    <dl className="space-y-2 text-sm">
      <div><dt className="font-semibold text-accent">{t("Positif", "Positive")}</dt><dd>{t(lesson.positive[0], lesson.positive[1])}</dd></div>
      <div><dt className="font-semibold text-accent">{t("Negatif", "Negative")}</dt><dd>{t(lesson.negative[0], lesson.negative[1])}</dd></div>
    </dl>
  </div>;
}

export function Hub({ locale }: { locale: Locale }) {
  const t = (id: string, en: string) => translate(locale, id, en);
  return <section className="space-y-6">
    <header className="public-open"><span className="public-eyebrow">{t("Praktik QA", "QA Practice")}</span>
      <h1 className="max-w-3xl font-display text-4xl font-bold tracking-tight sm:text-6xl">{t("Lab Latihan ", "QA Practice ")}<span className="text-accent">{t("QA", "Lab")}</span></h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">{t("Mentoring QA dengan mini marketplace yang bisa diuji dari UI hingga API. Pilih modul untuk mulai berlatih.",
        "A mini marketplace for QA mentoring, from UI flows to API checks. Choose a module to get started.")}</p>
    </header>
    <div className="grid gap-4 lg:grid-cols-3">
      {lessons.map((lesson) => <Card key={lesson.key} className="flex flex-col gap-4" data-testid={`hub-${lesson.key}-module-card`}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md bg-paper text-accent"><Icon name={lesson.icon} /></span>
          <h2 className="font-display text-xl font-bold">{lesson.title}</h2>
        </div>
        <p className="text-muted">{t(lesson.intro[0], lesson.intro[1])}</p>
        <Scenario lesson={lesson} locale={locale} />
        <Button asChild className="mt-auto self-start"><Link href={practiceHref(locale, lesson.url)}
          data-testid={`hub-${lesson.key}-module-link`}>{t(lesson.action[0], lesson.action[1])}<Icon name="arrow" small /></Link></Button>
      </Card>)}
    </div>
  </section>;
}

export function ModulePage({ locale, performance }: { locale: Locale; performance: boolean }) {
  const lesson = lessons[performance ? 2 : 1];
  const t = (id: string, en: string) => translate(locale, id, en);
  return <Card className="max-w-3xl space-y-5">
    <h1 className="font-display text-4xl font-bold">{lesson.title}</h1>
    <p className="text-muted">{t(lesson.intro[0], lesson.intro[1])}</p>
    <Scenario lesson={lesson} locale={locale} />
    <Button asChild><Link prefetch={false} href="/api/practice/products" data-testid={lesson.key + "-catalog-json-link"}>{t("Lihat respons JSON katalog", "View the catalogue JSON response")}</Link></Button>
  </Card>;
}
