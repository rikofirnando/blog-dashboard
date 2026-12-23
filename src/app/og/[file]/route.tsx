import { stripEmDash } from "@/lib/display-text";
import { ImageResponse } from "next/og";
import { slug } from "@/lib/article-input";
import { blogBrand, defaultSocialImage, metadataText } from "@/lib/public-seo";
import { cachedArticle } from "@/server/services/public-cache";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const key = slug.safeParse(file.endsWith(".png") ? file.slice(0, -4) : "");
  const article = key.success ? await cachedArticle(key.data) : undefined;
  if (!article && "/og/" + file !== defaultSocialImage) return new Response(null, { status: 404 });
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      background: "#082540", color: "#f0f9ff", padding: 72 }}>
      <span style={{ fontSize: 32, color: "#7dd3fc" }}>{blogBrand}{article?.category ? " · " + article.category : ""}</span>
      <span style={{ fontSize: 64, lineHeight: 1.1, maxWidth: 1056, overflow: "hidden", maxHeight: 320 }}>{stripEmDash(metadataText(article?.seoTitle) ?? article?.title ?? "Blog Teknologi")}</span>
      <span style={{ fontSize: 24, color: "#bae6fd" }}>{article?.author || "learnwithriko.my.id"}</span>
    </div>, { width: 1200, height: 630,
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
