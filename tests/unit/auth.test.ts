import { afterEach, describe, expect, it, vi } from "vitest";
import { newToken, openTotp, sealTotp } from "../../src/server/auth/crypto";
import { readSessionCookie, sessionCookie } from "../../src/server/auth/session";

describe("Fondasi autentikasi", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("mengikat ciphertext TOTP ke akun dan memakai IV yang berbeda", () => {
    vi.stubEnv("ENCRYPTION_KEY", "12".repeat(32));
    const secret = "JBSWY3DPEHPK3PXP";
    const first = sealTotp(secret, "account-one");
    expect(first).not.toBe(sealTotp(secret, "account-one"));
    expect(openTotp(first, "account-one")).toBe(secret);
    expect(() => openTotp(first, "account-two")).toThrow();
  });

  it("menggunakan cookie host-only dan menolak cookie sesi ambigu", () => {
    const token = newToken();
    const cookie = sessionCookie(token);
    expect(cookie).toBe(`__Host-riko-session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
    const value = cookie.split(";")[0];
    expect(readSessionCookie(new Headers({ cookie: value }))).toBe(token);
    expect(readSessionCookie(new Headers({ cookie: `${value}; ${value}` }))).toBeUndefined();
    expect(sessionCookie()).toContain("Max-Age=0");
  });
});
