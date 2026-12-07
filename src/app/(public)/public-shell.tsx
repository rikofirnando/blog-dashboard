import { cachedBlogCategories } from "@/server/services/public-cache";
import { Shell, type Locale } from "./shell";

export async function PublicShell({ locale, children, adPage = "other" }: {
  locale?: Locale; children: React.ReactNode; adPage?: "article" | "archive" | "other";
}) {
  return <Shell locale={locale} categories={await cachedBlogCategories().catch(() => [])}>
    {adPage === "article" ? children : <div data-article-ad-layout><div data-public-ad-body>{children}</div></div>}
    <script src="/public-ads.js" data-ad-page={adPage} defer />
  </Shell>;
}
