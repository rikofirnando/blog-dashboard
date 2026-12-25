import { history, undo } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { findMatches, replaceRichMatches, replaceSourceMatches } from "./find-replace";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", toDOM: () => ["p", 0] },
    text: { group: "inline" },
    image: { inline: true, group: "inline", attrs: { src: {} }, toDOM: (node) => ["img", node.attrs] },
  },
  marks: {
    link: { attrs: { href: {} }, toDOM: (mark) => ["a", mark.attrs, 0] },
    strong: { toDOM: () => ["strong", 0] },
  },
});

describe("find & replace", () => {
  it("matches literal text with optional case sensitivity and correct Unicode offsets", () => {
    expect(findMatches("İ A. a. Ax", "a.", false)).toEqual([{ from: 2, to: 4 }, { from: 5, to: 7 }]);
    expect(findMatches("İ A. a. Ax", "a.", true)).toEqual([{ from: 5, to: 7 }]);
    expect(findMatches("A.", "", false)).toEqual([]);
  });

  it("replaces one or all source matches literally, including empty replacement", () => {
    const source = "foo Foo foo";
    const matches = findMatches(source, "foo", false);
    expect(replaceSourceMatches(source, [matches[1]], "$&")).toBe("foo $& foo");
    expect(replaceSourceMatches(source, matches, "longer")).toBe("longer longer longer");
    expect(replaceSourceMatches(source, matches, "")).toBe("  ");
  });

  it("only replaces visible rich text and supports undo in one history event", () => {
    const href = "https://example.com/foo";
    const src = "/uploads/foo.png";
    const link = schema.marks.link.create({ href });
    const doc = schema.node("doc", null, [
      schema.node("paragraph", null, [
        schema.text("fo", [link]), schema.text("o", [link, schema.marks.strong.create()]),
        schema.node("image", { src }), schema.text(" foo"),
      ]),
      schema.node("paragraph", null, [schema.text(" foo")]),
    ]);
    const state = EditorState.create({ doc, plugins: [history()] });
    const matches = findMatches(doc, "foo", true);
    expect(matches).toHaveLength(3);
    expect(findMatches(doc, "https://", false)).toEqual([]);
    expect(findMatches(doc, "foo foo", false)).toEqual([]);
    const single = state.apply(replaceRichMatches(state, [matches[1]], "bar"));
    expect(single.doc.textContent).toBe("foo bar foo");
    const changed = state.apply(replaceRichMatches(state, matches, "<p>"));
    expect(changed.doc.childCount).toBe(2);
    expect(changed.doc.firstChild?.type.name).toBe("paragraph");
    expect(changed.doc.firstChild?.firstChild?.text).toBe("<p>");
    expect(changed.doc.firstChild?.firstChild?.marks[0].attrs.href).toBe(href);
    expect(changed.doc.firstChild?.child(1).attrs.src).toBe(src);
    expect(changed.doc.textContent).toBe("<p> <p> <p>");
    expect(undo(changed, (transaction) => expect(transaction.doc.eq(doc)).toBe(true))).toBe(true);
  });
});
