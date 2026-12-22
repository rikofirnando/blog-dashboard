import { unstable_cache } from "next/cache";
import { articleLinks, browsePosts, hasPublicArticleViews, publicPostCount, publicBlogTags, publicBlogCategories, publicCategoryPreviews, readPublicArticle, publicTaxonomy, sitemapItems } from "./public-blog";

const options = { revalidate: 3600, tags: ["public-blog"] };
export const cachedArticle = unstable_cache(async (key: string) => await readPublicArticle(key) ?? null, ["public-article-v4"], options);
export const cachedArticleLinks = unstable_cache(articleLinks, ["public-article-links-v6"], options);
export const cachedBrowse = unstable_cache(browsePosts, ["public-browse-v4"], options);
export const cachedTaxonomy = unstable_cache(async (...args: Parameters<typeof publicTaxonomy>) => await publicTaxonomy(...args) ?? null, ["public-taxonomy-v2"], options);

export const cachedSitemap = unstable_cache(sitemapItems, ["public-sitemap-v4"], options);

export const cachedPostCount = unstable_cache(publicPostCount, ["public-post-count"], options);
export const cachedTags = unstable_cache(publicBlogTags, ["public-tags"], options);
export const cachedBlogCategories = unstable_cache(publicBlogCategories, ["public-blog-categories-v3"], options);
export const cachedCategoryPreviews = unstable_cache(publicCategoryPreviews, ["public-category-previews-v4"], options);

export const cachedPublicViewAvailability = unstable_cache(hasPublicArticleViews, ["public-view-availability"], options);
