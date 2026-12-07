import { Extension, InputRule, type AnyExtension, type InputRuleMatch } from "@tiptap/core";
import { z } from "zod";

export const generalOptions = [
  ["capitalize", "Automatically capitalize words"], ["smartQuotes", "Use smart quotes"],
  ["links", "Automatically detect links"], ["lists", "Automatically detect lists"],
  ["markdown", "Enable Markdown"], ["spelling", "Automatically correct spelling"],
  ["smartReply", "Show Smart Reply suggestions"], ["linkDetails", "Show link details"],
  ["emoji", "Insert emojis using the colon character"],
] as const;

const substitution = z.object({
  id: z.string(), replace: z.string().max(80), with: z.string().max(80), enabled: z.boolean(),
});
const schema = z.object({
  capitalize: z.boolean(), smartQuotes: z.boolean(), links: z.boolean(), lists: z.boolean(),
  markdown: z.boolean(), spelling: z.boolean(), smartReply: z.boolean(), linkDetails: z.boolean(),
  emoji: z.boolean(), automatic: z.boolean(), substitutions: z.array(substitution),
  substitutionsVersion: z.literal(2).optional(),
});
export type Preferences = z.infer<typeof schema>;
const originalPresets = [
  ["(c)", "©"], ["(r)", "®"], ["tm", "™"], ["c/o", "℅"], ["...", "…"], ["1/2", "½"], ["1/3", "⅓"],
  ["1/4", "¼"], ["1/5", "⅕"], ["1/6", "⅙"], ["1/8", "⅛"], ["2/3", "⅔"], ["2/5", "⅖"],
  ["3/4", "¾"], ["3/5", "⅗"], ["3/8", "⅜"], ["4/5", "⅘"], ["5/6", "⅚"], ["5/8", "⅝"], ["7/8", "⅞"],
  ["->", "→"], ["<-", "←"], ["<->", "↔"], ["=>", "⇒"], ["!=", "≠"], ["+-", "±"],
];
const addedPresets = [
  ["--", "–"], ["---", "—"], ["<<", "«"], [">>", "»"], [",,", "„"], ["''", "”"],
  ["-->", "→"], ["<--", "←"], ["<-->", "↔"], ["<=", "⇐"], ["<=>", "⇔"], ["==>", "⇒"],
  ["<==", "⇐"], ["<==>", "⇔"], ["^|", "↑"], ["v|", "↓"],
  ["1/7", "⅐"], ["1/9", "⅑"], ["1/10", "⅒"],
  ["~=", "≈"], ["-+", "∓"], ["=<", "≤"], [">=", "≥"], ["xx", "×"], [":-", "÷"],
  ["inf", "∞"], ["deg", "°"], ["sqrt", "√"], ["sum", "∑"], ["prod", "∏"], ["pi", "π"],
  ["delta", "Δ"], ["omega", "Ω"], ["micro", "µ"], ["permil", "‰"],
  ["(sm)", "℠"], ["(p)", "℗"], ["sec", "§"], ["par", "¶"], ["dag", "†"], ["ddag", "‡"],
  ["eur", "€"], ["gbp", "£"], ["jpy", "¥"], ["krw", "₩"], ["inr", "₹"],
  ["[v]", "✓"], ["[x]", "✗"], ["(*)", "★"], ["(star)", "★"], ["(check)", "✅"],
  ["(warn)", "⚠️"], ["(info)", "ℹ️"], ["(bulb)", "💡"],
];
const preset = ([replace, withText]: string[]) => ({ id: replace, replace, with: withText, enabled: true });
const defaults: Preferences = {
  capitalize: false, smartQuotes: false, links: true, lists: true, markdown: true, spelling: true,
  smartReply: true, linkDetails: true, emoji: true, automatic: true,
  substitutions: [...originalPresets, ...addedPresets].map(preset), substitutionsVersion: 2,
};

export function readPreferences(key: string): Preferences {
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      const value = schema.parse(JSON.parse(stored));
      if (value.substitutionsVersion === 2) return value;
      const existing = new Set(value.substitutions.flatMap(({ id, replace }) => [id, replace]));
      const additions = addedPresets.map(preset).filter(({ replace }) => !existing.has(replace));
      return { ...value, substitutions: [...value.substitutions, ...additions], substitutionsVersion: 2 };
    }
  } catch { /* Storage can be unavailable. */ }
  return defaults;
}

export function preferenceStore(key: string) {
  let current = readPreferences(key);
  return {
    read: () => current,
    save(value: Preferences) {
      current = value;
      localStorage.setItem(key, JSON.stringify(value));
    },
  };
}

const emojis = new Map([
  ["rocket", "🚀"], ["check", "✅"], ["smile", "😄"], ["grin", "😁"], ["laugh", "😂"], ["joy", "😂"],
  ["heart", "❤️"], ["thumbsup", "👍"], ["thumbsdown", "👎"], ["tada", "🎉"], ["fire", "🔥"],
  ["warning", "⚠️"], ["bulb", "💡"], ["sparkles", "✨"], ["eyes", "👀"], ["thinking", "🤔"],
]);
const spelling = {
  en: new Map([["teh", "the"], ["adn", "and"], ["recieve", "receive"], ["seperate", "separate"],
    ["definately", "definitely"], ["occured", "occurred"]]),
  id: new Map([["dnegan", "dengan"], ["utnuk", "untuk"], ["adlaah", "adalah"], ["sebelem", "sebelum"]]),
};

function rewrite(text: string, options: Preferences, language: "id" | "en"): InputRuleMatch | null {
  const last = text.at(-1);
  if (!last) return null;
  const match = (original: string, replacement: string) => ({
    index: text.length - original.length, text: original, data: { replacement },
  });
  const before = text.slice(0, -1);
  const shortcode = options.emoji && text.match(/:([a-z][\w+-]*):$/i);
  const emoji = shortcode && emojis.get(shortcode[1].toLowerCase());
  if (shortcode && emoji && !(options.automatic && options.substitutions.some(({ enabled, replace }) =>
    enabled && replace === shortcode[0]))) return match(shortcode[0], emoji);

  const quote = options.smartQuotes && (last === '"' || last === "'")
    ? last === '"' ? /(?:^|[\s([{“‘])$/.test(before) ? "“" : "”" : /(?:^|[\s([{“‘])$/.test(before) ? "‘" : "’"
    : last;
  if (!/[\s\p{P}\p{S}]/u.test(last)) return null;

  if (options.automatic) {
    let best: Preferences["substitutions"][number] | undefined;
    for (const rule of options.substitutions) {
      if (!rule.enabled || !rule.replace) continue;
      const pairedQuotes = options.smartQuotes && rule.replace === "''" && /['‘’]{2}$/u.test(before);
      if (!pairedQuotes && !before.endsWith(rule.replace)) continue;
      if (/^[\p{L}\p{N}_]/u.test(rule.replace) && /[\p{L}\p{N}_/]/u.test(before.at(-rule.replace.length - 1) ?? "")) continue;
      if (!best || rule.replace.length > best.replace.length) best = rule;
    }
    // Periods and arrow characters may still form a longer preset.
    if (best && !options.substitutions.some((rule) =>
      rule.enabled && rule.replace.startsWith(best!.replace + last))) {
      return match(text.slice(-best.replace.length - 1), best.with + quote);
    }
  }

  const word = before.match(/(?:^|\s)(\p{L}+)$/u)?.[1];
  if (word) {
    const prefix = before.slice(0, -word.length);
    let corrected = options.spelling ? spelling[language].get(word.toLowerCase()) ?? word : word;
    if (/^\p{Lu}/u.test(word) || (options.capitalize && /(?:^\s*|[.!?]\s+)$/u.test(prefix)
      && /[\s!?,]/u.test(last))) corrected = corrected[0].toUpperCase() + corrected.slice(1);
    if (corrected !== word) return match(word + last, corrected + quote);
  }
  return quote !== last ? match(last, quote) : null;
}

export function typingPreferences(read: () => Preferences) {
  return Extension.create({
    name: "typingPreferences",
    priority: 50,
    addInputRules() {
      const editor = this.editor;
      return [new InputRule({
        find: (text) => {
          const attributes = editor.options.editorProps.attributes;
          const language = typeof attributes === "object" && attributes.lang === "en" ? "en" : "id";
          return rewrite(text, read(), language);
        },
        handler: ({ state, range, match }) => { state.tr.insertText(match.data?.replacement, range.from, range.to); },
      })];
    },
  });
}

export function withTypingPreferences(extension: AnyExtension, read: () => Preferences): AnyExtension {
  if (extension.name === "starterKit") return extension.extend({
    addExtensions() { return (this.parent?.() ?? []).map((child) => withTypingPreferences(child, read)); },
  });
  if (extension.name === "link") {
    const shouldAutoLink = extension.options.shouldAutoLink as (url: string) => boolean;
    return extension.configure({ shouldAutoLink: (url: string) => read().links && shouldAutoLink(url) });
  }
  if (!extension.config.addInputRules && ![
    "heading", "codeBlock", "bulletList", "orderedList", "taskItem",
  ].includes(extension.name)) return extension;
  const option = ["bulletList", "orderedList", "taskItem"].includes(extension.name) ? "lists" : "markdown";
  return extension.extend({
    addInputRules() {
      return (this.parent?.() ?? []).map((rule) => new InputRule({
        find: rule.find, undoable: rule.undoable,
        handler: (props) => {
          const preferences = read();
          if (!preferences[option]) return null;
          const shorthand = extension.name === "horizontalRule" && props.match[0] === "---" ? "---"
            : extension.name === "taskItem" && props.match[1] === "[x]" ? "[x]" : null;
          if (shorthand && preferences.automatic && preferences.substitutions.some(({ enabled, replace }) =>
            enabled && replace === shorthand)) return null;
          return rule.handler(props);
        },
      }));
    },
  });
}
