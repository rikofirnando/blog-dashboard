"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/dialog";
import { resourceInputs, titleOf, type Kind, type Resource } from "@/lib/resources";
import { field, card, request, ApiError, dateLabel } from "./client";
import { useDashboardEnglish } from "./language";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { StatusBadge } from "./status-badge";
import { CollectionTable } from "./ui/list";
import { LoadState } from "./ui/feedback";

const levels = ["junior", "mid", "senior"];
const statuses = ["draft", "published"];
type Reference = { label: string; url: string };
const keyOf = (value: string) => value.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
const labels: Record<string, string> = {
  title: "Judul|Title",
  summary: "Ringkasan|Summary",
  description: "Catatan rilis (Markdown)|Release notes (Markdown)",
  category: "Kategori|Category",
  version: "Versi|Version",
  platformTags: "Platform",
  techStack: "Teknologi|Tech stack",
  license: "Lisensi|License",
  iconKey: "Ikon|Icon",
  githubUrl: "GitHub URL",
  downloadUrl: "URL unduhan|Download URL",
  demoUrl: "Demo URL",
  docsUrl: "URL panduan|Docs URL",
  coverImageUrl: "URL sampul|Cover URL",
  slug: "Slug",
  status: "Status",
  sortOrder: "Urutan|Order",
  level: "Level",
  tags: "Tag|Tags",
  question: "Pertanyaan|Question",
  shortAnswer: "Inti jawaban|Short answer",
  fullAnswer: "Jawaban lengkap (Markdown)|Full answer (Markdown)",
  tips: "Tips",
  aiNotes: "Catatan AI|AI notes",
};
const options: Record<string, string[]> = {
  status: statuses,
  level: levels,
  iconKey: ["", "download", "grid", "codeBlock", "articles"],
};
const arrays = ["platformTags", "techStack", "tags"];
const required = [
  "title",
  "summary",
  "slug",
  "question",
  "shortAnswer",
  "fullAnswer",
  "category",
  "sortOrder",
  "level",
  "status",
];
const fields = {
  downloads: [
    "title",
    "slug",
    "category",
    "version",
    "summary",
    "description",
    "platformTags",
    "techStack",
    "githubUrl",
    "downloadUrl",
    "demoUrl",
    "docsUrl",
    "coverImageUrl",
    "license",
    "iconKey",
    "status",
    "sortOrder",
  ],
  interviews: [
    "question",
    "slug",
    "category",
    "level",
    "tags",
    "shortAnswer",
    "fullAnswer",
    "tips",
    "aiNotes",
    "status",
    "sortOrder",
  ],
};

export function ResourcePanel({ kind, initial }: { kind: Kind; initial: Resource[] }) {
  const en = useDashboardEnglish();
  const t = (pair: string) => pair.split("|")[Number(en)] ?? pair;
  const downloads = kind === "downloads";
  const base = "/api/admin/" + kind;
  const page = downloads ? "/unduh" : "/interview";
  const [rows, setRows] = useState(initial);
  const [busy, pending] = useState(false);
  const [error, fail] = useState("");
  const [q, search] = useState("");
  const [filters, filter] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<{ id?: string; values: Record<string, string>; featured: boolean; refs: Reference[] }>();
  const [preview, show] = useState<string>();
  const trigger = useRef<HTMLElement | null>(null);
  function start(item?: Resource, duplicate = false) {
    trigger.current = document.activeElement as HTMLElement;
    const values: Record<string, string> = { sortOrder: "0", status: "draft", level: "junior" };
    if (item)
      for (const key of fields[kind]) {
        const v = Reflect.get(item, key);
        values[key] = Array.isArray(v) ? v.join(", ") : String(v ?? "");
      }
    if (duplicate) {
      values.slug += "-copy";
      values.status = "draft";
    }
    show(undefined);
    fail("");
    setEdit({
      id: duplicate ? undefined : item?.id,
      values,
      featured: !duplicate && !!item?.isFeatured,
      refs: item && "referencesJson" in item ? item.referencesJson : [],
    });
  }
  async function save(id?: string, body?: unknown) {
    if (busy) return;
    pending(true);
    fail("");
    try {
      const result = await request<Resource>(base + (id ? "/" + id : ""), !id ? "POST" : body ? "PATCH" : "DELETE", body);
      setRows((previous) => {
        const next = previous.filter((r) => r.id !== id);
        if (result) next.unshift(result);
        return next.sort(
          (a, b) =>
            Number(b.isFeatured) - Number(a.isFeatured) ||
            a.sortOrder - b.sortOrder ||
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      });
      setEdit(undefined);
    } catch (err) {
      fail(
        err instanceof ApiError && err.status === 409
          ? t("Slug sudah digunakan.|Slug already taken.")
          : t(
              "Gagal menyimpan. Periksa isian, URL rilis atau GitHub, dan izin akun.|Save failed. Check fields, release or GitHub URL and permissions.",
            ),
      );
    } finally {
      pending(false);
    }
  }
  function submit() {
    if (!edit) return;
    const body: Record<string, unknown> = { isFeatured: edit.featured };
    for (const key of fields[kind]) {
      const raw = edit.values[key]?.trim() ?? "";
      body[key] = arrays.includes(key)
        ? raw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : key === "sortOrder"
          ? Number(raw)
          : raw || null;
    }
    if (!downloads) body.referencesJson = edit.refs;
    const result = resourceInputs[kind].safeParse(body);
    if (!result.success) {
      const path = result.error.issues[0].path.join(".");
      fail(t("Periksa kolom |Check field ") + path);
      return;
    }
    void save(edit.id, result.data);
  }
  async function togglePreview() {
    if (preview !== undefined) {
      show(undefined);
      return;
    }
    const source = edit?.values[downloads ? "description" : "fullAnswer"] ?? "";
    pending(true);
    fail("");
    try {
      show((await request<{ html: string }>("/api/admin/resource-preview", "POST", { source })).html);
    } catch {
      fail(t("Markdown tidak dapat ditampilkan.|Cannot preview Markdown."));
    } finally {
      pending(false);
    }
  }
  const visible = rows.filter(
    (r) =>
      [titleOf(r), r.slug, r.category].join(" ").toLowerCase().includes(q.toLowerCase()) &&
      Object.entries(filters).every(([key, v]) => !v || Reflect.get(r, key) === v),
  );
  const filtered = Boolean(q.trim() || Object.values(filters).some(Boolean));
  const message = error && (
    <p role="alert" className="text-[var(--color-danger)]">
      {error}
    </p>
  );
  const newLabel = t("Tambah item|Add item");
  const featured = t("Unggulan|Featured");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button data-testid={kind + "-add-button"} disabled={busy} onClick={() => start()}>
          + {newLabel}
        </Button>
        <a
          href={page}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline"
          data-testid={kind + "-public-link"}
        >
          {t("Lihat halaman|View page")} ↗
        </a>
      </div>
      <div className={"grid items-start gap-3 md:grid-cols-2 " + (downloads ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
        <input
          className="ui-field h-10 !py-0 text-sm max-md:h-11"
          type="search"
          data-testid={kind + "-search-input"}
          value={q}
          aria-label={t("Cari|Search")}
          placeholder={t("Cari judul atau slug…|Search title or slug…")}
          onChange={(e) => search(e.target.value)}
        />
        {(downloads ? ["status", "category"] : ["status", "category", "level"]).map((key) => (
          <SingleSelect
            key={key}
            data-testid={kind + "-filter-" + key}
            variant="surface"
            className="grid min-w-0 font-medium"
            triggerClassName="max-md:!h-11"
            aria-label={t(labels[key])}
            value={filters[key] ?? ""}
            onValueChange={nextValue => filter({ ...filters, [key]: nextValue })}
          >
            <option value="">
              {t(labels[key])} · {t("Semua|All")}
            </option>
            {(options[key] ?? [...new Set(rows.map((r) => r.category))]).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </SingleSelect>
        ))}
      </div>
      {!edit && message}
      {busy && !edit && <p role="status" className="text-sm text-muted">{t("Memperbarui daftar…|Updating the list…")}</p>}
      {!visible.length && <Card><LoadState empty={rows.length
        ? t("Tidak ada item yang cocok.|No matching items.")
        : downloads ? t("Tambahkan materi yang bisa diunduh pembaca.|Add material readers can download.")
          : t("Tambahkan pertanyaan dan jawaban interview.|Add an interview question and answer.")}
        action={rows.length ? <Button variant="outline" onClick={() => { search(""); filter({}); }}>{t("Reset filter|Reset filters")}</Button>
          : <Button disabled={busy} onClick={() => start()}>{newLabel}</Button>} /></Card>}
      {filtered && !downloads && <p className="text-sm text-muted">{t("Reset filter untuk mengubah urutan.|Reset filters to change the order.")}</p>}
      {!!visible.length && <CollectionTable label={downloads ? t("Daftar unduhan|Downloads") : t("Daftar interview|Interview questions")}>
        <caption className="sr-only">{downloads ? t("Daftar unduhan|Downloads") : t("Daftar interview|Interview questions")}</caption>
        <thead><tr>
          <th scope="col">{downloads ? t("Judul|Title") : t("Pertanyaan|Question")}</th>
          <th scope="col">{t("Kategori|Category")}</th>
          <th scope="col">Status</th>
          <th scope="col">{t("Diubah|Updated")}</th>
          <th scope="col">{t("Aksi|Actions")}</th>
        </tr></thead>
        <tbody>
      {visible.map((item) => {
        const key = kind + "-" + item.id;
        const published = item.status === "published";
        return (
          <tr key={item.id} className="align-top">
            <td className="md:min-w-44 text-left" data-label={downloads ? t("Judul|Title") : t("Pertanyaan|Question")}>
              {"shortAnswer" in item ? <details>
                <summary className="cursor-pointer text-sm font-semibold [overflow-wrap:anywhere]">{titleOf(item)}</summary>
                <p className="mt-2 whitespace-pre-wrap font-normal [overflow-wrap:anywhere]">{item.shortAnswer}</p>
                <p className="mt-2 whitespace-pre-wrap font-normal [overflow-wrap:anywhere]">{item.fullAnswer}</p>
              </details> : <span className="font-semibold [overflow-wrap:anywhere]">{titleOf(item)}</span>}
              <span className="block font-mono text-xs font-normal text-muted [overflow-wrap:anywhere]">{item.slug}</span>
            </td>
            <td data-label={t("Kategori|Category")} className="md:min-w-24 [overflow-wrap:anywhere]">{item.category}
              {"level" in item && <div className="mt-1"><StatusBadge tone="gray">{item.level}</StatusBadge></div>}
            </td>
            <td data-label="Status"><div className="flex flex-wrap gap-1">
              <StatusBadge tone={published ? "green" : "gray"}>{published ? t("Terbit|Published") : t("Draf|Draft")}</StatusBadge>
              {item.isFeatured && <StatusBadge tone="amber">{featured}</StatusBadge>}
            </div></td>
            <td data-label={t("Diubah|Updated")} className="whitespace-nowrap text-sm text-muted">{dateLabel(new Date(item.updatedAt).toISOString())}</td>
            <td data-label={t("Aksi|Actions")}><div className="flex flex-wrap items-start gap-2">
              <Button data-testid={key + "-edit"} disabled={busy} onClick={() => start(item)}>Edit</Button>
              <details className="min-w-20">
                <summary className="cursor-pointer rounded-control px-2 py-2 text-sm font-semibold focus-visible:outline-focus">
                  {t("Lainnya|More")}
                </summary>
                <div className="flex max-w-60 flex-wrap gap-2 py-2">
              <Button
                data-testid={key + "-publish"}
                disabled={busy}
                variant="outline"
                onClick={() => save(item.id, { status: published ? "draft" : "published" })}
              >
                {published ? t("Jadikan draf|Unpublish") : t("Terbitkan|Publish")}
              </Button>
              <Button
                data-testid={key + "-featured"}
                disabled={busy}
                variant="outline"
                aria-pressed={item.isFeatured}
                onClick={() => save(item.id, { isFeatured: !item.isFeatured })}
              >
                <Icon name="star" /> {featured}
              </Button>
              <form
                className="flex gap-1"
                key={item.sortOrder}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy || (!downloads && filtered)) return;
                  void save(item.id, { sortOrder: Number(new FormData(e.currentTarget).get("order")) });
                }}
              >
                <input
                  type="number"
                  disabled={busy || (!downloads && filtered)}
                  name="order"
                  required
                  className={field + " max-w-24"}
                  defaultValue={item.sortOrder}
                  aria-label={t(labels.sortOrder)}
                  data-testid={key + "-order"}
                />
                <Button type="submit" disabled={busy || (!downloads && filtered)} variant="outline" data-testid={key + "-sort"}>
                  {t("Urutkan|Reorder")}
                </Button>
              </form>
              {!downloads && (
                <Button data-testid={key + "-duplicate"} disabled={busy} variant="outline" onClick={() => start(item, true)}>
                  {t("Duplikat|Duplicate")}
                </Button>
              )}
              {published && (
                <a
                  href={page + "#" + item.slug}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={key + "-view"}
                  className="text-accent underline"
                >
                  {t("Lihat|View")} ↗
                </a>
              )}
              <ConfirmDialog
                testId={key + "-delete"}
                pending={busy}
                title={t("Hapus item?|Delete item?")}
                trigger={t("Hapus|Delete")}
                confirm={t("Hapus|Delete")}
                cancel={t("Batal|Cancel")}
                close={t("Tutup|Close")}
                description={titleOf(item)}
                onConfirm={() => save(item.id)}
              />
                </div>
              </details>
            </div></td>
          </tr>
        );
      })}
        </tbody>
      </CollectionTable>}
      {edit && (
        <Modal
          open
          onOpenChange={(v) => {
            if (!v) {
              fail("");
              setEdit(undefined);
            }
          }}
          title={edit.id ? "Edit" : newLabel}
          returnFocus={() => trigger.current?.focus()}
          closeLabel={t("Tutup|Close")}
          dismissible={!busy}
          testId={kind + "-form-dialog"}
          description={t(
            "Kolom * wajib. Pisahkan tag dengan koma. Gunakan URL HTTP(S).|Required fields use *. Separate tags with commas. Use HTTP(S) URLs.",
          )}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="space-y-4"
          >
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              {fields[kind].map((key) => {
                const long = ["question", "summary", "shortAnswer", "fullAnswer", "tips", "aiNotes", "description"].includes(key);
                const props = {
                  value: edit.values[key] ?? "",
                  className: field,
                  required: required.includes(key),
                  "data-testid": kind + "-" + keyOf(key) + "-input",
                };
                const changeValue = (value: string) => {
                  show(undefined);
                  setEdit({ ...edit, values: { ...edit.values, [key]: value } });
                };
                return (
                  <label key={key} className={long ? "sm:col-span-2" : ""}>
                    {t(labels[key])}
                    {props.required ? " *" : arrays.includes(key) ? " (a, b)" : ""}
                    {options[key] ? (
                      <SingleSelect {...props} className="mt-1 block min-w-0" onValueChange={changeValue}>
                        {options[key].map((v) => (
                          <option key={v} value={v}>
                            {v || "Auto"}
                          </option>
                        ))}
                      </SingleSelect>
                    ) : long ? (
                      <textarea rows={["fullAnswer", "description"].includes(key) ? 9 : 3} {...props} onChange={event => changeValue(event.currentTarget.value)} />
                    ) : (
                      <input type={key.endsWith("Url") ? "url" : key === "sortOrder" ? "number" : "text"} {...props} onChange={event => changeValue(event.currentTarget.value)} />
                    )}
                  </label>
                );
              })}
              <label>
                <input
                  type="checkbox"
                  data-testid={kind + "-featured-checkbox"}
                  checked={edit.featured}
                  onChange={(e) => setEdit({ ...edit, featured: e.target.checked })}
                />{" "}
                {featured}
              </label>
              {downloads ? (
                <p className="sm:col-span-2">
                  {t("Isi GitHub atau URL unduhan untuk terbit.|Publishing requires a GitHub or download URL.")}
                </p>
              ) : (
                <div className="space-y-3 sm:col-span-2">
                  <h3>{t("Referensi|References")}</h3>
                  {edit.refs.map((ref, i) => (
                    <div key={i} className="flex flex-wrap items-end gap-2">
                      {(["label", "url"] as const).map((k) => (
                        <label className="min-w-0 flex-1" key={k}>
                          {k === "url" ? "URL" : "Label"}
                          <input
                            required
                            type={k === "url" ? "url" : "text"}
                            className={field}
                            data-testid={"interviews-reference-" + i + "-" + k}
                            value={ref[k]}
                            onChange={(e) =>
                              setEdit({ ...edit, refs: edit.refs.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)) })
                            }
                          />
                        </label>
                      ))}
                      <Button
                        variant="outline"
                        data-testid={"interviews-reference-remove-" + i}
                        onClick={() => setEdit({ ...edit, refs: edit.refs.filter((_, j) => i !== j) })}
                      >
                        {t("Hapus|Remove")}
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    data-testid="interviews-reference-add"
                    onClick={() => setEdit({ ...edit, refs: [...edit.refs, { label: "", url: "" }] })}
                  >
                    + {t("Referensi|Reference")}
                  </Button>
                </div>
              )}
            </fieldset>
            {preview !== undefined && (
              <article className={card} data-testid={kind + "-preview-card"}>
                <span className="text-sm text-accent">
                  {edit.values.category} {downloads ? edit.values.version : edit.values.level}
                </span>
                <h3 className="text-xl font-bold">{edit.values.title ?? edit.values.question}</h3>
                <p>{edit.values.summary ?? edit.values.shortAnswer}</p>
                <div className="resource-prose" dangerouslySetInnerHTML={{ __html: preview }} />
              </article>
            )}
            {message}
            <div className="flex gap-2">
              <Button variant="outline" disabled={busy} data-testid={kind + "-preview-button"} onClick={togglePreview}>
                {preview === undefined ? t("Pratinjau|Preview") : t("Tutup pratinjau|Close preview")}
              </Button>
              <Button type="submit" disabled={busy} data-testid={kind + "-save-button"}>
                {t("Simpan|Save")}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
