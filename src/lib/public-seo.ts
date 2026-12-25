const defaultOrigin = "https://blog.learnwithriko.my.id";
export const blogBrand = "Learn with Riko";
export const feedTitles = { rss: blogBrand + " RSS", atom: blogBrand + " Atom" };
export const defaultSocialImage = "/og/_site.png";

export const siteUrl = (path: string) => new URL(path, process.env.APP_URL || defaultOrigin).href;
export const articlePath = (permalink: string) => "/p/" + permalink;
export const publicTitle = (title: string) => title.trim().toLowerCase().endsWith(blogBrand.toLowerCase())
  ? title.trim() : title.trim() + " | " + blogBrand;
export const metadataText = (value?: string | null) => value?.replace(/\s+/gu, " ").trim() || undefined;

export function publicPageMetadata(label: string, description: string, path: string) {
  const title = publicTitle(label);
  const url = siteUrl(path);
  const image = siteUrl(defaultSocialImage);
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "website", locale: "id_ID", siteName: blogBrand, title, description, url,
      images: [{ url: image, width: 1200, height: 630, alt: blogBrand }] },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image, alt: blogBrand }] },
  } as const;
}

export function articleCanonical(permalink: string, override?: string | null) {
  const own = new URL(siteUrl(articlePath(permalink)));
  if (!override) return own.href;
  try {
    const url = new URL(override);
    if (url.username || url.password) return own.href;
    if (url.host === own.host && /^https?:$/.test(url.protocol)) {
      url.protocol = own.protocol;
      url.pathname = url.pathname.replace(/\/+$/, "") || "/";
      if (url.pathname === own.pathname || url.pathname === "/" + permalink + ".html") return own.href;
    }
    if (url.protocol !== "https:" && url.origin !== own.origin) return own.href;
    url.hash = "";
    return url.href;
  } catch {
    return own.href;
  }
}

export function collectionIsIndexable(section: string | undefined, count: number) {
  return count >= (section === "tag" ? 2 : 1);
}

export function wibDate(date: Date) {
  return new Date(+date + 7 * 60 * 60 * 1000).toISOString().replace(/Z$/, "+07:00");
}
