import type { Node } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import type { EditorState } from "@tiptap/pm/state";

export type Match = { from: number; to: number };

function searchPattern(query: string, caseSensitive: boolean) {
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), caseSensitive ? "gu" : "giu");
}

function appendMatches(matches: Match[], text: string, pattern: RegExp, offset = 0) {
  for (const match of text.matchAll(pattern)) {
    matches.push({ from: offset + match.index, to: offset + match.index + match[0].length });
  }
}

export function findMatches(content: string | Node, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const pattern = searchPattern(query, caseSensitive);
  const matches: Match[] = [];
  if (typeof content === "string") {
    appendMatches(matches, content, pattern);
    return matches;
  }

  content.descendants((block, position) => {
    if (block.isAtom) return false;
    if (!block.isTextblock) return;
    // Join text across mark boundaries, but never across inline atoms or blocks.
    let text = "";
    let start = 0;
    block.forEach((child, offset) => {
      if (child.isText) {
        if (!text) start = position + 1 + offset;
        text += child.text;
      } else if (text) {
        appendMatches(matches, text, pattern, start);
        text = "";
      }
    });
    if (text) appendMatches(matches, text, pattern, start);
    return false;
  });
  return matches;
}

export function replaceSourceMatches(source: string, matches: readonly Match[], replacement: string) {
  const parts: string[] = [];
  let cursor = 0;
  for (const { from, to } of matches) {
    parts.push(source.slice(cursor, from), replacement);
    cursor = to;
  }
  parts.push(source.slice(cursor));
  return parts.join("");
}

export function replaceRichMatches(state: EditorState, matches: readonly Match[], replacement: string) {
  // One history event; right-to-left edits keep the original positions valid.
  const transaction = closeHistory(state.tr);
  for (let index = matches.length - 1; index >= 0; index--) {
    const { from, to } = matches[index];
    if (state.doc.textBetween(from, to) === replacement) continue;
    if (!replacement) transaction.delete(from, to);
    else {
      const marks = state.doc.resolve(from).nodeAfter?.marks;
      transaction.replaceWith(from, to, state.schema.text(replacement, marks));
    }
  }
  return transaction;
}
