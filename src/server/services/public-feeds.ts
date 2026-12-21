import { publicLanguage } from "../../lib/public-input";
import { blogBrand, feedTitles, siteUrl } from "../../lib/public-seo";
import { cachedBrowse } from "./public-cache";

export const xmlEscape = (text: string) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  .replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char]!);

export async function feed(request: Request, kind: "rss" | "atom", category?: { id: string; title: string }) {
  const input = publicLanguage.optional().safeParse(new URL(request.url).searchParams.get("lang") ?? undefined);
  if (!input.success) return new Response(null, { status: 400 });
  const { rows } = await cachedBrowse({ language: input.data, category: category?.id, limit: 50, latest: true });
  const title = xmlEscape(category ? category.title + " · " + feedTitles[kind] : feedTitles[kind]);
  const brand = xmlEscape(blogBrand);
  const home = xmlEscape(siteUrl("/"));
  const self = xmlEscape(siteUrl(new URL(request.url).pathname + new URL(request.url).search));
  const items = rows.map((row) => ({
    title: xmlEscape(row.title), link: xmlEscape(siteUrl("/p/" + row.permalink)),
    text: xmlEscape(row.excerpt ?? ""), date: new Date(row.publishedAt!),
  }));
  const rss = '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>' +
    `<title>${title}</title><link>${home}</link><description>${brand}</description><atom:link href="${self}" rel="self" type="application/rss+xml"/>` +
    items.map((item) => `<item><title>${item.title}</title><link>${item.link}</link><guid>${item.link}</guid><description>${item.text}</description><pubDate>${item.date.toUTCString()}</pubDate></item>`).join("") +
    "</channel></rss>";
  const atom = '<feed xmlns="http://www.w3.org/2005/Atom">' +
    `<title>${title}</title><id>${home}</id><link href="${home}"/><link href="${self}" rel="self"/><updated>${(items[0]?.date || new Date(0)).toISOString()}</updated><author><name>${brand}</name></author>` +
    items.map((item) => `<entry><title>${item.title}</title><id>${item.link}</id><link href="${item.link}"/><updated>${item.date.toISOString()}</updated><summary>${item.text}</summary></entry>`).join("") + "</feed>";
  return new Response('<?xml version="1.0" encoding="utf-8"?>' + (kind === "rss" ? rss : atom), {
    headers: { "Content-Type": "application/" + kind + "+xml; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
