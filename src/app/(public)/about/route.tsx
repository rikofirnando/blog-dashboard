/* eslint-disable @next/next/no-img-element -- Document responses use fixed-size native images. */
import { Icon } from "@/components/ui/icon";
import { SocialIcon } from "@/components/ui/social-icon";
import { creatorSocials } from "@/lib/admin-input";
import { profilePhoto } from "@/lib/auth-input";
import { publicLanguage } from "@/lib/public-input";
import { publicDocument, publicPage } from "@/server/render/public-document";
import { siteUrl } from "@/lib/public-seo";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { cachedBlogCategories } from "@/server/services/public-cache";
import { blogCreator } from "@/server/services/public-blog";
import { PageBanner, blogTopics, portfolioUrl } from "../public-ui";
import { PublicShell } from "../public-shell";

export function GET(request: Request) {
  return publicPage(async () => {
    const locale = publicLanguage.catch("id").parse(new URL(request.url).searchParams.get("lang"));
    const en = locale === "en";
    const [creator, site, categories] = await Promise.all([blogCreator(), getSiteProfile(), cachedBlogCategories().catch(() => [])]);
    const name = creator?.name || "Riko Firnando";
    const avatar = profilePhoto.safeParse(creator?.avatarUrl).data;
    const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
    const website = site.website || site.portfolio;
    const links = { ...site, linkedin: site.linkedin || creator?.linkedin,
      website: website.replace(/\/$/, "") === portfolioUrl ? "" : website };
    const keys = Object.keys(creatorSocials) as (keyof typeof creatorSocials)[];
    const title = en ? "About" : "Tentang";
    return publicDocument(await PublicShell({ locale, currentPath: "/about", categories, children: <>
      <PageBanner icon="person" title={title} description={en ? "Meet the creator behind the blog." : "Kenali pembuat blog dan topik yang dibahas di sini."} />
      <div className="public-profile-grid" data-testid="about-profile-layout">
        <section className="public-profile-card public-profile-main" aria-labelledby="creator-name">
          <div className="public-avatar" aria-hidden="true">
            {avatar ? <img src={avatar} alt="" width={112} height={112} referrerPolicy="no-referrer" /> : <span>{initials}</span>}
          </div>
          <div className="min-w-0 space-y-3">
            <h2 id="creator-name">{name}</h2>
            <p className="public-pill">{en ? "Blog creator" : "Pembuat blog"}</p>
            {creator?.bio && <p className="whitespace-pre-wrap break-words leading-relaxed text-muted">{creator.bio}</p>}
            <ul className="flex flex-wrap gap-2">{blogTopics.map((topic) => <li className="public-pill" key={topic.id}><Icon name={topic.icon} small />{en ? topic.en : topic.id}</li>)}</ul>
            <nav className="flex flex-wrap gap-2" aria-label={en ? "Creator links" : "Tautan pembuat"}>
              <a className="public-button public-primary" data-testid="about-portfolio-link" href={portfolioUrl} target="_blank" rel="noopener noreferrer">
                <Icon name="external" />{en ? "Visit learnwithriko.my.id" : "Kunjungi learnwithriko.my.id"}
              </a>
              {keys.map((key) => {
                const url = links[key];
                if (!url) return null;
                const label = key === "email" ? en ? "Public email" : "Email publik"
                  : creatorSocials[key];
                return <a key={key} className="public-button public-secondary" href={key === "email" ? "mailto:" + url : url}
                  target={key === "email" ? undefined : "_blank"} rel="noopener noreferrer">
                  {key === "website" || key === "email" ? <Icon name={key === "website" ? "external" : "mail"} /> : <SocialIcon name={key} />}{label}
                </a>;
              })}
            </nav>
          </div>
        </section>
        <section className="public-profile-card public-profile-topics" aria-labelledby="about-blog">
          <span className="public-icon-tile"><Icon name="articles" /></span>
          <h2 id="about-blog">{en ? "About this blog" : "Tentang Blog Ini"}</h2>
          <p className="whitespace-pre-wrap break-words leading-relaxed text-muted">{site.about || site.description || (en
            ? "This blog brings together tutorials, technical notes, and examples on software development, networking, and self-hosting."
            : "Blog ini menghimpun tutorial, catatan teknis, dan contoh seputar pengembangan perangkat lunak, jaringan, dan self-hosting.")}</p>
          {categories.length > 0 && <ul className="public-topic-grid">{categories.slice(0, 6).map(({ slug, name }) =>
            <li key={slug}><a className="public-topic-link" href={"/category/" + slug + (en ? "?lang=en" : "")}>
              <Icon name="folder" small />{name}
            </a></li>)}</ul>}
        </section>
      </div>
    </> }), { title, description: site.about || site.description, language: locale, avatarUrl: avatar,
      canonical: siteUrl(en ? "/about?lang=en" : "/about") },
    200, "no-cache");
  });
}
