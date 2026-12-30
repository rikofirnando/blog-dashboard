const codeLanguages = [
  ["text", "Plain Text", ["plain", "plaintext", "txt"]],
  ["shellscript", "Bash", ["bash", "sh", "shell", "zsh"]],
  ["javascript", "JavaScript", ["js"]],
  ["typescript", "TypeScript", ["ts"]],
  ["python", "Python", ["py"]],
  ["html", "HTML", []],
  ["css", "CSS", []],
  ["sql", "SQL", []],
  ["json", "JSON", []],
  ["go", "Go", []],
  ["rust", "Rust", ["rs"]],
  ["yaml", "YAML", ["yml"]],
  ["java", "Java", []],
  ["php", "PHP", []],
  ["c", "C", []],
  ["cpp", "C++", ["c++"]],
  ["csharp", "C#", ["cs", "c#"]],
  ["ruby", "Ruby", ["rb"]],
  ["markdown", "Markdown", ["md"]],
  ["mermaid", "Mermaid", []],
  ["dockerfile", "Dockerfile", ["docker"]],
  ["xml", "XML", []],
  ["tsx", "TSX", []],
  ["jsx", "JSX", []],
] as const;

export { codeLanguages };

export function knownCodeLanguage(value: string) {
  const key = value.trim().toLowerCase();
  return codeLanguages.find(([id, label, aliases]) => key === id || key === label.toLowerCase() || aliases.some((alias) => key === alias));
}

export function codeLanguage(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} .+#_-]{0,39}$/u.test(name) ? name : null;
}

export const codeLanguageLabel = (value: string) => knownCodeLanguage(value)?.[1] ?? (value || "Plain Text");

export type CodeToolChange =
  | { language: string }
  | { wrapCode: boolean }
  | { filename: string }
  | { remove: true };
