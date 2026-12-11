import { eq, sql } from "drizzle-orm";
import nodemailer from "nodemailer";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { publicSubmissions, registrationRequests, siteSettings } from "@/db/schema";
import { bannerSlots, readAdPositions, type deliverySettingsInput } from "@/lib/public-submissions";
import { openTotp, sealTotp } from "../auth/crypto";
import { AuthError } from "../auth/errors";
import { requirePermission } from "../auth/session";
import { audit, type Database, type RequestDetails, type Transaction } from "./security";

const key = "submission.delivery";
type Settings = Omit<z.infer<typeof deliverySettingsInput>, "clearTelegram" | "clearWhatsApp">;
export const channels = ["email", "telegram", "whatsapp"] as const;
type Channel = typeof channels[number];

async function readSettings(db: Database | Transaction = getDb()) {
  const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key));
  return (row?.value ?? {}) as Partial<Settings>;
}

export async function submissionDeliverySettings() {
  const { telegramToken, whatsappToken, ...settings } = await readSettings();
  return { ...settings, telegramConfigured: !!telegramToken, whatsappConfigured: !!whatsappToken };
}

export async function saveSubmissionDelivery(token: string | undefined, data: z.infer<typeof deliverySettingsInput>, details: RequestDetails) {
  const { clearTelegram, clearWhatsApp, telegramToken, whatsappToken, ...values } = data;
  await getDb().transaction(async (tx) => {
    const actor = await requirePermission("settings:manage", token, tx);
    await tx.execute(sql`select pg_advisory_xact_lock(18463, 12)`);
    const previous = await readSettings(tx);
    const value = {
      ...values,
      telegramToken: clearTelegram ? "" : telegramToken ? sealTotp(telegramToken, key + ".telegram") : previous.telegramToken ?? "",
      whatsappToken: clearWhatsApp ? "" : whatsappToken ? sealTotp(whatsappToken, key + ".whatsapp") : previous.whatsappToken ?? "",
    };
    await tx.insert(siteSettings).values({ key, value }).onConflictDoUpdate({
      target: siteSettings.key, set: { value, updatedAt: new Date() },
    });
    await audit(tx, "settings.submission_delivery", details, actor.id);
  });
}

function smtpReady() { return Boolean(process.env.SMTP_URL && process.env.SMTP_FROM); }

async function sendEmail(to: string, subject: string, text: string) {
  const url = new URL(process.env.SMTP_URL!);
  const secure = url.protocol === "smtps:";
  if (!secure && url.protocol !== "smtp:") throw new Error("Invalid SMTP configuration");
  const mailer = nodemailer.createTransport({
    host: url.hostname, port: Number(url.port || (secure ? 465 : 587)), secure, requireTLS: !secure,
    auth: url.username ? { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
  });
  await mailer.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
}

async function sendJson(url: string, body: object, token?: string) {
  const response = await fetch(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error(`Delivery provider returned ${response.status}`);
}

function sendWhatsApp(config: Partial<Settings>, to: string, message: object) {
  return sendJson(`https://graph.facebook.com/v23.0/${config.whatsappSender}/messages`,
    { messaging_product: "whatsapp", to, ...message }, openTotp(config.whatsappToken!, key + ".whatsapp"));
}

export async function deliveryChannels(db: Transaction) {
  const s = await readSettings(db);
  const supported: Channel[] = [];
  if (smtpReady() && (s.email || process.env.SEED_ADMIN_EMAIL)) supported.push("email");
  if (s.telegramChat && s.telegramToken) supported.push("telegram");
  if (s.whatsappPhone && s.whatsappSender && s.whatsappToken && s.whatsappTemplate) supported.push("whatsapp");
  return supported;
}

export async function notifySubmission(id: string, channel: Channel) {
  const db = getDb();
  const [[entry], s] = await Promise.all([
    db.select({ kind: publicSubmissions.kind, positions: publicSubmissions.positions, category: publicSubmissions.category }).from(publicSubmissions).where(eq(publicSubmissions.id, id)),
    readSettings(db),
  ]);
  if (!entry) return;
  const slots = entry.kind === "ad_request" ? readAdPositions(entry.positions, entry.category).map((slot) => bannerSlots[slot][0]) : [];
  const subject = entry.kind === "feedback" ? "Feedback blog baru" : "Pengajuan kerja sama iklan baru";
  const headline = slots.length ? subject + " · " + slots.join(", ") : subject;
  const link = new URL((entry.kind === "feedback" ? "/admin/feedback" : "/admin/ads") + "?focus=" + id + "#submission-" + id, process.env.APP_URL).href;
  if (channel === "email" && smtpReady() && (s.email || process.env.SEED_ADMIN_EMAIL)) {
    await sendEmail(s.email || process.env.SEED_ADMIN_EMAIL!, headline, link);
  }
  if (channel === "telegram" && s.telegramChat && s.telegramToken) {
    const token = openTotp(s.telegramToken, key + ".telegram");
    await sendJson(`https://api.telegram.org/bot${token}/sendMessage`, { chat_id: s.telegramChat, text: headline + "\n" + link });
  }
  if (channel === "whatsapp" && s.whatsappPhone && s.whatsappSender && s.whatsappToken && s.whatsappTemplate) {
    await sendWhatsApp(s, s.whatsappPhone, { type: "template", template: {
      name: s.whatsappTemplate, language: { code: "id" },
      components: [{ type: "body", parameters: [{ type: "text", text: link }] }],
    } });
  }
}

const replySubject = (entry: typeof publicSubmissions.$inferSelect) =>
  entry.kind === "feedback" ? "Balasan feedback Blog Dashboard" : "Kerja sama iklan Blog Dashboard";

export function manualSubmissionReply(entry: typeof publicSubmissions.$inferSelect, channel: "email" | "whatsapp", body: string) {
  if (channel === "email") {
    return { delivery: "manual" as const, href: `mailto:${encodeURIComponent(entry.email)}?subject=${encodeURIComponent(replySubject(entry))}&body=${encodeURIComponent(body)}` };
  }
  if (!entry.phone) throw new AuthError(422, { error: "PHONE_REQUIRED" });
  return { delivery: "manual" as const, href: `https://wa.me/${entry.phone}?text=${encodeURIComponent(body)}` };
}

export async function deliverSubmissionReply(entry: typeof publicSubmissions.$inferSelect, channel: "email" | "whatsapp", body: string) {
  const manual = manualSubmissionReply(entry, channel, body);
  if (channel === "email") {
    if (smtpReady()) {
      try { await sendEmail(entry.email, replySubject(entry), body); return { delivery: "sent" as const }; }
      catch { console.error("Pengiriman balasan email gagal."); }
    }
    return manual;
  }
  if (!entry.phone) throw new AuthError(422, { error: "PHONE_REQUIRED" });
  const s = await readSettings();
  if (s.whatsappSender && s.whatsappToken) {
    try {
      await sendWhatsApp(s, entry.phone, { type: "text", text: { body } });
      return { delivery: "sent" as const };
    } catch { console.error("Pengiriman balasan WhatsApp gagal."); }
  }
  return manual;
}

export async function notifyRegistration(id: string, channel: Channel, approved = false) {
  const [[entry], config] = await Promise.all([
    getDb().select({ status: registrationRequests.status, email: registrationRequests.email, phone: registrationRequests.phone })
      .from(registrationRequests).where(eq(registrationRequests.id, id)), readSettings(),
  ]);
  if (!entry || (approved && entry.status !== "approved")) return;
  const subject = approved ? "Pendaftaran Blog Dashboard disetujui" : "Permintaan pendaftaran Blog Dashboard";
  const link = new URL(approved ? "/login" : "/admin/users?tab=approval", process.env.APP_URL).href;
  if (channel === "email" && smtpReady()) {
    const recipient = approved ? entry.email : config.email || process.env.SEED_ADMIN_EMAIL;
    if (recipient) await sendEmail(recipient, subject, subject + "\n" + link);
  }
  if (!approved && channel === "telegram" && config.telegramChat && config.telegramToken) {
    const token = openTotp(config.telegramToken, key + ".telegram");
    await sendJson(`https://api.telegram.org/bot${token}/sendMessage`, { chat_id: config.telegramChat, text: subject + "\n" + link });
  }
  const recipient = approved ? entry.phone : config.whatsappPhone;
  const template = approved ? process.env.AUTH_WHATSAPP_APPROVAL_TEMPLATE : config.whatsappTemplate;
  if (channel === "whatsapp" && recipient && template && config.whatsappSender && config.whatsappToken) {
    await sendWhatsApp(config, recipient.replace(/^\+/, ""), { type: "template", template: {
      name: template, language: { code: "id" },
      components: [{ type: "body", parameters: [{ type: "text", text: link }] }],
    } });
  }
}
