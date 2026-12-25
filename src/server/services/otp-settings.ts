import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { dashboardNotifications, siteSettings } from "@/db/schema";
import type { otpSettingsInput } from "@/lib/otp-input";
import type { z } from "zod";
import { AuthError, forbidden } from "../auth/errors";
import { requireSession } from "../auth/session";
import { audit, type Database, type RequestDetails, type Transaction } from "./security";

const key = "auth.otpDelivery";
const sandboxAvailable = process.env.NODE_ENV !== "production";
type Input = z.infer<typeof otpSettingsInput>;
type Email = Omit<Extract<Input, { channel: "email" }>, "channel">;
type WhatsApp = Omit<Extract<Input, { channel: "whatsapp" }>, "channel">;
type Stored = { email?: Email; whatsapp?: WhatsApp; telegram?: string; sandbox?: boolean };

function secretKey() {
  const secret = process.env.SETTINGS_ENCRYPTION_KEY || process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("Invalid settings encryption key");
  return Buffer.from(hkdfSync("sha256", secret, key, "aes-256-gcm:v1", 32));
}

function seal(value: string, field: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  cipher.setAAD(Buffer.from(field));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

function open(value: string | undefined, field: string) {
  if (!value) return "";
  const data = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", secretKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(field));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

async function stored(db: Database | Transaction = getDb()): Promise<Stored> {
  const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key));
  return (row?.value ?? {}) as Stored;
}

function fallbackSmtp(): Email | undefined {
  if (!process.env.SMTP_URL || !process.env.SMTP_FROM) return;
  try {
    const url = new URL(process.env.SMTP_URL);
    const secure = url.protocol === "smtps:";
    if (secure || url.protocol === "smtp:") return {
      host: url.hostname, port: Number(url.port || (secure ? 465 : 587)), secure, from: process.env.SMTP_FROM,
      user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    };
  } catch { return; }
}

function legacyWebhook() {
  try {
    const url = new URL(process.env.AUTH_PHONE_OTP_WEBHOOK ?? "");
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { return; }
}

export async function otpDeliverySettings() {
  const previous = await stored();
  const smtp = previous.email?.host ? previous.email : fallbackSmtp();
  const webhook = legacyWebhook();
  const gateway = previous.whatsapp?.url ? previous.whatsapp : undefined;
  return {
    sandbox: sandboxAvailable && previous.sandbox === true,
    configured: { email: !!smtp, whatsapp: !!(gateway || webhook), telegram: !!previous.telegram },
    smtp: smtp && { ...smtp, password: () => previous.email?.host ? open(smtp.password, "smtp") : smtp.password },
    whatsapp: gateway ? { ...gateway, apiKey: () => open(gateway.apiKey, "whatsapp"), legacy: false }
      : webhook ? { url: webhook, provider: "webhook" as const, instance: "", apiKey: () => process.env.AUTH_PHONE_OTP_TOKEN ?? "", legacy: true } : undefined,
    telegram: () => open(previous.telegram, "telegram"),
  };
}

export async function otpSettingsView(token: string | undefined) {
  const actor = await requireSession(token);
  if (!actor.isSuperAdmin) throw forbidden("settings:manage");
  const previous = await stored();
  const { email, whatsapp, telegram } = previous;
  return {
    sandboxAvailable,
    sandbox: sandboxAvailable && previous.sandbox === true,
    configured: {
      email: Boolean(email?.host || fallbackSmtp()),
      whatsapp: Boolean(whatsapp?.url || legacyWebhook()),
      telegram: !!telegram,
    },
    smtp: email && { host: email.host, port: email.port, secure: email.secure, from: email.from, user: email.user, saved: !!email.password },
    whatsapp: whatsapp && { url: whatsapp.url, provider: whatsapp.provider, instance: whatsapp.instance, saved: !!whatsapp.apiKey },
    telegramSaved: !!telegram,
  };
}

export async function saveOtpSettings(token: string | undefined, input: Input, details: RequestDetails) {
  await getDb().transaction(async (tx) => {
    const actor = await requireSession(token, tx);
    if (!actor.isSuperAdmin) throw forbidden("settings:manage");
    await tx.execute(sql`select pg_advisory_xact_lock(18463, 13)`);
    const value = await stored(tx);
    if (input.channel === "email") {
      const { host, from, port, secure, user, password } = input;
      value.email = { host, from, port, secure, user, password: password ? seal(password, "smtp") : value.email?.password ?? "" };
    } else if (input.channel === "whatsapp") {
      const { url, provider, instance, apiKey } = input;
      value.whatsapp = { url, provider, instance, apiKey: apiKey ? seal(apiKey, "whatsapp") : value.whatsapp?.apiKey ?? "" };
    } else if (input.channel === "telegram") {
      if (input.token) value.telegram = seal(input.token, "telegram");
    } else {
      if (input.enabled && !sandboxAvailable) throw new AuthError(403, { error: "OTP_SANDBOX_DISABLED" });
      value.sandbox = input.enabled;
    }
    await tx.insert(siteSettings).values({ key, value, updatedBy: actor.id }).onConflictDoUpdate({
      target: siteSettings.key, set: { value, updatedAt: new Date(), updatedBy: actor.id },
    });
    await audit(tx, "settings.otp_delivery", details, actor.id, null, { channel: input.channel });
    await tx.insert(dashboardNotifications).values({ kind: "security", title: "Pengaturan kanal OTP diperbarui", rule: input.channel });
  });
}
