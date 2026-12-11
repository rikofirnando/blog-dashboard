import { randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { getDb } from "@/db/client";
import { siteSettings, userPermissions } from "@/db/schema";
import { authPolicy, type captchaInput } from "@/lib/modern-auth";
import type { z } from "zod";
import { newToken, openTotp, privateDigest, sealTotp } from "../auth/crypto";
import { verifyTurnstile } from "../auth/better-auth";
import { AuthError } from "../auth/errors";
import { reserveAttempt } from "./rate-limit";
import type { Database, RequestDetails, Transaction } from "./security";

export const policyKey = "auth.policy";

export async function readAuthPolicy(db: Database | Transaction = getDb()) {
  const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, policyKey));
  const value = row?.value as { secret?: string } | undefined;
  return { policy: authPolicy.parse(value ?? {}), secret: value?.secret };
}

export type Challenge = { ticket: string; image?: string; siteKey?: string };

const segments = ["M1 1h14", "M16 2v13", "M16 17v13", "M1 31h14", "M0 17v13", "M0 2v13", "M1 16h14"];
const numerals = ["012345", "12", "01643", "01623", "5612", "05623", "054326", "012", "0123456", "015623"];

export async function issueAuthChallenge(details: RequestDetails): Promise<Challenge> {
  if (!await reserveAttempt(privateDigest("auth-challenges:" + details.ipHash), 60_000, 45)) {
    throw new AuthError(429, { error: "AUTH_LIMIT" });
  }
  const { policy } = await readAuthPolicy();
  const answer = String(randomInt(100_000, 1_000_000));
  const ticket = sealTotp(JSON.stringify({ answer, issued: Date.now(), nonce: newToken() }), "auth-captcha:" + details.ipHash);
  if (!policy.captchaRequired) return { ticket };
  if (policy.provider === "turnstile") return { ticket, siteKey: policy.siteKey };

  const digits = [...answer].map((digit, i) => {
    const x = 16 + 30 * i;
    const strokes = [...numerals[Number(digit)]].map((segment) => segments[Number(segment)]).join(" ");
    return `<path d="${strokes}" transform="translate(${x} ${randomInt(10, 19)}) rotate(${randomInt(-19, 20)} 8 16)"/>`;
  }).join("");
  const noise = Array.from({ length: 18 }, () => `<path d="M ${randomInt(200)} ${randomInt(60)} l ${randomInt(-65, 66)} ${randomInt(-30, 31)}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#eaf3fa"/><g fill="none" stroke="#173952" stroke-width="3" stroke-linecap="round">${digits}</g><g stroke="#537998" opacity=".54">${noise}</g></svg>`;
  const image = await sharp(Buffer.from(svg)).png().toBuffer();
  return { ticket, image: "data:image/png;base64," + image.toString("base64") };
}

export async function verifyAuthChallenge(
  input: z.output<typeof captchaInput> | undefined, details: RequestDetails,
  config: Awaited<ReturnType<typeof readAuthPolicy>>, registration = false,
) {
  if (!config.policy.captchaRequired && !registration) return;
  const denied = () => new AuthError(422, { error: "CAPTCHA_FAILED" });
  if (!input) throw denied();
  let issued: number;
  let answer: string;
  try {
    ({ issued, answer } = JSON.parse(openTotp(input.ticket, "auth-captcha:" + details.ipHash)));
  } catch { throw denied(); }
  const elapsed = Date.now() - issued;
  if (elapsed < (registration ? 3000 : 0) || elapsed > 10 * 60_000) throw denied();
  if (!await reserveAttempt(privateDigest("auth-captcha:" + input.ticket), 10 * 60_000, 1)) throw denied();
  if (!config.policy.captchaRequired) return;
  if (config.policy.provider === "turnstile") {
    if (!config.secret) throw denied();
    try {
      if (await verifyTurnstile(input.answer, openTotp(config.secret, policyKey))) return;
    } catch { throw denied(); }
    throw denied();
  }
  if (!/^\d{6}$/.test(input.answer) || !timingSafeEqual(Buffer.from(answer), Buffer.from(input.answer))) throw denied();
}

export async function requiresAuthenticator(
  db: Database | Transaction, user: { id: string; isSuperAdmin: boolean; requireTotp: boolean },
  policy: z.output<typeof authPolicy>,
) {
  if (user.isSuperAdmin || user.requireTotp) return true;
  if (!policy.privilegedTotp) return false;
  const [eligible] = await db.select({ userId: userPermissions.userId }).from(userPermissions).where(and(
    eq(userPermissions.userId, user.id), inArray(userPermissions.permission, ["post:update:any", "settings:manage", "user:manage"]),
  )).limit(1);
  return !!eligible;
}
