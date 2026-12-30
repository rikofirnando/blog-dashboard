"use client";

import { createRoot } from "react-dom/client";
import { MermaidBlock } from "./mermaid-block";

export function mountMermaid(host: HTMLElement, source: HTMLPreElement, code: string, locale: "id" | "en") {
  const root = createRoot(host);
  root.render(<MermaidBlock code={code} source={source} locale={locale} />);
  return () => root.unmount();
}
