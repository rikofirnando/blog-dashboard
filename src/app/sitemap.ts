import type { MetadataRoute } from "next";
import { cachedSitemap } from "@/server/services/public-cache";

export const revalidate = 3600;
export const dynamic = "force-dynamic";
export default function sitemap(): Promise<MetadataRoute.Sitemap> { return cachedSitemap(); }
