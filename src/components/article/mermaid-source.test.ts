import mermaid from "mermaid";
import { describe, expect, it } from "vitest";
import { presentArticleHtml } from "../../server/render/article-presentation";
import { renderArticle } from "../../server/render/article";
import { isMermaidLanguage, mermaidRenderConfig, mermaidRenderSource } from "./mermaid-source";

describe("Mermaid article rendering", () => {
  it("recognizes both HTML language markers without claiming other code blocks", () => {
    expect(isMermaidLanguage("MERMAID")).toBe(true);
    expect(isMermaidLanguage(undefined, "code Language-Mermaid another")).toBe(true);
    expect(isMermaidLanguage("yaml", "language-mermaid-extra")).toBe(false);
  });

  it("strips config even after comments, and preserves ASCII arrows", () => {
    const input = '\uFEFF%% comment\r\n%%{initialize: {"securityLevel":"loose"}}%%\r\n  ---\r\nconfig:\r\n  htmlLabels: true\r\n  ---\r\nflowchart TD\r\n A\u00a0--> B\r\n B -.-> C';
    expect(mermaidRenderSource(input)).toBe("flowchart TD\n A --> B\n B -.-> C");
    expect(() => mermaidRenderSource("---\nconfig:\n  securityLevel: loose")).toThrow();
  });

  it("keeps original source and normal syntax highlighting in the shared presentation", async () => {
    const { contentHtml } = await renderArticle({
      type: "doc",
      content: [
        { type: "codeBlock", attrs: { language: "mermaid" }, content: [{ type: "text", text: "flowchart TD\nA --> B\nB -.-> C" }] },
        { type: "codeBlock", attrs: { language: "bash" }, content: [{ type: "text", text: "echo hello" }] },
      ],
    });
    const html = await presentArticleHtml(contentHtml, "id");
    expect(html).toContain('data-language="mermaid"');
    expect(html).toContain('data-language="bash"');
    expect(html).toContain('class="shiki');
    expect(html).toContain("-.->");
    const legacy = await presentArticleHtml('<pre><code class="Language-Mermaid" data-language="MERMAID">graph TD</code></pre>', "id");
    expect(legacy).toContain('data-language="MERMAID"');
    expect(html.replace(/<[^>]+>/g, "")).toContain("flowchart TD\nA --> B\nB -.-> C");
  });

  it.each([false, true])("renders an SDLC-shaped SVG with strict security (dark=%s)", async dark => {
    const code = `%%{init: {"securityLevel":"loose","htmlLabels":true}}%%
flowchart TD
 A["Requirement Analysis"] --> B[Design] --> C[Implementation] --> D[Testing] --> E[Deployment] --> F[Maintenance]
 A -.-> A1[Review]
 B -.-> B1[Plan]
 C -.-> C1[Check]
 D -.-> D1[Verify]
 E -.-> E1[Smoke test]
 F -.-> F1[Monitor]
 G["<img src=x onerror=alert(1)>"]
 click A "javascript:alert(1)"`;
    const config = mermaidRenderConfig(dark);
    const { svg } = await mermaid.render("sdlc-test", mermaidRenderSource(code), { config });
    expect(svg).toContain("<svg");
    expect(svg.includes(">Requirement</tspan>") && svg.includes(">Analysis</tspan>")).toBe(true);
    expect(svg).toContain("Maintenance");
    expect(svg).toContain("stroke-dasharray");
    for (const color of [config.themeVariables.primaryColor, config.themeVariables.nodeTextColor, config.themeVariables.lineColor]) {
      expect(svg.includes(color), color).toBe(true);
    }
    expect(svg).not.toMatch(/<foreignObject|<script|<img|javascript:/i);
  });

  it("rejects invalid syntax so the UI can fall back without injecting an error SVG", async () => {
    await expect(mermaid.render("invalid-test", "flowchart TD\nA --> [", { config: mermaidRenderConfig(false) })).rejects.toThrow();
  });
});
