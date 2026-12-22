import { cachedPostCount, cachedBlogCategories } from "@/server/services/public-cache";
import { getSiteProfile } from "@/server/services/admin-workspace";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShellScript } from "@/app/(public)/shell-script";
import { Shell } from "@/app/(public)/shell";
import { ThemeToggle } from "@/app/(public)/theme-toggle";
import "../../../../public/fonts/ocean-blue.css";
import { Button } from "@/components/ui/button";
import { couriers, categories, idParam, type Checkout } from "@/lib/practice/schemas";
import { readPracticeSettings } from "@/server/services/practice/workspace";
import { PracticeAccount } from "../account";
import { Catalog, ProductDetail } from "../catalog";
import { CartPage, CheckoutPage, OrderDetail, OrdersPage } from "../checkout";
import { PracticeClient } from "../client";
import { practiceHref, translate } from "../common";
import { Performance } from "../performance";
import { RegistrationLocators } from "../form-mahasiswa/locators";
import { Registration } from "../form-mahasiswa";
import { Academy } from "../qa-manual";
import { Hub } from "../hub";
import { Inspector } from "../inspector";
import { LabNavigation } from "../navigation";
import { WorkspaceReset } from "../reset";
import { Workbench } from "../workbench";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const hub = !(await params).path?.length;
  const en = (await searchParams).lang === "en";
  return {
    title: (en ? "QA Practice Lab" : "Lab Latihan QA") + " · Learn with Riko",
    description: en ? "A mini marketplace for practicing software testing." : "Mini marketplace untuk berlatih pengujian perangkat lunak.",
    robots: { index: hub, follow: hub },
    referrer: "no-referrer",
  };
}

const sections = new Set(["hub", "shop", "cart", "checkout", "orders", "register", "login", "api", "performance", "form-mahasiswa", "qa-manual"]);

export default async function PracticePage({ params, searchParams }: Props) {
  const [route, query, { enabled }, topics, total, email] = await Promise.all([
    params, searchParams, readPracticeSettings(), cachedBlogCategories().catch(() => []), cachedPostCount().catch(() => undefined),
    getSiteProfile().then(site => site.email).catch(() => ""),
  ]);
  const path = route.path ?? [];
  const [section = "hub", rawId] = path;
  const id = idParam.safeParse(rawId).data;
  if (!sections.has(section) || path.length > 2 || section === "hub" && path.length ||
    path.length === 2 && (id === undefined || section !== "shop" && section !== "orders")) notFound();

  const locale = query.lang === "en" ? "en" : "id";
  const t = (id: string, en: string) => translate(locale, id, en);
  const string = (key: string) => typeof query[key] === "string" ? query[key] : "";
  const page = Math.max(1, Math.min(10_000, idParam.safeParse(string("page")).data ?? 1));
  const category = categories.find((item) => item === query.category) ?? "";
  const courier: Checkout["courier"] = couriers.find((item) => item === query.courier) ?? "REGULAR";
  const content = {
    hub: <Hub locale={locale} />,
    shop: id ? <ProductDetail id={id} /> : <Catalog filters={{
      page, category, search: string("search").slice(0, 80), inStock: query.inStock === "true" || query.inStock === "false" ? query.inStock : "",
      mine: query.mine === "true",
    }} />,
    cart: <CartPage />,
    checkout: <CheckoutPage initialCourier={courier} initialPromo={string("promo").slice(0, 50)} />,
    orders: id ? <OrderDetail id={id} simulationError={query.simulation === "error"} /> : <OrdersPage page={page} />,
    register: <PracticeAccount register />,
    login: <PracticeAccount register={false} registered={query.registered === "1"} />,
    api: <Workbench key={string("tag")} initialTag={string("tag")} />,
    "form-mahasiswa": <Registration />,
    "qa-manual": <Academy locale={locale} />,
    performance: <Performance locale={locale} />,
  }[section];
  const url = path.length ? "/" + path.join("/") : "";
  const preservedQuery = Object.fromEntries(Object.entries(query).filter(([key, value]) => key !== "lang" && typeof value === "string")) as Record<string, string>;
  return <Shell total={total} categories={topics} email={email} newsletter={section !== "login" && section !== "register"} currentPath="/latihan" locale={locale} themeControl={<ThemeToggle locale={locale} testId="practice-theme-toggle-button" />} localeLinks={{
    id: practiceHref("id", url, preservedQuery), en: practiceHref("en", url, preservedQuery),
  }}>
    <ShellScript />
    <div className="space-y-5 py-6 sm:space-y-7 sm:py-9">
      <aside className="flex items-start gap-2 rounded-md border border-rule bg-card p-3 text-sm font-medium" data-testid="practice-simulation-banner">
        {t("Lingkungan simulasi, tidak ada transaksi uang sungguhan. Jangan memakai kata sandi atau data asli Anda.",
          "Simulation environment. No real money is involved. Do not use your real password or personal data.")}
      </aside>
      {enabled ? <PracticeClient locale={locale}>
        <LabNavigation section={section} />
        {["shop", "orders", "cart"].includes(section) && <Link className="block text-right text-sm font-semibold text-accent underline underline-offset-4" data-testid={section + "-api-link"} href={practiceHref(locale, "/api", { tag: section === "shop" ? "products" : section })}>{t("Uji di API →", "Test in API →")}</Link>}
        {content}
        <div className="group/lab flex flex-wrap items-start justify-between gap-4 rounded-card border border-rule bg-card p-4">
          <Inspector />
          {section === "form-mahasiswa" && <RegistrationLocators />}
          {section === "hub" && <WorkspaceReset />}
        </div>
      </PracticeClient> : <section className="space-y-4" data-testid="practice-disabled-message">
        <h1 className="font-display text-3xl font-bold">{t("Lab latihan sedang dinonaktifkan", "The practice lab is disabled")}</h1>
        <Button asChild variant="outline"><Link href={locale === "en" ? "/articles?lang=en" : "/articles"}
          data-testid="practice-disabled-articles-link">{t("Baca artikel", "Browse articles")}</Link></Button>
      </section>}
    </div>
  </Shell>;
}
