/* eslint-disable @next/next/no-img-element -- Static document with an external profile photo. */
import { SocialIcon } from "@/components/ui/social-icon";
import { profilePhoto } from "@/lib/auth-input";
import { publicLanguage } from "@/lib/public-input";
import { siteUrl } from "@/lib/public-seo";
import { author, portfolioDomain, portfolioUrl, socials } from "@/lib/site-social";
import { publicDocument, publicPage } from "@/server/render/public-document";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { cachedBlogCategories } from "@/server/services/public-cache";
import { blogCreator } from "@/server/services/public-blog";
import { PublicShell } from "../public-shell";

const skills = ["QA Manual & Automation", "Networking & Cloudflare", "Linux & Self-Hosting", "Virtualization & DevOps", "Web & Security", "AI"];

export function GET(request: Request) {
  return publicPage(async () => {
    const locale = publicLanguage.catch("id").parse(new URL(request.url).searchParams.get("lang"));
    const en = locale === "en";
    const [creator, site, categories] = await Promise.all([blogCreator(), getSiteProfile(), cachedBlogCategories().catch(() => [])]);
    const avatar = profilePhoto.safeParse(creator?.avatarUrl).data;
    const introduction = site.about?.trim().split(/\n\s*\n/)[0];
    const bio = creator?.bio?.trim().split(/\n\s*\n/)[0];
    const canonical = siteUrl(en ? "/about?lang=en" : "/about");
    const description = en ? "A learning journal for people who like to experiment." : "Catatan perjalanan belajar untuk kamu yang suka mencoba.";
    return publicDocument(await PublicShell({ locale, email: site.email, currentPath: "/about", categories, children:
      <div className="public-about" data-testid="about-profile-layout">
        <header className="public-open"><span className="public-eyebrow">{en ? "Profile" : "Profil"}</span>
          <h1 className="public-title">{en ? "About " : "Tentang "}<span className="text-accent">{en ? "This Blog" : "Blog Ini"}</span></h1>
          <p className="public-intro">{description}</p>
        </header>
        <section className="space-y-4" aria-label={en ? "About this blog" : "Tentang Blog Ini"}>
          <p>{en ? "I started this blog to keep a record of my experiments, including what went wrong and how I fixed it." : introduction || "Saya membuat blog ini supaya hasil ngulik tidak hilang begitu saja. Saya mencatat langkah yang berhasil, kendala yang muncul, dan cara mengatasinya."}</p>
          <p>{en ? "Whether you are setting up your first server or testing a web app, pick a topic and follow along at your own pace." : "Buat kamu yang baru menyiapkan server pertama atau sedang belajar menguji aplikasi web, pilih topik yang kamu butuhkan dan coba langkahnya satu per satu."}</p>
          <ul className="flex flex-wrap gap-2">{categories.map(({slug,name}) =>
            <li key={slug}><a className="public-pill" href={"/category/" + slug + (en ? "?lang=en" : "")}>{name}</a></li>)}</ul>
        </section>
        <section className="public-author" aria-labelledby="creator-name">
          <div className="public-portrait">{avatar ? <img src={avatar} alt={author.name} width={320} height={400} referrerPolicy="no-referrer" /> : "RF"}</div>
          <div className="min-w-0 space-y-4">
            <span className="public-pill">{en ? "Author & editor" : "Penulis & Pengelola Blog"}</span>
            <h2 id="creator-name" className="text-4xl font-bold tracking-tight">{author.name}</h2>
            <p className="font-semibold text-accent">IT & Linux Enthusiast · QA Automation Engineer · Lifelong Learner</p>
            <p>{en ? "I work in QA automation. I like tracing a bug back to its cause and turning that discovery into a repeatable test." : bio || "Saya bekerja di bidang QA Automation. Saya senang menelusuri penyebab bug dan mengubah temuan itu menjadi skenario pengujian yang bisa diulang."}</p>
            <p>{en ? "Outside work, I run services on Linux and experiment with networks at home. Those experiments often become tutorials here." : "Di luar pekerjaan, saya suka mengelola layanan sendiri di Linux dan bereksperimen dengan jaringan di rumah. Dari situlah banyak tutorial di sini bermula."}</p>
            <ul className="flex flex-wrap gap-2">{skills.map(skill => <li key={skill} className="public-pill">{skill}</li>)}</ul>
            <a className="public-button public-primary" data-testid="about-portfolio-link" href={portfolioUrl} target="_blank" rel="noopener noreferrer">{en ? "Visit " : "Kunjungi "}{portfolioDomain} ↗</a>
            <nav className="flex flex-wrap gap-4 text-sm text-accent" aria-label={en ? "Social links" : "Media sosial"}>
              {socials.map(([key,label,url]) => <a className="inline-flex items-center gap-1.5" key={key} href={url} target="_blank" rel="noopener noreferrer"><SocialIcon name={key} />{label}</a>)}
            </nav>
          </div>
        </section>
      </div>
    }), { title: en ? "About" : "Tentang", description, language: locale, avatarUrl: avatar, canonical,
      structuredData: { "@context": "https://schema.org", "@type": "ProfilePage", url: canonical, mainEntity: author },
    }, 200, "no-cache");
  });
}
