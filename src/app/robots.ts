import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/public-seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/search", "/preview"] },
    sitemap: siteUrl("/sitemap.xml") };
}
