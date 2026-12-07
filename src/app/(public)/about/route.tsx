/* eslint-disable @next/next/no-img-element -- Public routes emit static markup for profile photos. */
import { Icon } from "@/components/ui/icon";
import { SocialIcon, socialControl } from "@/components/ui/social-icon";
import { creatorSocials } from "@/lib/admin-input";
import { profilePhoto } from "@/lib/auth-input";
import { publicLanguage } from "@/lib/public-input";
import { publicDocument, publicPage } from "@/server/render/public-document";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { blogCreator } from "@/server/services/public-blog";
import { PublicShell } from "../public-shell";

export function GET(request: Request) {
  return publicPage(async () => {
    const locale = publicLanguage.catch("id").parse(new URL(request.url).searchParams.get("lang"));
    const en = locale === "en";
    const [creator, site] = await Promise.all([blogCreator(), getSiteProfile()]);
    const name = creator?.name || "Riko Firnando";
    const avatar = profilePhoto.safeParse(creator?.avatarUrl).data;
    const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
    const links = { ...site, linkedin: site.linkedin || creator?.linkedin, website: site.website || site.portfolio || "https://learnwithriko.my.id" };
    const keys = Object.keys(creatorSocials) as (keyof typeof creatorSocials)[];
    const introduction = site.about || (en
      ? "Blog Dashboard is a place to document what I learn and turn practical notes into tutorials others can follow. I write about software development, self-hosting, and the tools I use to build and maintain projects. The blog brings guides, examples, and project notes together so readers can revisit them as they work through similar problems."
      : "Blog Dashboard berawal dari kebiasaan mencatat hal yang saya pelajari dan mengubahnya menjadi tutorial yang bisa diikuti pembaca lain. Topiknya meliputi pengembangan perangkat lunak, self-hosting, serta alat yang saya gunakan untuk membangun dan memelihara proyek. Panduan, contoh, dan catatan proyek dikumpulkan di sini agar mudah dirujuk saat pembaca menghadapi persoalan serupa.");
    return publicDocument(await PublicShell({ locale, children: <div className="mx-auto max-w-3xl space-y-8 py-8 sm:py-12">
      <header className="flex flex-col items-start gap-5 rounded-card border border-rule bg-card p-5 sm:flex-row sm:gap-6 sm:p-8">
        <div className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border border-rule bg-paper text-3xl font-bold text-accent" aria-hidden="true">
          {initials}
          {avatar && <img src={avatar} alt="" width={96} height={96} referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
        </div>
        <div className="min-w-0 space-y-3">
          <p className="text-sm font-semibold text-accent">{en ? "Blog creator" : "Pembuat blog"}</p>
          <h1 className="break-words font-display text-3xl font-bold sm:text-4xl">{name}</h1>
          <p className="whitespace-pre-wrap break-words text-muted">{creator?.bio || (en ? "I write tutorials and document what I learn while building projects." : "Saya menulis tutorial dan mencatat hal yang saya pelajari saat mengerjakan proyek.")}</p>
          <nav className="flex flex-wrap gap-2" aria-label={en ? "Creator links" : "Tautan pembuat"}>
            {keys.map((key) => {
              const url = links[key];
              if (!url) return null;
              return <a key={key} className={socialControl} href={key === "email" ? "mailto:" + url : url}
                target={key === "email" ? undefined : "_blank"} rel="noopener noreferrer" title={creatorSocials[key]} aria-label={creatorSocials[key]}>
                {key === "website" || key === "email" ? <Icon name={key === "website" ? "link" : "mail"} /> : <SocialIcon name={key} />}
              </a>;
            })}
          </nav>
        </div>
      </header>
      <section aria-labelledby="about-blog" className="space-y-3">
        <h2 id="about-blog" className="font-display text-2xl font-bold">{en ? "About this blog" : "Tentang Blog Ini"}</h2>
        <p className="whitespace-pre-wrap break-words leading-relaxed text-muted">{introduction}</p>
      </section>
    </div> }), { title: (en ? "About" : "Tentang") + " · " + site.title, description: site.description || undefined, language: locale, avatarUrl: avatar },
    200, "no-cache");
  });
}
