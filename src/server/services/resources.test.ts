import { it, expect } from "vitest";
import { renderResource } from "./resources";

it("keeps headings and literal code while stripping unsafe Markdown", async () => {
  const html = await renderResource(
    "# Heading\n\n```text\n# comment\n```\n\n<script>alert(1)</script>\n\n[bad](javascript:alert)",
  );
  expect(html).toContain("Heading");
  expect(html).toContain("<pre");
  expect(html).toContain("# comment");
  expect(html).not.toMatch(/## comment|<script|javascript:/i);
});
