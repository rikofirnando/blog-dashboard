import { publicPostsInput } from "@/lib/public-input";
import { cachedBrowse } from "@/server/services/public-cache";
import { articleCover, siteUrl } from "@/server/services/public-blog";
import { api, query } from "@/server/auth/http";

function cors(request: Request) {
  const origin = request.headers.get("origin");
  const allowed = origin === "https://learnwithriko.my.id" ||
    (process.env.NODE_ENV === "development" && !!origin && /^http:\/\/localhost:\d{1,5}$/.test(origin));
  return { Vary: "Origin", "Access-Control-Allow-Methods": "GET, OPTIONS",
    ...(allowed ? { "Access-Control-Allow-Origin": origin! } : {}) };
}
export const OPTIONS = (request: Request) => new Response(null, { status: 204, headers: cors(request) });
export const GET = api(async (request) => {
  const { limit, lang } = query(request, publicPostsInput);
  const { rows } = await cachedBrowse({ limit, language: lang, latest: true });
  return Response.json({ data: rows.map((row) => {
    const image = articleCover(row);
    const preferred = (row.variants as Record<string, string> | null)?.["960"];
    return { title: row.title, permalink: row.permalink, url: siteUrl("/p/" + row.permalink),
      excerpt: row.excerpt, cover_image: image ? siteUrl(preferred ? "/uploads/" + preferred : image.url) : null,
      category: row.category, tags: row.tags, language: row.language, published_at: row.publishedAt,
      reading_minutes: row.readingMinutes };
  }) }, { headers: { ...cors(request), "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400" } });
});

export const HEAD = () => new Response(null, { status: 405, headers: { Allow: "GET, OPTIONS" } });
