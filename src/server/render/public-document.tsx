/* eslint-disable @next/next/no-head-element, @next/next/no-css-tags -- This route emits a complete HTML document without hydration. */
import type { ReactNode } from "react";
import { blogBrand, defaultSocialImage, feedTitles, metadataText, publicTitle, siteUrl } from "../../lib/public-seo";
import { Shell } from "../../app/(public)/shell";
import { clientIpHash } from "../auth/http";
import { allowPublicSearch } from "../services/rate-limit";

// Load the Node renderer in the Route Handler runtime, outside Next's RSC compiler.
const requireFromApp = process.getBuiltinModule("module").createRequire(process.cwd() + "/package.json");
const { renderToStaticMarkup } = requireFromApp("react-dom/server") as typeof import("react-dom/server");

type PublicHead = {
  title: string; description?: string | null; canonical?: string; language?: "id" | "en"; alternate?: Record<string, string>;
  adOrigins?: string[]; pdf?: boolean; pdfOrigins?: string[]; youtube?: boolean; robots?: string; image?: string; imageAlt?: string; avatarUrl?: string;
  published?: string; modified?: string; structuredData?: object;
};
export function publicDocument(body: ReactNode, head: PublicHead, status = 200, cache = "public, s-maxage=3600, stale-while-revalidate=86400") {
  const locale = head.language ?? "id";
  const title = publicTitle(head.title);
  const description = metadataText(head.description) ?? metadataText(head.title);
  const image = head.image ?? siteUrl(defaultSocialImage);
  const avatarOrigin = head.avatarUrl?.startsWith("https://") ? " " + new URL(head.avatarUrl).origin : "";
  const adOrigins = head.adOrigins?.filter(origin => /^https?:\/\/(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?$/i.test(origin)).map(origin => " " + origin).join("") ?? "";
  const youtubeOrigin = head.youtube ? " https://i.ytimg.com" : "";
  const pdfOrigins = head.pdfOrigins?.filter((origin) => /^https:\/\/(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?$/i.test(origin)) ?? [];
  const pdfPolicy = head.pdf ? [...new Set(pdfOrigins)].map((origin) => " " + origin).join("") + "; worker-src 'self'" : "";
  const html = renderToStaticMarkup(<html lang={locale} data-theme="light">
    <head>
      <meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{title}</title>
      {status === 200 && description && <meta name="description" content={description} />}
      {head.canonical && <link rel="canonical" href={head.canonical} />}
      {(head.robots || status >= 400) && <meta name="robots" content={head.robots ?? "noindex"} />}
      {Object.entries(head.alternate ?? {}).map(([language, url]) => <link key={language} rel="alternate" hrefLang={language} href={url} />)}
      <link rel="alternate" type="application/rss+xml" title={feedTitles.rss} href="/rss.xml" />
      <link rel="alternate" type="application/atom+xml" title={feedTitles.atom} href="/atom.xml" />
      {head.canonical && <>
        <meta property="og:type" content={head.published ? "article" : "website"} /><meta property="og:site_name" content={blogBrand} />
        <meta property="og:title" content={title} /><meta property="og:description" content={description} />
        <meta property="og:url" content={head.canonical} /><meta property="og:locale" content={locale === "en" ? "en_US" : "id_ID"} />
        <meta property="og:image" content={image} /><meta property="og:image:alt" content={head.imageAlt ?? blogBrand} />
        <meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />
        {head.published && <meta property="article:published_time" content={head.published} />}
        {head.modified && <meta property="article:modified_time" content={head.modified} />}
        <meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} /><meta name="twitter:image" content={image} />
        <meta name="twitter:image:alt" content={head.imageAlt ?? blogBrand} />
      </>}
      {head.structuredData && <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(head.structuredData).replace(/</g, "\\u003c") }} />}
      {/* eslint-disable-next-line @next/next/no-sync-scripts -- Apply the saved theme before painting. */}
      <script src="/public-theme.js" />
      <link rel="preload" as="font" href="/fonts/plus-jakarta-sans.woff2" type="font/woff2" crossOrigin="anonymous" />
      <link rel="stylesheet" href="/public-blog.css" />
      <link rel="stylesheet" href="/fonts/ocean-blue.css" />
    </head>
    <body className="bg-paper font-sans text-ink antialiased">
      {body}
      <script src="/public-translate.js" defer />
      <script src="/public-shell.js" defer />
    </body>
  </html>);
  return new Response("<!doctype html>" + html, { status, headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache,
    "Content-Security-Policy": "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://cdn.gtranslate.net; style-src 'self' 'unsafe-inline'; img-src 'self' data:" + avatarOrigin + youtubeOrigin + adOrigins + "; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com; media-src 'self' https:; connect-src 'self' https://challenges.cloudflare.com https://translate-pa.googleapis.com" + pdfPolicy + "; form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    ...(status >= 400 && { "X-Robots-Tag": "noindex" }),
  } });
}

export function publicNotFound(locale: "id" | "en" = "id") {
  const en = locale === "en";
  const title = en ? "Page not found" : "Halaman tidak ditemukan";
  return publicDocument(<Shell locale={locale}><section className="space-y-3 py-16">
    <h1 className="public-title">{title}</h1>
    <a className="text-accent underline" href={en ? "/articles?lang=en" : "/articles"}>
      {en ? "Browse articles" : "Jelajahi artikel"}
    </a>
  </section></Shell>, { title, language: locale }, 404, "no-store");
}

export async function publicSearchLimit(request: Request, locale: "id" | "en") {
  const limit = await allowPublicSearch(clientIpHash(request.headers));
  if (limit.allowed) return;
  const title = locale === "en" ? "Too many searches" : "Terlalu banyak pencarian";
  const response = publicDocument(<Shell locale={locale}><section className="space-y-3 py-16">
    <h1 className="public-title">{title}</h1>
    <p>{locale === "en" ? "Try again in one minute." : "Coba lagi dalam satu menit."}</p>
  </section></Shell>, { title, language: locale }, 429, "no-store");
  response.headers.set("Retry-After", String(limit.retryAfter));
  return response;
}

export async function publicPage(render: () => Promise<Response>) {
  try { return await render(); }
  catch {
    console.error("Halaman blog gagal dimuat.");
    return publicDocument(<Shell><section className="space-y-3 py-16">
      <h1 className="text-3xl font-bold">Halaman belum dapat dimuat</h1>
      <p>Coba buka kembali halaman ini beberapa saat lagi.</p>
    </section></Shell>, { title: "Halaman belum dapat dimuat" }, 500, "no-store");
  }
}
