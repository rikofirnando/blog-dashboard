import type { NodeViewRendererProps } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, Selection } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type NodeView } from "@tiptap/pm/view";
import type { CodeToolChange } from "@/lib/code-language";

export function codeBlockView({ node, editor, getPos }: NodeViewRendererProps): NodeView {
  const dom = document.createElement("div");
  dom.className = "article-code-block";
  const toolbar = document.createElement("article-code-toolbar");
  toolbar.setAttribute("data-code-editor", "");
  toolbar.contentEditable = "false";
  const frame = document.createElement("div");
  frame.className = "compose-code-frame";
  const pre = document.createElement("pre");
  const caption = document.createElement("div");
  caption.className = "article-code-caption";
  caption.contentEditable = "false";
  const contentDOM = document.createElement("code");
  pre.append(contentDOM);
  frame.append(pre, toolbar);
  dom.append(caption, frame);

  function sync(current: ProseNode) {
    const { language, wrapCode, filename } = current.attrs;
    toolbar.dataset.language = language || "text";
    toolbar.dataset.wrapCode = pre.dataset.wrapCode = String(wrapCode === true);
    pre.dataset.filename = filename || "";
    caption.textContent = filename || "";
    caption.hidden = !filename;
  }

  toolbar.addEventListener("article-code-change", (event) => {
    const pos = getPos();
    if (pos === undefined) return;
    const { detail } = event as CustomEvent<CodeToolChange>;
    if (!editor.isEditable) {
      if ("wrapCode" in detail) toolbar.dataset.wrapCode = pre.dataset.wrapCode = String(detail.wrapCode);
      return;
    }
    const { state, view } = editor;
    const current = state.doc.nodeAt(pos);
    if (!current || current.type !== node.type) return;
    const tr = state.tr;
    if ("remove" in detail) {
      tr.delete(pos, pos + current.nodeSize);
      if (!tr.doc.childCount) tr.insert(0, state.schema.nodes.paragraph.create());
      tr.setSelection(Selection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))));
    } else {
      tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...detail });
    }
    view.dispatch(tr);
    if ("remove" in detail) view.focus();
  });

  sync(node);
  return {
    dom, contentDOM,
    update(current: ProseNode) {
      if (current.type !== node.type) return false;
      sync(current);
      return true;
    },
    stopEvent: (event: Event) => event.target instanceof Node && toolbar.contains(event.target),
    ignoreMutation: (mutation) => mutation.type !== "selection" && !contentDOM.contains(mutation.target),
  };
}

const syntaxKey = new PluginKey<DecorationSet>("articleCodeSyntax");

export function codeSyntaxPlugin() {
  const cached = new WeakMap<ProseNode, { from: number; to: number; style: string }[]>();

  return new Plugin<DecorationSet>({
    key: syntaxKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, decorations) {
        return tr.getMeta(syntaxKey) ?? decorations.map(tr.mapping, tr.doc);
      },
    },
    props: { decorations: (state) => syntaxKey.getState(state) },
    view(view) {
      let timer: ReturnType<typeof setTimeout>;
      let stopped = false;

      async function update(doc: ProseNode) {
        const blocks: { node: ProseNode; pos: number }[] = [];
        doc.descendants((node, pos) => {
          if (node.type.name === "codeBlock" && node.attrs.language &&
            node.attrs.language !== "text" && node.textContent.length <= 100_000) {
            blocks.push({ node, pos });
          }
        });
        if (!blocks.length) {
          if (syntaxKey.getState(view.state)?.find().length) view.dispatch(view.state.tr.setMeta(syntaxKey, DecorationSet.empty));
          return;
        }

        try {
          const { codeTokens } = await import("@/lib/code-highlight");
          const results = await Promise.all(blocks.map(async ({ node, pos }) => {
            let tokens = cached.get(node);
            if (!tokens) {
              const code = node.textContent;
              const lines = await codeTokens(code, node.attrs.language);
              tokens = lines.flatMap((line) => line.flatMap((token) => {
                const style = token.htmlStyle;
                const light = typeof style === "object" ? style.color : token.color;
                const dark = typeof style === "object" ? style["--shiki-dark"] : undefined;
                if (!light || !token.content.trim() || !/^#[\da-f]{3,8}$/i.test(light)) return [];
                const from = token.offset;
                const to = from + token.content.length;
                return [{ from, to, style: "color:" + light + (typeof dark === "string" && /^#[\da-f]{3,8}$/i.test(dark) ? ";--shiki-dark:" + dark : "") }];
              }));
              cached.set(node, tokens);
            }
            return tokens.map(({ from, to, style }) => Decoration.inline(pos + 1 + from, pos + 1 + to, { class: "code-syntax-token", style }));
          }));
          if (stopped || doc !== view.state.doc) return;
          view.dispatch(view.state.tr.setMeta(syntaxKey, DecorationSet.create(doc, results.flat())));
        } catch {
          if (!stopped && doc === view.state.doc) view.dispatch(view.state.tr.setMeta(syntaxKey, DecorationSet.empty));
        }
      }

      function schedule() {
        clearTimeout(timer);
        const doc = view.state.doc;
        timer = setTimeout(() => void update(doc), 100);
      }
      schedule();
      return {
        update(_view, previous) { if (view.state.doc !== previous.doc) schedule(); },
        destroy() { stopped = true; clearTimeout(timer); },
      };
    },
  });
}
