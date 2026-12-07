import { Mark, Node } from "@tiptap/core";

import { parseCommentThread } from "../lib/editor-comments";
export { annotationLimit } from "../lib/editor-comments";

function annotation(name: string, attribute: string, tag: string) {
  return Node.create({
    name, group: "inline", inline: true, atom: true,
    addAttributes: () => ({ text: { default: "", rendered: false } }),
    parseHTML: () => [{ tag: `${tag}[${attribute}]`, priority: 60, getAttrs: (element) => ({ text: element.textContent }) }],
    renderHTML: ({ node }) => [tag, { [attribute]: "" }, typeof node.attrs.text === "string" ? node.attrs.text : ""],
  });
}

export const Footnote = annotation("footnote", "data-footnote", "sup");
const threadAttribute = {
  default: null,
  rendered: false,
  parseHTML: (element: HTMLElement) => parseCommentThread(element.getAttribute("data-comment-thread")),
};

export const EditorComment = annotation("editorComment", "data-editor-comment", "mark").extend({
  addAttributes() { return { ...this.parent?.(), thread: threadAttribute }; },
  renderHTML: ({ node }) => ["mark", {
    "data-editor-comment": "", tabindex: "0",
    "data-comment-id": node.attrs.thread?.id,
    ...(node.attrs.thread && { "data-comment-thread": JSON.stringify(node.attrs.thread) }),
    "data-resolved": node.attrs.thread?.resolved ? "true" : null,
  }, typeof node.attrs.text === "string" ? node.attrs.text : ""],
});

export const EditorCommentAnchor = Mark.create({
  name: "editorCommentAnchor",
  inclusive: false,
  excludes: "",
  addAttributes: () => ({ thread: threadAttribute }),
  parseHTML: () => [{ tag: "span[data-comment-thread]", priority: 60,
    getAttrs: (element) => parseCommentThread(element.getAttribute("data-comment-thread")) ? null : false }],
  renderHTML: ({ mark }) => ["span", {
    "data-comment-thread": JSON.stringify(mark.attrs.thread),
    "data-comment-id": mark.attrs.thread?.id, tabindex: "0",
    "data-resolved": mark.attrs.thread?.resolved ? "true" : null,
  }, 0],
});

export const InlineMath = Mark.create({
  name: "inlineMath",
  inclusive: false,
  parseHTML: () => [{ tag: 'code[data-math="inline"]', priority: 60 }],
  renderHTML: () => ["code", { "data-math": "inline" }, 0],
});

export const MathBlock = Node.create({
  name: "mathBlock", group: "block", content: "text*", marks: "", code: true, defining: true,
  parseHTML: () => [{ tag: 'pre[data-math="block"]', preserveWhitespace: "full", priority: 60 }],
  renderHTML: () => ["pre", { "data-math": "block" }, ["code", 0]],
});
