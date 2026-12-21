import nodemailer from "nodemailer";

export function smtpReady() { return Boolean(process.env.SMTP_URL && process.env.SMTP_FROM); }

export async function sendEmail(to: string, subject: string, text: string, headers?: Record<string, string>) {
  const url = new URL(process.env.SMTP_URL!);
  const secure = url.protocol === "smtps:";
  if (!secure && url.protocol !== "smtp:") throw new Error("Invalid SMTP configuration");
  const mailer = nodemailer.createTransport({
    host: url.hostname, port: Number(url.port || (secure ? 465 : 587)), secure, requireTLS: !secure,
    auth: url.username ? { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
  });
  await mailer.sendMail({ from: process.env.SMTP_FROM, to, subject, text, ...(headers && { headers }) });
}
