/* eslint-disable @next/next/no-head-element, @next/next/no-css-tags -- This route emits a complete HTML document without hydration. */
import type { ReactNode } from "react";
import { Shell } from "../../app/(public)/shell";

// Load the Node renderer in the Route Handler runtime, outside Next's RSC compiler.
const requireFromApp = process.getBuiltinModule("module").createRequire(process.cwd() + "/package.json");
const { renderToStaticMarkup } = requireFromApp("react-dom/server") as typeof import("react-dom/server");

export type PublicHead = {
  title: string; description?: string; canonical?: string; language?: "id" | "en"; alternate?: Record<string, string>;
  pdf?: boolean; pdfOrigins?: string[]; youtube?: boolean; robots?: string; image?: string; avatarUrl?: string; published?: string; modified?: string;
};
export function publicDocument(body: ReactNode, head: PublicHead, status = 200, cache = "public, s-maxage=3600, stale-while-revalidate=86400") {
  const locale = head.language ?? "id";
  const avatarOrigin = head.avatarUrl?.startsWith("https://") ? " " + new URL(head.avatarUrl).origin : "";
  const youtubeOrigin = head.youtube ? " https://i.ytimg.com" : "";
  const pdfOrigins = head.pdfOrigins?.filter((origin) => /^https:\/\/(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?$/i.test(origin)) ?? [];
  const pdfPolicy = head.pdf ? [...new Set(pdfOrigins)].map((origin) => " " + origin).join("") + "; worker-src 'self'" : "";
  const html = renderToStaticMarkup(<html lang={locale} data-theme="light">
    <head>
      <meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{head.title}</title>
      {head.description && <meta name="description" content={head.description} />}
      {head.canonical && <link rel="canonical" href={head.canonical} />}
      {head.robots && <meta name="robots" content={head.robots} />}
      {Object.entries(head.alternate ?? {}).map(([language, url]) => <link key={language} rel="alternate" hrefLang={language} href={url} />)}
      <link rel="alternate" type="application/rss+xml" title="Blog Dashboard RSS" href="/rss.xml" />
      <link rel="alternate" type="application/atom+xml" title="Blog Dashboard Atom" href="/atom.xml" />
      {head.image && <>
        <meta property="og:type" content="article" /><meta property="og:site_name" content="Blog Dashboard" />
        <meta property="og:title" content={head.title} /><meta property="og:description" content={head.description ?? ""} />
        <meta property="og:url" content={head.canonical} /><meta property="og:locale" content={locale === "en" ? "en_US" : "id_ID"} />
        <meta property="og:image" content={head.image} /><meta property="og:image:alt" content={head.title} />
        <meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />
        <meta property="article:published_time" content={head.published} /><meta property="article:modified_time" content={head.modified} />
        <meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content={head.title} />
        <meta name="twitter:description" content={head.description ?? ""} /><meta name="twitter:image" content={head.image} />
      </>}
      {/* eslint-disable-next-line @next/next/no-sync-scripts -- Apply the saved theme before painting. */}
      <script src="/public-theme.js" />
      <link rel="preload" as="font" href="/fonts/geist.woff2" type="font/woff2" crossOrigin="anonymous" />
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
    "Content-Security-Policy": "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://cdn.gtranslate.net; style-src 'self' 'unsafe-inline'; img-src 'self' data:" + avatarOrigin + youtubeOrigin + "; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com; media-src 'self' https:; connect-src 'self' https://challenges.cloudflare.com https://translate-pa.googleapis.com" + pdfPolicy + "; form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "strict-origin-when-cross-origin", "X-Content-Type-Options": "nosniff",
  } });
}

export async function publicPage(render: () => Promise<Response>) {
  try { return await render(); }
  catch {
    console.error("Halaman blog gagal dimuat.");
    return publicDocument(<Shell><section className="space-y-3 py-16">
      <h1 className="text-3xl font-bold">Halaman belum dapat dimuat</h1>
      <p>Coba buka kembali halaman ini beberapa saat lagi.</p>
    </section></Shell>, { title: "Halaman belum dapat dimuat · Blog Dashboard", robots: "noindex" }, 500, "no-store");
  }
}
