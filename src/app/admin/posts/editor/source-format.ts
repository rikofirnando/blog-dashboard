import type { Editor } from "@tiptap/core";
import { DOMParser, DOMSerializer, type Node as ProseNode } from "@tiptap/pm/model";
import { toMarkdown } from "mdast-util-to-markdown";
import { gfmToMarkdown } from "mdast-util-gfm";
import type { ListItem, PhrasingContent, RootContent } from "mdast";
import type { Element, Root } from "hast";
import { toHtml } from "hast-util-to-html";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import { articleDocument } from "@/lib/article-input";
import { normalizeArticle } from "@/server/render/normalize";

export type SourceMode = "markdown" | "html";
const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkRehype, { allowDangerousHtml: true });
const standardMarks = new Set(["bold", "italic", "strike", "code", "link"]);
const inlineTypes = new Set(["text", "hardBreak"]);

function standardInline(node: ProseNode) {
  return node.content.content.every((child) => inlineTypes.has(child.type.name) && child.marks.every((mark) =>
    standardMarks.has(mark.type.name) && (mark.type.name !== "link" || (!mark.attrs.target && !/nofollow|sponsored/.test(mark.attrs.rel ?? "")))));
}

function inline(node: ProseNode): PhrasingContent[] {
  return node.content.content.map((child) => {
    if (child.type.name === "hardBreak") return { type: "break" };
    if (child.marks.some((mark) => mark.type.name === "code")) return { type: "inlineCode", value: child.text ?? "" };
    let entry: PhrasingContent = { type: "text", value: child.text ?? "" };
    for (const mark of child.marks) {
      if (mark.type.name === "link") entry = { type: "link", url: mark.attrs.href, children: [entry] };
      if (mark.type.name === "bold") entry = { type: "strong", children: [entry] };
      if (mark.type.name === "italic") entry = { type: "emphasis", children: [entry] };
      if (mark.type.name === "strike") entry = { type: "delete", children: [entry] };
    }
    return entry;
  });
}

export function exportSource(editor: Editor, mode: SourceMode) {
  const serializer = DOMSerializer.fromSchema(editor.schema);
  const inert = document.implementation.createHTMLDocument("");
  const html = (node: ProseNode) => (serializer.serializeNode(node, { document: inert }) as HTMLElement).outerHTML;
  const nodes = editor.state.doc.content.content;
  if (mode === "html") return nodes.map(html).join("\n");

  function block(node: ProseNode): RootContent {
    const type = node.type.name;
    const { indent, direction, lineSpacing, textAlign, documentStyle, spaceBefore, spaceAfter } = node.attrs;
    const standard = !indent && !direction && !lineSpacing && !textAlign && !documentStyle && spaceBefore == null && spaceAfter == null;
    const children = () => node.content.content.map(block) as ListItem["children"];
    if (type === "paragraph" && standard && standardInline(node) && node.childCount) return { type: "paragraph", children: inline(node) };
    if (type === "heading" && standard && standardInline(node) && node.attrs.level <= 7) {
      return { type: "heading", depth: (node.attrs.level - 1) as 1 | 2 | 3 | 4 | 5 | 6, children: inline(node) };
    }
    if (type === "blockquote" && standard) return { type: "blockquote", children: children() };
    if (type === "codeBlock" && !node.attrs.filename && !node.attrs.lineNumbers && !node.attrs.highlightLines && !node.attrs.wrapCode && !/\s/.test(node.attrs.language ?? "")) {
      return { type: "code", lang: node.attrs.language, value: node.textContent };
    }
    if (type === "horizontalRule") return { type: "thematicBreak" };
    if (type === "jumpBreak") return { type: "html", value: "<!-- more -->" };
    if (["bulletList", "orderedList", "taskList"].includes(type) && !node.attrs.bullet && !node.attrs.listPreset && node.attrs.strikeChecked == null &&
      node.content.content.every((item) => item.attrs.spaceBefore == null && item.attrs.spaceAfter == null)) {
      return {
        type: "list", ordered: type === "orderedList", start: node.attrs.start,
        children: node.content.content.map((item) => ({
          type: "listItem", checked: type === "taskList" ? item.attrs.checked === true : undefined,
          children: item.content.content.map(block) as ListItem["children"],
        })),
      };
    }
    return { type: "html", value: html(node) };
  }
  if (nodes.length === 1 && nodes[0].type.name === "paragraph" && !nodes[0].childCount && !Object.values(nodes[0].attrs).some(Boolean)) return "";
  return toMarkdown({ type: "root", children: nodes.map(block) }, { extensions: [gfmToMarkdown()], bullet: "-" });
}

function prepareMarkdown(root: Root) {
  function visit(element: Element) {
    if (/^h[1-6]$/.test(element.tagName)) {
      const level = Number(element.tagName.slice(1));
      element.tagName = "h" + Math.min(6, level + 1);
      if (level === 6) element.properties.dataHeadingLevel = "6";
    }
    if (element.tagName === "ul" && Array.isArray(element.properties.className) && element.properties.className.includes("contains-task-list")) {
      // A task list in TipTap can contain only task items. Mixed Markdown siblings get an unchecked item.
      element.properties.dataType = "taskList";
      for (const item of element.children) {
        if (item.type !== "element" || item.tagName !== "li") continue;
        const paragraph = item.children.find((child): child is Element => child.type === "element" && child.tagName === "p");
        const list = paragraph?.children ?? item.children;
        const checkbox = list.findIndex((child) => child.type === "element" && child.tagName === "input" && child.properties.type === "checkbox");
        const checked = list[checkbox];
        item.properties.dataType = "taskItem";
        item.properties.dataChecked = checked?.type === "element" && checked.properties.checked === true ? "true" : "false";
        if (checkbox >= 0) list.splice(checkbox, 1);
      }
    }
    for (const child of element.children) if (child.type === "element") visit(child);
  }
  for (const node of root.children) if (node.type === "element") visit(node);
}

export function importSource(editor: Editor, mode: SourceMode, value: string) {
  if (value.length > 1_500_000) throw new Error("Sumber artikel melampaui batas 1,5 juta karakter.");
  const fragment = document.createElement("template");
  if (mode === "markdown") {
    const tree = markdown.runSync(markdown.parse(value)) as Root;
    prepareMarkdown(tree);
    fragment.innerHTML = toHtml(tree, { allowDangerousHtml: true });
  } else fragment.innerHTML = value;

  for (const node of fragment.content.querySelectorAll("script,style,template,noscript,object,svg")) node.remove();
  const walker = document.createTreeWalker(fragment.content, NodeFilter.SHOW_COMMENT);
  const breaks: Comment[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeValue?.trim() === "more") breaks.push(node as Comment);
  }
  for (const comment of breaks) {
    const divider = document.createElement("div");
    divider.setAttribute("data-jump-break", "");
    comment.replaceWith(divider);
  }

  const parsed = DOMParser.fromSchema(editor.schema).parse(fragment.content);
  const validated = articleDocument.safeParse(parsed.toJSON());
  if (!validated.success) throw new Error("Struktur atau ukuran sumber melampaui batas dokumen.");
  const result = normalizeArticle(validated.data);
  if (result.missingMedia) throw new Error("Media dalam sumber harus merujuk ke aset artikel yang valid.");
  const documentNode = editor.schema.nodeFromJSON(result.content);
  if (!documentNode.eq(editor.state.doc)) editor.commands.setContent(documentNode, { emitUpdate: true, errorOnInvalidContent: true });
}
