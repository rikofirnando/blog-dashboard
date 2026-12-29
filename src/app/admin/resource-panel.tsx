"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, Copy, Ellipsis, Eye, EyeOff, LoaderCircle, Pencil, Save, Send, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/dialog";
import { resourceInputs, titleOf, type Kind, type Resource } from "@/lib/resources";
import { field, selectAlignedField, card, request, ApiError, dateLabel } from "./client";
import { useDashboardEnglish } from "./language";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { StatusBadge } from "./status-badge";
import { CollectionTable } from "./ui/list";
import { LoadState, Tooltip } from "./ui/feedback";
import { DataPopup } from "./data-controls";
import { useConfirmDelete } from "./confirm-delete";

const interviewAction = "h-8 min-h-8 w-8 rounded-lg p-0 text-slate-600 hover:bg-slate-100 hover:text-slate-900 [[data-theme=dark]_&]:text-slate-400 [[data-theme=dark]_&]:hover:bg-slate-800 [[data-theme=dark]_&]:hover:text-slate-100 focus-visible:outline-offset-2 disabled:pointer-events-auto disabled:cursor-not-allowed";

const downloadFieldLabel = "mb-1.5 block text-xs font-medium text-slate-700 [[data-theme=dark]_&]:text-slate-300";
const downloadFormAction = "h-10 gap-1.5 rounded-lg px-4 py-0";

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
  const [pendingAction, setPendingAction] = useState<"save" | "preview">();
  const busy = pendingAction !== undefined;
  const isSaving = pendingAction === "save";
  const [error, fail] = useState("");
  const [q, search] = useState("");
  const [filters, filter] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<{ id?: string; values: Record<string, string>; featured: boolean; refs: Reference[] }>();
  const [preview, show] = useState<string>();
  const formFeedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (downloads && (preview !== undefined || error)) {
      formFeedback.current?.scrollIntoView({ block: "nearest" });
    }
  }, [downloads, error, preview]);
  const trigger = useRef<HTMLElement | null>(null);
  const saving = useRef(false);
  const [ordering, setOrdering] = useState<Resource>();
  const orderInput = useRef<HTMLInputElement>(null);
  const { confirmDelete, confirmation } = useConfirmDelete();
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
    if (saving.current || busy) return false;
    saving.current = true;
    setPendingAction("save");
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
      return true;
    } catch (err) {
      fail(
        err instanceof ApiError && err.status === 409
          ? t("Slug sudah digunakan.|Slug already taken.")
          : t(
              "Gagal menyimpan. Periksa isian, URL rilis atau GitHub, dan izin akun.|Save failed. Check fields, release or GitHub URL and permissions.",
            ),
      );
      return false;
    } finally {
      saving.current = false;
      setPendingAction(undefined);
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
    setPendingAction("preview");
    fail("");
    try {
      show((await request<{ html: string }>("/api/admin/resource-preview", "POST", { source })).html);
    } catch {
      fail(t("Markdown tidak dapat ditampilkan.|Cannot preview Markdown."));
    } finally {
      setPendingAction(undefined);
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
      <div data-tour={kind + "-actions"} className="flex flex-wrap items-center gap-2">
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
      <div data-tour={kind + "-filters"} className={"grid items-start gap-3 md:grid-cols-2 " + (downloads ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
        <input
          className="ui-field h-10 !py-0 text-sm leading-normal max-md:h-11"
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
      {!edit && !ordering && message}
      {busy && !edit && !ordering && <p role="status" className="text-sm text-muted">{t("Memperbarui daftar…|Updating the list…")}</p>}
      {!visible.length && <Card><LoadState empty={rows.length
        ? t("Tidak ada item yang cocok.|No matching items.")
        : downloads ? t("Tambahkan materi yang bisa diunduh pembaca.|Add material readers can download.")
          : t("Tambahkan pertanyaan dan jawaban interview.|Add an interview question and answer.")}
        action={rows.length ? <Button variant="outline" onClick={() => { search(""); filter({}); }}>{t("Reset filter|Reset filters")}</Button>
          : <Button disabled={busy} onClick={() => start()}>{newLabel}</Button>} /></Card>}
      {filtered && !downloads && <p className="text-sm text-muted">{t("Reset filter untuk mengubah urutan.|Reset filters to change the order.")}</p>}
      {!!visible.length && <CollectionTable data-tour={kind + "-table"} label={downloads ? t("Daftar unduhan|Downloads") : t("Daftar interview|Interview questions")}>
        <caption className="sr-only">{downloads ? t("Daftar unduhan|Downloads") : t("Daftar interview|Interview questions")}</caption>
        <thead><tr>
          <th scope="col">{downloads ? t("Judul|Title") : t("Pertanyaan|Question")}</th>
          <th scope="col">{t("Kategori|Category")}</th>
          <th scope="col">Status</th>
          <th scope="col">{t("Diubah|Updated")}</th>
          <th scope="col" className={downloads ? undefined : "w-[156px] min-w-[156px] text-right"}>{t("Aksi|Actions")}</th>
        </tr></thead>
        <tbody>
      {visible.map((item) => {
        const key = kind + "-" + item.id;
        const published = item.status === "published";
        const publishLabel = published ? t("Tarik ke draf|Unpublish") : t("Terbitkan|Publish");
        const featuredLabel = item.isFeatured ? t("Hapus dari unggulan|Remove from featured") : t("Jadikan unggulan|Make featured");
        const menuLabel = t("Aksi lainnya|More actions");
        return (
          <tr key={item.id} className={downloads ? "align-top" : "align-middle"}>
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
            <td data-label={t("Aksi|Actions")} className={downloads ? undefined : "text-right align-middle md:!h-14"}>
            {!downloads ? <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
              <Tooltip label="Edit">
                <Button variant="ghost" className={interviewAction} aria-label="Edit" data-testid={key + "-edit"}
                  disabled={busy} onClick={() => start(item)}>
                  <Pencil size={16} aria-hidden />
                </Button>
              </Tooltip>
              <Tooltip label={publishLabel}>
                <Button variant="ghost" className={interviewAction} aria-label={publishLabel} data-testid={key + "-publish"}
                  disabled={busy} onClick={() => void save(item.id, { status: published ? "draft" : "published" })}>
                  {published ? <EyeOff size={16} aria-hidden /> : <Send size={16} aria-hidden />}
                </Button>
              </Tooltip>
              <Tooltip label={featuredLabel}>
                <Button variant="ghost" className={interviewAction} aria-label={featuredLabel} aria-pressed={item.isFeatured}
                  data-testid={key + "-featured"} disabled={busy} onClick={() => void save(item.id, { isFeatured: !item.isFeatured })}>
                  <Star size={16} aria-hidden className={item.isFeatured ? "fill-current text-amber-500 [[data-theme=dark]_&]:text-amber-400" : undefined} />
                </Button>
              </Tooltip>
              <DataPopup portal label={menuLabel} testId={key + "-more-button"} triggerClass={interviewAction}
                disabled={busy} triggerContent={<Ellipsis size={16} aria-hidden />}>
                {close => <div className="grid gap-0.5">
                  <Button variant="ghost" className="min-h-9 justify-start" data-testid={key + "-duplicate"} disabled={busy}
                    onClick={() => { close(); start(item, true); }}>
                    <Copy size={15} aria-hidden />{t("Duplikat|Duplicate")}
                  </Button>
                  <Button variant="ghost" className="min-h-9 justify-start" data-testid={key + "-order-button"}
                    aria-label={t("Atur urutan|Set order")} aria-describedby={key + "-order-value"}
                    disabled={busy || filtered} onClick={() => {
                      close();
                      trigger.current = document.activeElement as HTMLElement;
                      fail("");
                      setOrdering(item);
                    }}>
                    <ArrowUpDown size={15} aria-hidden />{t("Atur urutan|Set order")}
                    <span id={key + "-order-value"} className="ml-auto tabular-nums text-muted">{item.sortOrder}</span>
                  </Button>
                  {published && <Button asChild variant="ghost" className="min-h-9 justify-start">
                    <a href={page + "#" + item.slug} target="_blank" rel="noopener noreferrer" data-testid={key + "-view"} onClick={close}>
                      <Eye size={15} aria-hidden />{t("Lihat|View")}
                    </a>
                  </Button>}
                  <hr className="my-1 border-t border-rule" />
                  <Button variant="ghost" className="min-h-9 justify-start text-ui-danger hover:bg-ui-danger-bg hover:text-ui-danger"
                    data-testid={key + "-delete-button"} disabled={busy} onClick={() => {
                      close();
                      confirmDelete({ title: t("Hapus item?|Delete item?"), description: titleOf(item), onConfirm: () => { void save(item.id); } });
                    }}>
                    <Trash2 size={15} aria-hidden />{t("Hapus|Delete")}
                  </Button>
                </div>}
              </DataPopup>
            </div> : <div className="flex flex-wrap items-start gap-2">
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
                  if (busy) return;
                  void save(item.id, { sortOrder: Number(new FormData(e.currentTarget).get("order")) });
                }}
              >
                <input
                  type="number"
                  disabled={busy}
                  name="order"
                  required
                  className={field + " max-w-24"}
                  defaultValue={item.sortOrder}
                  aria-label={t(labels.sortOrder)}
                  data-testid={key + "-order"}
                />
                <Button type="submit" disabled={busy} variant="outline" data-testid={key + "-sort"}>
                  {t("Urutkan|Reorder")}
                </Button>
              </form>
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
                onConfirm={async () => { await save(item.id); }}
              />
                </div>
              </details>
            </div>}</td>
          </tr>
        );
      })}
        </tbody>
      </CollectionTable>}
      {!downloads && confirmation}
      {ordering && (
        <Modal open compact title={t("Atur urutan|Set order")} description={titleOf(ordering)}
          closeLabel={t("Tutup|Close")} dismissible={!busy} testId="interviews-order-dialog"
          onOpenChange={open => { if (!open) { fail(""); setOrdering(undefined); } }}
          returnFocus={() => trigger.current?.focus()}
          onOpenAutoFocus={event => {
            event.preventDefault();
            orderInput.current?.focus();
            orderInput.current?.select();
          }}>
          <form className="space-y-4" onSubmit={async event => {
            event.preventDefault();
            if (busy || filtered) return;
            const value = orderInput.current?.valueAsNumber;
            const result = resourceInputs.interviews.shape.sortOrder.safeParse(value);
            if (!result.success || result.data === undefined) {
              fail(t("Masukkan urutan antara -1.000.000 dan 1.000.000.|Enter an order between -1,000,000 and 1,000,000."));
              orderInput.current?.focus();
              return;
            }
            if (await save(ordering.id, { sortOrder: result.data })) setOrdering(undefined);
          }}>
            <label className="block text-sm font-medium">
              {t(labels.sortOrder)}
              <input ref={orderInput} type="number" name="order" required disabled={busy}
                className={field + " mt-1 h-10"} defaultValue={ordering.sortOrder}
                data-testid="interviews-order-input" />
            </label>
            {message}
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => { fail(""); setOrdering(undefined); }}>
                {t("Batal|Cancel")}
              </Button>
              <Button type="submit" disabled={busy} data-testid="interviews-order-save-button">
                {busy ? t("Menyimpan…|Saving…") : t("Simpan urutan|Save order")}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal
          open
          onOpenChange={(v) => {
            if (!v) {
              fail("");
              setEdit(undefined);
            }
          }}
          framed={downloads}
          title={edit.id ? downloads ? t("Edit item|Edit item") : "Edit" : newLabel}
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
            className={downloads ? "flex min-h-0 flex-1 flex-col" : "space-y-4"}
            aria-busy={busy}
          >
            <div className={downloads ? "min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6" : "space-y-4"}>
              <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                {fields[kind].map((key) => {
                  const long = ["question", "summary", "shortAnswer", "fullAnswer", "tips", "aiNotes", "description"].includes(key);
                  const props = {
                    value: edit.values[key] ?? "",
                    required: required.includes(key),
                    "data-testid": kind + "-" + keyOf(key) + "-input",
                  };
                  const changeValue = (value: string) => {
                    show(undefined);
                    setEdit({ ...edit, values: { ...edit.values, [key]: value } });
                  };
                  return (
                    <label key={key} className={long ? "min-w-0 sm:col-span-2" : "min-w-0"}>
                      <span className={downloads ? downloadFieldLabel : undefined}>
                        {t(labels[key])}
                        {props.required ? " *" : arrays.includes(key) ? " (a, b)" : ""}
                      </span>
                      {options[key] ? (
                        <SingleSelect {...props} variant={downloads ? "surface" : "solid"}
                          className={downloads ? "block min-w-0 font-normal" : "mt-1 block min-w-0"}
                          onValueChange={changeValue}>
                          {options[key].map((v) => (
                            <option key={v} value={v}>
                              {v || "Auto"}
                            </option>
                          ))}
                        </SingleSelect>
                      ) : long ? (
                        <textarea {...props} rows={downloads ? key === "description" ? 5 : 3 : key === "fullAnswer" ? 9 : 3}
                          className={downloads ? `ui-field block resize-y text-sm leading-normal ${key === "description" ? "!min-h-[128px]" : "!min-h-[76px]"}` : field}
                          onChange={event => changeValue(event.currentTarget.value)} />
                      ) : (
                        <input {...props} type={key.endsWith("Url") ? "url" : key === "sortOrder" ? "number" : "text"}
                          className={downloads ? selectAlignedField : field} onChange={event => changeValue(event.currentTarget.value)} />
                      )}
                    </label>
                  );
                })}
                <div className={downloads ? "flex h-10 items-center sm:self-end" : undefined}>
                  <label className={downloads ? "inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium" : undefined}>
                    <input
                      type="checkbox"
                      className={downloads ? "size-4 accent-accent focus-visible:outline-focus" : undefined}
                      data-testid={kind + "-featured-checkbox"}
                      checked={edit.featured}
                      onChange={(e) => setEdit({ ...edit, featured: e.target.checked })}
                    />{downloads ? null : " "}
                    {featured}
                  </label>
                </div>
                {!downloads && (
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
              {(preview !== undefined || error) && (
                <div ref={formFeedback} className="space-y-4">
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
                </div>
              )}
            </div>
            <div className={downloads ? "flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-rule bg-card px-4 py-3.5 sm:px-6" : undefined}>
              {downloads && (
                <p className="text-xs text-muted">
                  {t("Isi GitHub atau URL unduhan untuk terbit.|Publishing requires a GitHub or download URL.")}
                </p>
              )}
              <div className={downloads ? "ml-auto flex items-center gap-2.5" : "flex gap-2"}>
                <Button variant="outline" className={downloads ? downloadFormAction : undefined}
                  disabled={busy} data-testid={kind + "-preview-button"} onClick={togglePreview}>
                  {downloads && <Eye size={16} aria-hidden />}
                  {preview === undefined ? t("Pratinjau|Preview") : t("Tutup pratinjau|Close preview")}
                </Button>
                <Button type="submit" className={downloads ? downloadFormAction : undefined}
                  disabled={busy} aria-busy={downloads && isSaving ? true : undefined} data-testid={kind + "-save-button"}>
                  {downloads && (isSaving ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> : <Save size={16} aria-hidden />)}
                  {t("Simpan|Save")}
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
