import { afterEach, expect, it, vi } from "vitest";
import { deliverAsset } from "./media-delivery";
import { publishedAsset } from "./media";

vi.mock("./media", () => ({ publishedAsset: vi.fn() }));
vi.mock("../../worker/storage", () => ({ finalPath: () => "/fixture" }));
vi.mock("node:fs/promises", () => ({ stat: async () => ({ size: 512, isFile: () => true }) }));

const path = "2026/12/01234567-89ab-4def-a123-456789abcdef";
afterEach(() => vi.resetAllMocks());

it("serves approved PDFs inline with safe headers for range requests", async () => {
  vi.mocked(publishedAsset).mockResolvedValue("application/pdf");
  const request = new Request(`https://blog.test/uploads/${path}.pdf?preview=1`, {
    method: "HEAD", headers: { Range: "bytes=0-63" },
  });
  const response = await deliverAsset(request, path + ".pdf");
  expect(response.status).toBe(206);
  expect(Object.fromEntries(response.headers)).toMatchObject({
    "content-type": "application/pdf",
    "content-disposition": "inline",
    "content-security-policy": "frame-ancestors 'self'; base-uri 'none'",
    "x-content-type-options": "nosniff",
    "content-range": "bytes 0-63/512",
    "content-length": "64",
  });
});

it.each([
  ["application/pdf", "pdf", "?download=1"],
  ["text/markdown", "md", "?preview=1"],
  ["text/plain", "pdf", "?preview=1"],
])("keeps %s attachments sandboxed for %s%s", async (mime, extension, query) => {
  vi.mocked(publishedAsset).mockResolvedValue(mime);
  const relative = path + "." + extension;
  const response = await deliverAsset(new Request("https://blog.test/uploads/" + relative + query, { method: "HEAD" }), relative);
  expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;/);
  expect(response.headers.get("Content-Security-Policy")).toBe("sandbox");
});
