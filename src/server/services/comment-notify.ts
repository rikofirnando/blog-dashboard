import nodemailer from "nodemailer";
import { and, eq } from "drizzle-orm";
import { getDb } from "../../db/client";
import { comments, posts } from "../../db/schema";
import { siteUrl } from "./public-blog";

export async function notifyPendingComment(id: string) {
  const { SMTP_URL, SMTP_FROM, COMMENT_NOTIFY_EMAIL, SEED_ADMIN_EMAIL } = process.env;
  const to = COMMENT_NOTIFY_EMAIL || SEED_ADMIN_EMAIL;
  if (!SMTP_URL || !SMTP_FROM || !to) return;
  const [entry] = await getDb().select({ title: posts.title }).from(comments).innerJoin(posts, eq(posts.id, comments.postId))
    .where(and(eq(comments.id, id), eq(comments.status, "pending")));
  if (!entry) return;
  const smtp = new URL(SMTP_URL);
  if (!["smtp:", "smtps:"].includes(smtp.protocol)) throw new Error("Invalid SMTP protocol");
  const mailer = nodemailer.createTransport({ host: smtp.hostname, port: Number(smtp.port || (smtp.protocol === "smtps:" ? 465 : 587)),
    secure: smtp.protocol === "smtps:", requireTLS: smtp.protocol === "smtp:",
    auth: smtp.username ? { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } : undefined,
    connectionTimeout: 5000, socketTimeout: 8000 });
  await mailer.sendMail({ from: SMTP_FROM, to, subject: "Komentar menunggu moderasi",
    text: "Artikel: " + entry.title + "\n" + siteUrl("/admin/comments") });
}
