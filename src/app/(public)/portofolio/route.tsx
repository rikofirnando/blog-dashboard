import { publicDocument, publicPage } from "@/server/render/public-document";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { blogCreator } from "@/server/services/public-blog";
import { PublicShell } from "../public-shell";

export function GET(request: Request) {
  return publicPage(async () => {
    const locale = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "id";
    const en = locale === "en";
    const [creator, site] = await Promise.all([blogCreator(), getSiteProfile()]);
    const title = en ? "Portfolio" : "Portofolio";
    return publicDocument(await PublicShell({ locale, children: <section className="space-y-4 py-8 sm:py-12">
      <h1 className="font-display text-4xl font-bold">{title}</h1>
      <div className="space-y-3 rounded-card border border-rule bg-card p-6">
        <h2 className="font-display text-2xl font-bold">{creator?.name || "Riko Firnando"}</h2>
        {creator?.bio && <p className="whitespace-pre-wrap text-muted">{creator.bio}</p>}
        <a className="inline-block font-semibold text-accent underline underline-offset-4" href={site.portfolio || "https://learnwithriko.my.id"}>
          {en ? "Open the full portfolio" : "Buka portofolio lengkap"}
        </a>
      </div>
    </section> }), { title: title + " · " + site.title, language: locale });
  });
}
