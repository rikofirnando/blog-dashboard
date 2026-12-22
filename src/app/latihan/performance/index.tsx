import type { Locale } from "@/app/(public)/shell";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { translate, practiceHref } from "../common";
import { Baseline } from "../hub";
import { Basics, Profiles, Glossary } from "./theory";
import { Reports, Summary } from "./reports";
import { Practice } from "./practice";
import { Curve } from "./visuals";
import "./performance.css";

export function Performance({ locale }: { locale: Locale }) {
  const t = (id: string, en: string) => translate(locale, id, en);
  const links = [
    ["basics", t("Dasar & Posisi", "Basics & SDLC")],
    ["profiles", t("Jenis Tes", "Test Types")],
    ["metrics", t("Istilah & Grafik", "Metrics & Charts")],
    ["locust", t("Bedah Report Locust", "Locust Report")],
    ["cycles", t("Bandingkan Cycle 1–4", "Compare Cycles 1–4")],
    ["tools", t("Tool & Praktik Shop", "Tools & Shop")],
    ["summary", t("Summary & Checklist", "Summary & Checklist")],
  ];
  return (
    <div className="perf" data-testid="performance-academy-page">
      <header className="perf-pair items-center py-8">
        <div>
          <small>— PERFORMANCE TESTING · {t("PANDUAN PRAKTIK", "PRACTICAL GUIDE")}</small>
          <h1 className="font-display">
            {t("Uji batas sistem.", "Test system limits.")}
            <br />
            {t("Baca datanya dengan ", "Read the data ")}
            <span className="text-accent">{t("jernih.", "clearly.")}</span>
          </h1>
          <p>
            {t(
              "Latihan dengan API Shop sandbox yang sama. Jalankan beban di tool pihak ketiga seperti k6, Locust, JMeter atau Postman.",
              "Practice with the same Shop sandbox API. Generate load in third-party tools like k6, Locust, JMeter or Postman.",
            )}
          </p>
          <div className="flex flex-wrap gap-2 my-4">
            <Button asChild>
              <a href="#basics" data-testid="performance-theory-link">
                {t("Pelajari teori", "Learn the basics")} ↓
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href="#tools" data-testid="performance-tools-link">
                {t("Langsung ke snippet tool", "Jump to snippets")} ↓
              </a>
            </Button>
          </div>
          <Link
            className="text-accent font-semibold"
            href={practiceHref(locale, "/api")}
            data-testid="performance-workbench-link"
          >
            {t("Buka", "Open")} API Workbench →
          </Link>
        </div>
        <figure className="perf-panel perf-hero">
          <small>01 / {t("Simulasi beban", "Simulated load")} · 100 VU</small>
          <Curve
            path="M2 85L12 80L24 79L36 63L44 64L65 35L72 40L88 22L100 25L116 18L128 24L144 16L151 24L164 20L178 22L190 39L202 47L218 76L238 85"
            label="VU · Ramp-up → Steady → Ramp-down"
          />
          <figcaption className="flex flex-wrap justify-between gap-2">
            {["p50 92ms", "p95 360ms", "p99 470ms", "RPS 132", "Error 0.2%"].map((x) => (
              <span key={x}>
                {x.split(" ")[0]}
                <br />
                <b>{x.split(" ")[1]}</b>
              </span>
            ))}
          </figcaption>
        </figure>
      </header>
      <nav aria-label={t("Materi", "Lessons")} className="perf-jumps">
        {links.map(([id, title]) => (
          <a key={id} href={"#" + id} data-testid={"performance-" + id + "-jump-link"}>
            {title}
          </a>
        ))}
      </nav>
      <div className="perf-pair my-6">
        <aside className="perf-panel text-warning">
          <h2>{t("Penting", "Important")}</h2>
          {t(
            "Pengujian beban (load/stress/spike) wajib dijalankan ke lingkungan lokal atau staging yang kamu kelola atau dengan izin tertulis. Jangan arahkan ribuan VU ke situs produksi publik tanpa izin. Contoh memakai BASE_URL dengan default lokal.",
            "Load, stress and spike tests require local or staging systems you own or written permission. Never send thousands of VUs to public production without permission. Examples use BASE_URL with a local default.",
          )}
        </aside>
        <div>
          <small>Sandbox Baseline Check</small>
          <Baseline locale={locale} />
        </div>
      </div>
      <Basics t={t} />
      <Profiles t={t} />
      <Glossary t={t} />
      <Reports t={t} />
      <Summary t={t} />
      <Practice t={t} />
      <footer className="flex flex-wrap gap-3 py-6">
        {[
          ["api", "API Workbench", practiceHref(locale, "/api")],
          ["shop", t("Shop Simulasi", "Shop simulation"), practiceHref(locale, "/shop")],
          [
            "interview",
            t("Bank Soal Interview", "Interview questions"),
            locale === "en" ? "/interview?lang=en" : "/interview",
          ],
        ].map(([id, name, url]) => (
          <Button asChild key={id}>
            <Link data-testid={"performance-" + id + "-footer-link"} href={url}>
              {name} →
            </Link>
          </Button>
        ))}
      </footer>
    </div>
  );
}
