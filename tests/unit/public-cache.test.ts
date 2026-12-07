import { afterEach, expect, it, vi } from "vitest";
import { refreshPublicCache } from "../../src/worker/public-cache-job";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("merevalidasi origin sebelum mengirim purge URL ke Cloudflare", async () => {
  vi.stubEnv("APP_URL", "https://blog.test");
  vi.stubEnv("INTERNAL_APP_URL", "http://app:3000");
  vi.stubEnv("PUBLIC_REVALIDATE_SECRET", "fixture-secret");
  vi.stubEnv("CF_ZONE_ID", "fixture-zone");
  vi.stubEnv("CF_API_TOKEN", "fixture-token");
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ success: true }));
  vi.stubGlobal("fetch", fetcher);
  await refreshPublicCache(["/p/kompas", "/api/public/posts?limit=3&lang=id"]);
  expect(String(fetcher.mock.calls[0][0])).toBe("http://app:3000/api/internal/revalidate");
  expect(fetcher.mock.calls[1][1]?.body).toBe(JSON.stringify({ files: [
    { url: "https://blog.test/p/kompas", headers: {} },
    { url: "https://blog.test/api/public/posts?limit=3&lang=id", headers: {} },
    { url: "https://blog.test/api/public/posts?limit=3&lang=id", headers: { Origin: "https://learnwithriko.my.id" } },
  ] }));
});

it("meminta retry jika origin belum berhasil direvalidasi", async () => {
  vi.stubEnv("INTERNAL_APP_URL", "http://app:3000");
  vi.stubEnv("PUBLIC_REVALIDATE_SECRET", "fixture-secret");
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(refreshPublicCache(["/"])).rejects.toThrow("Origin revalidation failed");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
