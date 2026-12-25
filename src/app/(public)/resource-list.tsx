"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { Resource } from "@/lib/resources";

type Row = (
  | Omit<Extract<Resource, { title: string }>, "description">
  | Omit<Extract<Resource, { question: string }>, "fullAnswer">
) & { html: string };
type Download = Extract<Row, { title: string }>;
const storageKey = "riko-interview-mastery-v1";
const secondary = "public-button public-secondary";
const primary = "public-button public-primary";
const field = "rounded-lg border border-rule bg-card px-3 py-2";
const external = { target: "_blank", rel: "noopener noreferrer" };
function Project({ item, en, index }: { item: Download; en: boolean; index: number }) {
  const icon =
    item.iconKey === "codeBlock" || item.iconKey === "grid" || item.iconKey === "articles"
      ? item.iconKey
      : /cli|script|automation/i.test(item.category)
        ? "codeBlock"
        : /web/i.test(item.category)
          ? "grid"
          : "download";
  return (
    <article
      id={item.slug}
      data-testid={"unduh-card-" + item.slug}
      className={"resource-card project" + (item.isFeatured && index === 0 ? " spotlight" : "")}
      style={{ animationDelay: Math.min(index, 6) * 50 + "ms" }}
    >
      <div className="project-art">
        {item.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Covers are external URLs supplied by editors.
          <img
            src={item.coverImageUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <Icon name={icon} />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-accent">
          {item.category} {item.version && " · " + item.version} {item.license}{" "}
          {item.isFeatured && (en ? "★ Featured" : "★ Unggulan")}
        </div>
        <h2 className="text-2xl font-bold">{item.title}</h2>
        <p className="line-clamp-3 text-muted">{item.summary}</p>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...item.platformTags, ...item.techStack])].map((tag) => (
            <span className="resource-tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
        {item.html && (
          <details>
            <summary data-testid={"unduh-details-" + item.slug}>{en ? "Release notes" : "Catatan rilis"}</summary>
            <div className="resource-prose" dangerouslySetInnerHTML={{ __html: item.html }} />
          </details>
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          {item.downloadUrl && (
            <a {...external} className={primary} data-testid={"unduh-release-" + item.slug} href={item.downloadUrl}>
              {en ? "Download release" : "Unduh Rilis"} ↗
            </a>
          )}
          {item.githubUrl && (
            <a
              {...external}
              className={item.downloadUrl ? secondary : primary}
              data-testid={"unduh-github-" + item.slug}
              href={item.githubUrl}
            >
              {en ? "View on GitHub" : "Lihat di GitHub"} ↗
            </a>
          )}
          {item.demoUrl && (
            <a {...external} className={secondary} data-testid={"unduh-demo-" + item.slug} href={item.demoUrl}>
              Live Demo ↗
            </a>
          )}
          {item.docsUrl && (
            <a {...external} className={secondary} data-testid={"unduh-guide-" + item.slug} href={item.docsUrl}>
              {en ? "Read guide" : "Baca Panduan"} →
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function ResourceList({ rows, downloads, en }: { rows: Row[]; downloads: boolean; en: boolean }) {
  const t = (id: string, english: string) => (en ? english : id);
  const prefix = downloads ? "unduh" : "interview";
  const [q, search] = useState("");
  const [category, filter] = useState("");
  const [level, setLevel] = useState("");
  const [progress, setProgress] = useState("");
  const [featured, toggle] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const [known, setKnown] = useState<string[]>([]);
  const [message, notify] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (downloads) return;
    const frame = requestAnimationFrame(() => {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        if (Array.isArray(stored)) setKnown(rows.filter((r) => stored.includes(r.id)).map((r) => r.id));
      } catch {}
      const match = rows.find((r) => "#" + r.slug === location.hash);
      if (match) setOpen([match.id]);
    });
    return () => cancelAnimationFrame(frame);
  }, [downloads, rows]);
  function mark(id: string) {
    const updated = known.includes(id) ? known.filter((k) => k !== id) : [...known, id];
    setKnown(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      notify(t("Progres hanya tersimpan sementara.", "Progress is temporary."));
    }
  }
  const visible = rows.filter(
    (r) =>
      (!category || category === r.category) &&
      (!featured || r.isFeatured) &&
      (!level || ("level" in r && r.level === level)) &&
      (!progress || known.includes(r.id) === (progress === "done")) &&
      [
        "title" in r ? r.title : r.question,
        r.category,
        ...("tags" in r ? [...r.tags, r.shortAnswer] : [...r.techStack, ...r.platformTags, r.summary]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  if (!rows.length)
    return (
      <div className="resource-card space-y-4 p-10 text-center" data-testid={prefix + "-empty"}>
        <div className="public-icon-tile">
          <Icon name={downloads ? "download" : "comment"} />
        </div>
        <h2 className="text-xl font-semibold">
          {downloads
            ? t("Karya pertama sedang disiapkan.", "Projects are coming soon.")
            : t("Soal pertama sedang disiapkan.", "Questions are coming soon.")}
        </h2>
        {downloads ? (
          <a {...external} data-testid="unduh-profile-link" className={primary} href="https://github.com/rikofirnando">
            {t("Jelajahi GitHub Riko", "Visit Riko on GitHub")} ↗
          </a>
        ) : (
          <a className={secondary} data-testid="interview-practice-link" href={en ? "/latihan?lang=en" : "/latihan"}>
            {t("Coba lab latihan", "Visit the practice lab")} →
          </a>
        )}
      </div>
    );
  return (
    <>
      {!downloads && (
        <label className="block space-y-2 font-semibold">
          {known.length}
          {t(" dari ", " of ")}
          {rows.length}
          {t(" pertanyaan sudah dipelajari", " questions mastered")}
          <progress
            data-testid="interview-progress-bar"
            className="block h-2 w-full accent-[var(--color-accent)]"
            value={known.length}
            max={rows.length}
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <input
          className={field + " min-w-0 flex-auto"}
          type="search"
          value={q}
          data-testid={prefix + "-search-input"}
          aria-label={t("Pencarian", "Search")}
          placeholder={
            downloads
              ? t("Cari karya atau teknologi…", "Search projects or tools…")
              : t("Cari pertanyaan atau tag…", "Search questions or tags…")
          }
          onChange={(e) => search(e.target.value)}
        />
        {downloads ? (
          <button
            data-testid="unduh-featured-button"
            className={secondary}
            aria-pressed={featured}
            onClick={() => toggle(!featured)}
          >
            ★ {t("Unggulan", "Featured")}
          </button>
        ) : (
          <>
            <SingleSelect
              aria-label="Level"
              className="mt-1 block min-w-0"
              data-testid="interview-level-select"
              value={level}
              onValueChange={nextValue => setLevel(nextValue)}
            >
              <option value="">{t("Semua level", "All levels")}</option>
              <option value="junior">Junior</option>
              <option value="mid">Mid</option>
              <option value="senior">Senior</option>
            </SingleSelect>
            <SingleSelect
              aria-label={t("Progres", "Progress")}
              className="mt-1 block min-w-0"
              data-testid="interview-progress-select"
              value={progress}
              onValueChange={nextValue => setProgress(nextValue)}
            >
              <option value="">{t("Semua", "All")}</option>
              <option value="new">{t("Belum dipelajari", "Not studied")}</option>
              <option value="done">{t("Sudah dikuasai", "Mastered")}</option>
            </SingleSelect>
            <button className={secondary} data-testid="interview-expand-button" onClick={() => setOpen(visible.map((r) => r.id))}>
              {t("Buka semua", "Expand all")}
            </button>
            <button className={secondary} data-testid="interview-collapse-button" onClick={() => setOpen([])}>
              {t("Tutup semua", "Collapse all")}
            </button>
          </>
        )}
        <strong role="status">
          {visible.length} {downloads ? t("karya", "projects") : t("soal", "questions")}
        </strong>
      </div>
      <div className="flex flex-wrap gap-2">
        {["", ...new Set(rows.map((r) => r.category))].map((c, i) => (
          <button
            data-testid={prefix + "-category-" + i}
            key={c}
            className={secondary + " rounded-full"}
            aria-pressed={category === c}
            onClick={() => filter(c)}
          >
            {c || t("Semua", "All")}
          </button>
        ))}
      </div>
      {!visible.length && (
        <p>{t("Tidak ada hasil. Coba kata kunci atau filter lain.", "No matches. Try another search or filter.")}</p>
      )}
      <div className={downloads ? "grid gap-5 sm:grid-cols-2 xl:grid-cols-3" : "space-y-4"}>
        {visible.map((item, index) => {
          if ("title" in item) return <Project key={item.id} item={item} en={en} index={index} />;
          const { id, slug } = item;
          const expanded = open.includes(id);
          const done = known.includes(id);
          return (
            <article className="resource-card" id={slug} key={id}>
              <h2>
                <button
                  className="flex w-full items-center justify-between gap-4 p-5 text-left"
                  aria-expanded={expanded}
                  aria-controls={"answer-" + id}
                  data-testid={"interview-question-" + slug}
                  onClick={() => setOpen(expanded ? open.filter((k) => k !== id) : [...open, id])}
                >
                  <span>
                    <span className="mb-3 flex flex-wrap gap-2">
                      <span className="resource-tag">{item.category}</span>
                      <span className="resource-tag capitalize">{item.level}</span>
                      {done && <span className="resource-tag">✓ {t("Dikuasai", "Mastered")}</span>}
                    </span>
                    <strong className="text-lg">{item.question}</strong>
                  </span>
                  <span className={expanded ? "rotate-180" : ""}>
                    <Icon name="chevron" />
                  </span>
                </button>
              </h2>
              <div className="resource-answer" inert={!expanded} id={"answer-" + id}>
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-5 p-5 pt-0">
                    <aside className="rounded-lg border-l-4 border-accent bg-[var(--color-accent-soft)] p-4">
                      <h3>{t("Inti Jawaban", "Key answer")}</h3>
                      {item.shortAnswer}
                    </aside>
                    <h3>{t("Cara Menjawab Lengkap", "Full answer")}</h3>
                    <div className="resource-prose" dangerouslySetInnerHTML={{ __html: item.html }} />
                    {item.tips && (
                      <div>
                        <h3>{t("Tips & Hindari Ini", "Tips and pitfalls")}</h3>
                        <p className="whitespace-pre-line">{item.tips}</p>
                      </div>
                    )}
                    {item.aiNotes && (
                      <div>
                        <h3 className="resource-tag">{t("Catatan Tambahan / AI", "Additional notes / AI")}</h3>
                        <p className="whitespace-pre-line">{item.aiNotes}</p>
                      </div>
                    )}
                    {!!item.referencesJson.length && (
                      <div>
                        <h3>{t("Referensi & Sumber Bacaan", "Further reading")}</h3>
                        {item.referencesJson.map((ref, i) => (
                          <a
                            {...external}
                            key={i}
                            href={ref.url}
                            className="block text-accent underline"
                            data-testid={"interview-reference-" + slug + "-" + i}
                          >
                            {ref.label} ↗
                          </a>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <button
                        data-testid={"interview-master-" + slug}
                        aria-pressed={done}
                        className={done ? secondary : primary}
                        onClick={() => mark(id)}
                      >
                        {done ? t("Batalkan tanda", "Unmark") : t("Tandai sudah dikuasai ✓", "Mark mastered ✓")}
                      </button>
                      <button
                        data-testid={"interview-copy-" + slug}
                        className={secondary}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(item.question);
                            notify(t("Tersalin ✓", "Copied ✓"));
                          } catch {
                            notify(t("Salin manual.", "Copy manually."));
                          }
                        }}
                      >
                        {t("Salin pertanyaan", "Copy question")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p role="status" className="sticky bottom-4 w-fit rounded-lg bg-card text-accent">
        {message}
      </p>
    </>
  );
}
