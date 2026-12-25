import { afterEach, expect, it, vi } from "vitest";
import { sendOtp } from "./otp-delivery";
import { otpDeliverySettings } from "./otp-settings";

vi.mock("./otp-settings", () => ({ otpDeliverySettings: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllEnvs(); });

const code = "003415";
const text = "Blog Learn With Riko: kode masuk Anda " + code + ". Berlaku 5 menit. Jangan bagikan kode ini.";

it.each([
  ["waha", "/api/sendText", { "X-Api-Key": "fixture" }, { session: "kelas", chatId: "6281234567890@c.us", text }],
  ["evolution", "/message/sendText/kelas", { apikey: "fixture" }, { number: "6281234567890", text }],
  ["webhook", "", { Authorization: "Bearer fixture" }, { phone: "6281234567890", text, code, purpose: "login", expiresIn: 300 }],
] as const)("mengirim satu POST dengan kontrak %s", async (provider, path, headers, body) => {
  vi.stubEnv("OTP_TRUSTED_WHATSAPP_ORIGIN", "https://gateway.test");
  vi.mocked(otpDeliverySettings).mockResolvedValue({
    sandbox: false, configured: { email: false, whatsapp: true, telegram: false },
    smtp: undefined, telegram: () => "", whatsapp: {
      url: "https://gateway.test", instance: "kelas", provider, legacy: false, apiKey: () => "fixture",
    },
  });
  const transport = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));
  const result = await sendOtp({ channel: "whatsapp", target: "+6281234567890", code, purpose: "login" });
  expect(result).toEqual({ ok: true });
  expect(transport).toHaveBeenCalledTimes(1);
  const [[url, options]] = transport.mock.calls;
  expect(url).toBe("https://gateway.test" + path);
  expect(options).toMatchObject({ method: "POST", redirect: "error", headers, signal: expect.any(AbortSignal) });
  expect(JSON.parse(String(options?.body))).toEqual(body);
});

it("memetakan kegagalan Bot API ke hasil generik", async () => {
  vi.mocked(otpDeliverySettings).mockResolvedValue({
    sandbox: false, configured: { email: false, whatsapp: false, telegram: true },
    smtp: undefined, whatsapp: undefined, telegram: () => "fixture",
  });
  const transport = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ ok: false, description: "provider details" }));
  expect(await sendOtp({ channel: "telegram", target: "12345", code, purpose: "login" })).toEqual({ ok: false, reason: "delivery_failed" });
  expect(transport).toHaveBeenCalledTimes(1);
  const [[url, options]] = transport.mock.calls;
  expect(url).toBe("https://api.telegram.org/botfixture/sendMessage");
  expect(JSON.parse(String(options?.body))).toEqual({ chat_id: "12345", text });
});
