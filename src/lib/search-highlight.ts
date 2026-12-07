const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function searchHighlights(text: string, query: string) {
  const words = new Set(fold(query).match(/[\p{L}\p{N}]+/gu) ?? []);
  return text.replace(/[\p{L}\p{N}\p{M}]+/gu, (word) => words.has(fold(word)) ? "⟦" + word + "⟧" : word);
}
