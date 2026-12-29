import { z } from "zod";
import { authPhone as phone, email, opaqueToken, suppliedPassword, telegramChatId, totpCode } from "./auth-input";
import { permissionCodes, rolePresets, type Permission } from "./permissions";

export const contribution = { Author: "Penulis / Author", Kontributor: "Kontributor Artikel", Editor: "Editor / Pengelola Konten" } as const;
export const approvalPresets = {
  Author: rolePresets.Author.filter((code) => code !== "post:publish"),
  Kontributor: rolePresets.Kontributor, Editor: rolePresets.Editor, Admin: rolePresets.Admin, Custom: [],
} satisfies Record<string, Permission[]>;
export const preset = z.enum(["Author", "Kontributor", "Editor", "Admin", "Custom"]);
export type CaptchaChallenge = { ticket: string; image?: string; siteKey?: string };
export const captchaInput = z.object({ ticket: z.base64url().max(512), answer: z.string().max(2048).default("") });
export const registrationPasswords = z.object({
  password: z.string().min(8).max(128).regex(/\p{L}/u).regex(/\d/),
  confirmPassword: z.string().max(128),
}).refine(({ password, confirmPassword }) => password === confirmPassword, { path: ["confirmPassword"] });
export const registrationInput = z.strictObject({
  firstName: z.string().trim().min(1).max(58), lastName: z.string().trim().min(1).max(58),
  email, phone, contribution: z.enum(["Author", "Kontributor", "Editor"]), reason: z.string().trim().min(4).max(1000),
  fingerprint: z.string().regex(/^[a-f\d]{64}$/), invite: opaqueToken.optional(), website: z.string().max(2048).default(""),
  captcha: captchaInput, telegramChatId: telegramChatId.optional(),
  ...registrationPasswords.shape,
}).refine(({ password, confirmPassword }) => password === confirmPassword, { path: ["confirmPassword"] });
const host = z.string().toLowerCase().regex(/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d-]{2,63}$/).max(253);
export const authPolicy = z.object({
  open: z.boolean().default(true), uniqueDeviceIp: z.boolean().default(true), disposable: z.boolean().default(true),
  blockedDomains: z.array(host).max(200).default([]), whitelist: z.boolean().default(false),
  allowedDomains: z.array(host).max(200).default([]), allowedEmails: z.array(email).max(200).default([]),
  captchaRequired: z.boolean().default(true), provider: z.enum(["builtin", "turnstile"]).default("builtin"),
  siteKey: z.string().trim().max(160).default(""), emailOtp: z.boolean().default(true), phoneOtp: z.boolean().default(true),
  authenticator: z.boolean().default(true), password: z.boolean().default(true), privilegedTotp: z.boolean().default(false),
});
export const authPolicyInput = authPolicy.extend({ secretKey: z.string().trim().max(250).optional() });
export type AuthPolicy = z.output<typeof authPolicy>;
export const adminRegistrationInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), id: z.uuid(), role: preset, permissions: z.array(z.enum(permissionCodes)).max(permissionCodes.length) }),
  z.object({ action: z.literal("reject"), id: z.uuid(), reason: z.string().trim().max(500).default("") }),
  z.object({ action: z.enum(["invite", "resend-invite", "cancel-invite"]), email }),
  z.object({ action: z.literal("policy"), policy: authPolicyInput }),
]);
export const otpInput = z.discriminatedUnion("method", [
  z.strictObject({ method: z.literal("emailOtp"), email, captcha: captchaInput, code: totpCode.optional() }),
  z.strictObject({ method: z.literal("phoneOtp"), phone, captcha: captchaInput, code: totpCode.optional() }),
  z.strictObject({ method: z.literal("telegramOtp"), email, captcha: captchaInput, code: totpCode.optional() }),
]);
export const authenticatorInput = z.strictObject({ identifier: email.or(phone), captcha: captchaInput, code: z.string().trim().max(64) });
export const modernPasswordInput = z.strictObject({ email, password: suppliedPassword, captcha: captchaInput.optional() });
export const recoveryCode = z.string().trim().toLowerCase().regex(/^[a-f\d]{8}-[a-f\d]{8}$/);
export const factorCode = totpCode.or(recoveryCode);
