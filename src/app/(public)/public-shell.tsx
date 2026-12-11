import { cachedBlogCategories } from "@/server/services/public-cache";
import { Shell, type Locale } from "./shell";

export async function PublicShell({ locale, currentPath, categories, children, adPage = "other" }: {
  locale?: Locale; currentPath?: string; categories?: Awaited<ReturnType<typeof cachedBlogCategories>>; children: React.ReactNode; adPage?: "article" | "archive" | "other";
}) {
  return <Shell locale={locale} currentPath={currentPath} categories={categories ?? await cachedBlogCategories().catch(() => [])}>
    {adPage === "article" ? children : <div data-article-ad-layout><div data-public-ad-body>{children}</div></div>}
    <script src="/public-ads.js" data-ad-page={adPage} defer />
  </Shell>;
}
