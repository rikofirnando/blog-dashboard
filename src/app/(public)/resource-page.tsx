import { unstable_cache } from "next/cache";
import Script from "next/script";
import { listResources, renderResource } from "@/server/services/resources";
import type { Kind } from "@/lib/resources";
import { PublicShell } from "./public-shell";
import { ShellScript } from "./shell-script";
import { ResourceList } from "./resource-list";
import "./resources.css";

const cachedMarkdown = unstable_cache(renderResource, ["resources-markdown-v2"], { revalidate: 3600 });

export type ResourcePageProps = { searchParams: Promise<{ lang?: string }> };
export async function ResourcePage({ searchParams, kind }: ResourcePageProps & { kind: Kind }) {
  const en = (await searchParams).lang === "en";
  const downloads = kind === "downloads";
  const items = await listResources(kind, true);
  const rows = await Promise.all(
    items.map(async (item) => {
      if ("fullAnswer" in item) {
        const { fullAnswer, ...fields } = item;
        return { ...fields, html: await cachedMarkdown(fullAnswer) };
      }
      const { description, ...fields } = item;
      return { ...fields, html: description ? await cachedMarkdown(description) : "" };
    }),
  );
  return (
    <PublicShell locale={en ? "en" : "id"} currentPath={downloads ? "/unduh" : "/interview"}>
      <section className="resource-page space-y-6 py-8">
        <header className="public-open">
          <span className="public-eyebrow">
            {downloads ? (en ? "Downloads & projects" : "Unduh & Karya") : en ? "Career preparation" : "Persiapan Karier"}
          </span>
          <h1 className="public-title">
            {downloads ? (en ? "Apps & " : "Aplikasi & ") : en ? "Prepare for an " : "Panduan & Soal "}
            <span className="text-accent">{downloads ? (en ? "Projects" : "Karya") : "Interview"}</span>
          </h1>
          <p className="mt-4 max-w-2xl text-muted">
            {downloads
              ? en
                ? "Explore free apps and tools. Try a demo or download a release from GitHub."
                : "Jelajahi aplikasi dan alat gratis. Coba demo atau unduh rilisnya lewat GitHub."
              : en
                ? "Practice technical and behavioral questions. Answer first, then compare with the guide and references."
                : "Latih jawaban teknis dan behavioral. Jawab dulu, lalu bandingkan dengan panduan dan sumber bacaan."}
          </p>
        </header>
        <ResourceList rows={rows} downloads={downloads} en={en} />
      </section>
      <Script src="/public-translate.js" strategy="afterInteractive" />
      <ShellScript />
    </PublicShell>
  );
}
