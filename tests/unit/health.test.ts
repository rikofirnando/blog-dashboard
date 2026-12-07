import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/health/route";

const { query, statfs } = vi.hoisted(() => ({ query: vi.fn(), statfs: vi.fn() }));
vi.mock("../../src/db/client", () => ({ getPool: () => ({ query }) }));
vi.mock("node:fs/promises", () => ({ statfs }));

describe("GET /api/health", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("mengembalikan status sehat dan menonaktifkan cache", async () => {
    vi.stubEnv("WORKER_HEALTH_URL", "");
    query.mockResolvedValueOnce({});
    statfs.mockResolvedValueOnce({ bavail: 1 });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", db: "ok", worker: "disabled", disk: "ok" });
  });

  it("mengembalikan 503 bila worker yang dikonfigurasi tidak siap", async () => {
    vi.stubEnv("WORKER_HEALTH_URL", "http://worker:3001/health");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    query.mockResolvedValueOnce({});
    statfs.mockResolvedValueOnce({ bavail: 1 });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "degraded", db: "ok", worker: "down", disk: "ok" });
  });

  it("menyembunyikan rincian kegagalan", async () => {
    vi.stubEnv("WORKER_HEALTH_URL", "");
    query.mockRejectedValueOnce(new Error("secret connection details"));
    statfs.mockRejectedValueOnce(new Error("secret mount path"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "degraded", db: "down", worker: "disabled", disk: "down" });
  });
});
