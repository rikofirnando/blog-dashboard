import { bundledLanguages, bundledLanguagesAlias, createHighlighter, type BundledLanguage } from "shiki";
import { createSingletonShorthands, guessEmbeddedLanguages } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { knownCodeLanguage } from "./code-language";

const { codeToHtml, codeToTokens } = createSingletonShorthands(
  (options) => createHighlighter({ ...options, engine: createJavaScriptRegexEngine({ forgiving: true }) }),
  { guessEmbeddedLanguages },
);

function highlightOptions(language: string) {
  const key = knownCodeLanguage(language)?.[0] ?? language.toLowerCase();
  const lang = Object.hasOwn(bundledLanguages, key) || Object.hasOwn(bundledLanguagesAlias, key) ? key as BundledLanguage : "text";
  return { lang, themes: { light: "github-light", dark: "github-dark" }, defaultColor: "light" } as const;
}

export function highlightedCode(code: string, language: string, lines = "", lineNumbers = false) {
  const ranges = lines.split(",").map((part) => part.split("-").map(Number));
  return codeToHtml(code, {
    ...highlightOptions(language),
    transformers: [{
      pre(element) {
        if (lineNumbers) element.properties["data-line-numbers"] = "true";
      },
      line(element, line) {
        if (ranges.some(([first, end]) => line >= first && line <= (end || first))) this.addClassToHast(element, "highlighted");
      },
    }],
  });
}

export async function codeTokens(code: string, language: string) {
  return (await codeToTokens(code, highlightOptions(language))).tokens;
}
