export const headingLevels = [2, 3, 4, 5, 6, 7, 8, 9, 10];
export const headingSizes = ["1.75rem", "1.45rem", "1.25rem", "1.15rem", "1rem", ".9375rem", ".875rem", ".8125rem", ".75rem"];

export const recommendedFonts = [
  ["Inter", "sans-serif"], ["Roboto", "sans-serif"], ["Open Sans", "sans-serif"], ["Lato", "sans-serif"],
  ["Montserrat", "sans-serif"], ["Poppins", "sans-serif"], ["Nunito", "sans-serif"], ["Source Sans 3", "sans-serif"],
  ["Merriweather", "serif"], ["Playfair Display", "serif"], ["Lora", "serif"], ["PT Serif", "serif"],
  ["Libre Baskerville", "serif"], ["Georgia", "serif"], ["Times New Roman", "serif"],
  ["JetBrains Mono", "monospace"], ["Fira Code", "monospace"], ["Source Code Pro", "monospace"], ["Courier New", "monospace"],
  ["Comic Neue", "cursive"],
] as const;
export const localFontPattern = /^local-font-[a-f0-9]{32}$/;
const legacyFonts = { default: '"Inter", Arial, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, Consolas, monospace' };

export function fontStack(value: unknown) {
  if (typeof value !== "string") return;
  const recommended = recommendedFonts.find(([name]) => name === value);
  if (recommended) return '"' + recommended[0] + '", ' + recommended[1];
  if (localFontPattern.test(value)) return '"' + value + '", sans-serif';
  if (Object.hasOwn(legacyFonts, value)) return legacyFonts[value as keyof typeof legacyFonts];
}

export function hexColor(value: unknown) {
  if (typeof value !== "string") return;
  const hex = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(hex)) return "#" + hex.toUpperCase();
  if (/^[0-9a-f]{3}$/i.test(hex)) return "#" + [...hex].map((digit) => digit.repeat(2)).join("").toUpperCase();
}

export function cssColor(value: string) {
  if (value.startsWith("#")) return hexColor(value);
  const rgb = /^rgb\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})\s*\)$/i.exec(value);
  if (rgb && rgb.slice(1).every((channel) => Number(channel) <= 255)) {
    return "#" + rgb.slice(1).map((channel) => Number(channel).toString(16).padStart(2, "0")).join("").toUpperCase();
  }
}

export const blockStyles = {
  title: { label: "Title", css: { "font-size": "2rem", "font-weight": "700" } },
  subtitle: { label: "Subtitle", css: { "font-size": "1.25rem", color: "var(--color-muted)" } },
  intenseQuote: { label: "Intense Quote", css: { "font-weight": "600", "font-style": "italic", color: "var(--color-accent)" } },
  strong: { label: "Strong", css: { "font-weight": "700" } },
  caption: { label: "Caption", css: { "font-size": ".875rem", "font-style": "italic", color: "var(--color-muted)" } },
  footer: { label: "Footer", css: { "font-size": ".8125rem", color: "var(--color-muted)" } },
  footnoteText: { label: "Footnote Text", css: { "font-size": ".8125rem" } },
  endnoteText: { label: "Endnote Text", css: { "font-size": ".8125rem", "font-style": "italic" } },
} as const;
export const referenceStyles = {
  footnoteReference: { label: "Footnote Reference", css: { "vertical-align": "super", "font-size": ".75em" } },
  intenseReference: { label: "Intense Reference", css: { "font-weight": "700", "font-style": "italic", color: "var(--color-accent)" } },
} as const;
export type BlockStyle = keyof typeof blockStyles;
export type ReferenceStyle = keyof typeof referenceStyles;

export const blockStyleKey = (value: unknown) => typeof value === "string" && Object.hasOwn(blockStyles, value) ? value as BlockStyle : undefined;
export const referenceStyleKey = (value: unknown) => typeof value === "string" && Object.hasOwn(referenceStyles, value) ? value as ReferenceStyle : undefined;
export const inlineCss = (value: Record<string, string>) => Object.entries(value).map(([key, css]) => key + ":" + css).join(";");
export const directions = ["ltr", "rtl"] as const;
export const maxIndent = 8;
export const validIndent = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value > 0 && value <= maxIndent ? value : 0;
export const indentMargin = (level: number) => (level * 1.5) + "rem";

export const bulletLibrary = [
  ["•", "Bulatan penuh"], ["○", "Lingkaran kosong"], ["■", "Kotak"], ["◆", "Wajik"],
  ["➢", "Panah"], ["✓", "Centang"], ["—", "Garis"],
] as const;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function bulletSymbol(value: unknown) {
  if (typeof value !== "string") return;
  const symbol = value.trim();
  if (!symbol || symbol.length > 24 || /[\p{Cc}\p{Cs}\s]/u.test(symbol) || [...graphemes.segment(symbol)].length !== 1) return;
  return symbol;
}
export function bulletCss(symbol: string) {
  return '"' + [...symbol].map((character) => "\\" + character.codePointAt(0)!.toString(16) + " ").join("") + ' "';
}
export const bulletCssPattern = /^"(?:\\[0-9a-f]{1,6} ){1,24} "$/;
