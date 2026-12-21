import { getSiteProfile } from "@/server/services/admin-workspace";
import { cachedPostCount, cachedBlogCategories } from "@/server/services/public-cache";
import { Shell, type Locale } from "./shell";

export async function PublicShell({ locale, currentPath, total, categories, email, children, adPage = "other" }: {
  locale?: Locale; currentPath?: string; total?: number; email?: string; categories?: Awaited<ReturnType<typeof cachedBlogCategories>>; children: React.ReactNode; adPage?: "article" | "archive" | "other";
}) {
  const [topics, contact, count] = await Promise.all([
    categories ?? cachedBlogCategories().catch(() => []),
    email ?? getSiteProfile().then(site => site.email).catch(() => ""), total ?? cachedPostCount().catch(() => undefined),
  ]);
  return <Shell total={count} locale={locale} currentPath={currentPath} categories={topics} email={contact}>
    {adPage === "article" ? children : <div data-article-ad-layout><div data-public-ad-body>{children}</div></div>}
    <script src="/public-ads.js" data-ad-page={adPage} defer />
  </Shell>;
}
