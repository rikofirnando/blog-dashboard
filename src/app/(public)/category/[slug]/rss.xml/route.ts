import { slug as publicSlug } from "@/lib/article-input";
import { feed } from "@/server/services/public-feeds";
import { cachedTaxonomy } from "@/server/services/public-cache";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const current = publicSlug.safeParse((await params).slug);
  const category = current.success ? await cachedTaxonomy("category", current.data) : undefined;
  return category ? feed(request, "rss", category) : new Response(null, { status: 404 });
}
