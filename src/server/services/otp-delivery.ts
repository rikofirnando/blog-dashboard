import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import type { Options, SentMessageInfo } from "nodemailer/lib/smtp-transport";
import type { z } from "zod";
import { type OtpChannel, type otpTestInput } from "@/lib/otp-input";
import { AuthError, forbidden } from "../auth/errors";
import { requireSession } from "../auth/session";
import { otpDeliverySettings } from "./otp-settings";
import { limitKey, reserveAttempt } from "./rate-limit";

const timeout = 10_000;
type Gateway = NonNullable<Awaited<ReturnType<typeof otpDeliverySettings>>["whatsapp"]>;
type Smtp = NonNullable<Awaited<ReturnType<typeof otpDeliverySettings>>["smtp"]>;

async function sendJson(url: string, body: object, headers: Record<string, string> = {}, telegram = false) {
  const response = await fetch(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(timeout),
    headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
  });
  if (telegram && response.ok) return (await response.json() as { ok?: boolean }).ok === true;
  await response.body?.cancel();
  return response.ok;
}

const gatewayPath = (url: string, path: string) => url.replace(/\/+$/, "") + path;

function waha(config: Gateway, number: string, text: string) {
  return sendJson(gatewayPath(config.url, "/api/sendText"), { session: config.instance, chatId: number + "@c.us", text },
    { "X-Api-Key": config.apiKey() });
}

function evolution(config: Gateway, number: string, text: string) {
  return sendJson(gatewayPath(config.url, "/message/sendText/" + encodeURIComponent(config.instance)),
    { number, text }, { apikey: config.apiKey() });
}

function webhook(config: Gateway, number: string, text: string, code?: string, purpose?: string) {
  const token = config.apiKey();
  return sendJson(config.url, {
    phone: config.legacy ? "+" + number : number, text, ...(code ? { code, purpose, expiresIn: 300 } : {}),
  }, token ? { Authorization: "Bearer " + token } : {});
}

const whatsapp = { waha, evolution, webhook };

function telegram(token: string, method: "getMe" | "sendMessage", body: object) {
  return sendJson("https://api.telegram.org/bot" + token + "/" + method, body, {}, true);
}

async function smtp<T>(options: Options, operation: (transport: Transporter<SentMessageInfo, Options>, signal: AbortSignal) => Promise<T>) {
  const transport = nodemailer.createTransport({
    ...options, connectionTimeout: 7500, greetingTimeout: 7500, socketTimeout: timeout, dnsTimeout: 7500,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const controller = new AbortController();
    return await Promise.race([operation(transport, controller.signal), new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("SMTP timeout"));
      }, timeout);
    })]);
  } finally {
    clearTimeout(timer);
    transport.close();
  }
}

function smtpOptions({ host, port, secure, user, password }: Smtp): Options {
  return { host, port, secure, requireTLS: !secure, auth: user ? { user, pass: password() } : undefined };
}

const subject = "Kode masuk Blog Learn With Riko";
const testMessage = "Pesan uji kanal OTP Blog Learn With Riko.";

export async function sendOtp({ channel, target, code, purpose }: {
  channel: OtpChannel; target: string; code: string; purpose: "login";
}): Promise<{ ok: true } | { ok: false; reason: "unconfigured" | "delivery_failed" }> {
  try {
    const config = await otpDeliverySettings();
    if (!config.configured[channel]) {
      if (!config.sandbox) return { ok: false, reason: "unconfigured" };
      console.info("[Sandbox OTP]", { channel, code });
      return { ok: true };
    }
    const text = `Blog Learn With Riko: kode masuk Anda ${code}. Berlaku 5 menit. Jangan bagikan kode ini.`;
    let ok: boolean;
    if (channel === "email" && config.smtp) {
      const settings = config.smtp;
      await smtp(smtpOptions(settings), (transport, signal) => transport.sendMail({ from: settings.from, to: target, subject, text, signal }));
      ok = true;
    } else if (channel === "whatsapp" && config.whatsapp) {
      ok = await whatsapp[config.whatsapp.provider](config.whatsapp, target.replace(/^\+/, ""), text, code, purpose);
    } else ok = await telegram(config.telegram(), "sendMessage", { chat_id: target, text });
    return ok ? { ok } : { ok, reason: "delivery_failed" };
  } catch {
    return { ok: false, reason: "delivery_failed" };
  }
}

export async function testOtpDelivery(token: string | undefined, data: z.infer<typeof otpTestInput>) {
  const actor = await requireSession(token);
  if (!actor.isSuperAdmin) throw forbidden("settings:manage");
  if (!await reserveAttempt(limitKey("otp-admin-test", actor.id), 60_000, 5)) throw new AuthError(429, { error: "AUTH_LIMIT" });
  try {
    const config = await otpDeliverySettings();
    if (data.action === "verify-telegram" && config.configured.telegram) {
      return { ok: await telegram(config.telegram(), "getMe", {}) };
    }
    if (data.action === "send-telegram" && config.configured.telegram) {
      return { ok: await telegram(config.telegram(), "sendMessage", { chat_id: data.target, text: testMessage }) };
    }
    if (data.action === "send-whatsapp" && config.whatsapp) {
      return { ok: await whatsapp[config.whatsapp.provider](config.whatsapp, data.target, testMessage) };
    }
    if (data.action === "verify-smtp" && config.smtp) {
      return { ok: await smtp(smtpOptions(config.smtp), (transport) => transport.verify()) };
    }
    if (data.action === "send-email" && config.smtp) {
      const settings = config.smtp;
      await smtp(smtpOptions(settings), (transport, signal) => transport.sendMail({
        signal, from: settings.from, to: data.target, subject: testMessage, text: testMessage,
      }));
      return { ok: true };
    }
    if (data.action === "send-email" && config.sandbox) {
      const account = await nodemailer.createTestAccount();
      const message = await smtp({ ...account.smtp, auth: { user: account.user, pass: account.pass } },
        (transport, signal) => transport.sendMail({ signal, from: account.user, to: data.target, subject: testMessage, text: testMessage }));
      return { ok: true, preview: nodemailer.getTestMessageUrl(message) || undefined };
    }
  } catch {
    // Provider errors may contain configuration and recipients.
  }
  return { ok: false };
}
