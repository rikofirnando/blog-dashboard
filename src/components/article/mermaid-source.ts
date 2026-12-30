export function isMermaidLanguage(dataLanguage?: string, codeClasses = "") {
  return dataLanguage?.trim().toLowerCase() === "mermaid" || /(?:^|\s)language-mermaid(?=\s|$)/i.test(codeClasses);
}

export function mermaidRenderSource(source: string) {
  const normalized = source.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ")
    .replace(/%%\s*\{[\s\S]*?(?:\}\s*%%|$)/g, "");
  // Neither YAML frontmatter nor legacy directives may supply Mermaid configuration.
  const leadingTrivia = /^(?:\s*%%[^\n]*\n)*\s*/;
  const body = normalized.replace(leadingTrivia, "")
    .replace(/^---[^\S\n]*\n(?:[^\n]*\n)*?[^\S\n]*---[^\S\n]*(?:\n|$)/, "")
    .replace(leadingTrivia, "");
  if (/^---(?:\s|$)/.test(body)) throw new Error("Unsupported Mermaid frontmatter");
  return body;
}

export function mermaidRenderConfig(dark: boolean) {
  return {
    startOnLoad: false,
    securityLevel: "strict",
    imageLabels: false,
    theme: "base",
    themeVariables: {
      fontFamily: "Inter, system-ui, sans-serif",
      darkMode: dark,
      background: dark ? "#0f172a" : "#ffffff",
      primaryColor: dark ? "#1e293b" : "#f8fafc",
      secondaryColor: dark ? "#0c4a6e" : "#e0f2fe",
      tertiaryColor: dark ? "#0f172a" : "#e0f2fe",
      primaryBorderColor: dark ? "#38bdf8" : "#0284c7",
      primaryTextColor: dark ? "#f1f5f9" : "#0f172a",
      nodeTextColor: dark ? "#f1f5f9" : "#0f172a",
      textColor: dark ? "#f1f5f9" : "#0f172a",
      lineColor: dark ? "#94a3b8" : "#475569",
      edgeLabelBackground: dark ? "#1e293b" : "#f8fafc",
      clusterBkg: dark ? "#0f172a" : "#f8fafc",
      clusterBorder: dark ? "#334155" : "#cbd5e1",
    },
  } as const;
}
