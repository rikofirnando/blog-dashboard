import type { JSONContent } from "@tiptap/core";

export type Tag = { id?: string; name: string; slug?: string };
export type Draft = {
  title: string; permalink: string; permalinkMode: "automatic" | "custom"; contentJson: JSONContent; categoryId: string | null;
  tags: Tag[]; seriesId: string | null; seriesOrder: number | null;
  language: "id" | "en"; coverMediaId: string | null; coverAlt: string | null;
  seoTitle: string | null; metaDescription: string | null; canonicalUrl: string | null;
  noindex: boolean; isFeatured: boolean; commentMode: "allow" | "disallow_show" | "disallow_hide";
  authorId?: string;
};
export type Saved = Omit<Draft, "authorId"> & {
  id: string; version: number; status: string; updatedAt: string; publishedAt: string | null; deletedAt: string | null;
  contentHtml: string; translationGroupId: string | null; authorId: string | null;
};
export const emptyArticle: Draft = {
  title: "", permalink: "", permalinkMode: "automatic", contentJson: { type: "doc", content: [{ type: "paragraph" }] },
  categoryId: null, tags: [], seriesId: null, seriesOrder: null, language: "id",
  coverMediaId: null, coverAlt: null, seoTitle: null, metaDescription: null,
  canonicalUrl: null, noindex: false, isFeatured: false, commentMode: "allow",
};

export function articleDraft(saved?: Saved, any = false): Draft {
  if (!saved) return emptyArticle;
  return {
    title: saved.title, permalink: saved.permalink, permalinkMode: saved.permalinkMode, contentJson: saved.contentJson,
    categoryId: saved.categoryId, tags: saved.tags ?? [], seriesId: saved.seriesId, seriesOrder: saved.seriesOrder,
    language: saved.language, coverMediaId: saved.coverMediaId, coverAlt: saved.coverAlt,
    seoTitle: saved.seoTitle, metaDescription: saved.metaDescription, canonicalUrl: saved.canonicalUrl,
    noindex: saved.noindex, isFeatured: saved.isFeatured, commentMode: saved.commentMode,
    ...(any && saved.authorId ? { authorId: saved.authorId } : {}),
  };
}

export const autosaveDelay = 3000;
export const autosaveDeadline = 30_000;

export function nextSaveDelay(first: number, last: number, now: number) {
  return Math.max(0, Math.min(last + autosaveDelay, first + autosaveDeadline) - now);
}

export function publicationDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return;
  const date = new Date(value + ":00+07:00");
  return !Number.isNaN(+date) && localDate(date.toISOString()) === value ? date : undefined;
}

export function manualPublicationDate(input: string) {
  const value = input.trim();
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2})$/.exec(value);
  const date = dmy ? dmy[3] + "-" + dmy[2] + "-" + dmy[1] + "T" + dmy[4] : value.replace(" ", "T");
  return Number(date.slice(0, 4)) >= 100 && publicationDate(date) ? date : undefined;
}

export function localDate(value?: string | null) {
  return value ? new Date(+new Date(value) + 7 * 3600_000).toISOString().slice(0, 16) : "";
}

export function documentStats(document: JSONContent) {
  const text: string[] = [];
  let images = 0;
  let jumpBreaks = 0;
  let missingAlt = false;
  function visit(node: JSONContent) {
    if (node.type === "text" && node.text) text.push(node.text);
    const block = ["heading", "paragraph", "codeBlock", "mathBlock", "detailsSummary", "hardBreak"].includes(node.type ?? "");
    if (node.type === "jumpBreak") jumpBreaks++;
    if (node.type === "resizableImage") {
      images++;
      if (!node.attrs?.decorative && !String(node.attrs?.alt ?? "").trim()) missingAlt = true;
    }
    node.content?.forEach(visit);
    if (block) text.push("\n");
  }
  visit(document);
  const lined = text.join("").replace(/\n$/, "");
  const plain = lined.trim();
  const words = plain ? plain.split(/\s+/).length : 0;
  return { plain, lined, lines: lined.split("\n").length, words, characters: Array.from(plain).length,
    minutes: Math.max(1, Math.ceil(words / 200 + images / 6)), jumpBreaks, missingAlt };
}

export function publishIssue(draft: Draft) {
  const stats = documentStats(draft.contentJson);
  if (stats.jumpBreaks > 1) return "Gunakan maksimal satu jump break.";
  if (stats.missingAlt || (draft.coverMediaId && !draft.coverAlt?.trim())) return "Isi alt text gambar dan sampul, atau tandai gambar sebagai dekoratif.";
}
