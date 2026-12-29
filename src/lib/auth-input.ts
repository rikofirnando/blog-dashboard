import { z } from "zod";
import { mediaUrl } from "./media-path";
import { permissionCodes } from "./permissions";

export const userId = z.uuid();
export const email = z.email().max(254).transform((value) => value.toLowerCase());
export const telegramChatId = z.string().trim().regex(/^[1-9]\d{0,19}$/);
export const authPhone = z.string().max(32).trim()
  .transform((value) => value.replace(/[\s().-]/g, "").replace(/^0/, "+62").replace(/^(?!\+)/, "+"))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/));
export const password = z.string().min(12).max(128);
export const suppliedPassword = z.string().min(1).max(128);
export const opaqueToken = z.base64url().length(43);
export const totpCode = z.string().regex(/^\d{6}$/);
export const redeemToken = z.strictObject({ token: opaqueToken, password });
const grants = z.array(z.enum(permissionCodes)).max(permissionCodes.length)
  .transform((values) => [...new Set(values)]);
const name = z.string().trim().min(1).max(120);

const userPolicy = {
  requireTotp: z.boolean().optional(), sessionLimit: z.number().int().min(1).max(50).nullable().optional(),
};
export const createUserInput = z.union([
  z.object({ name, email, permissions: grants, superAdmin: z.boolean().optional(), ...userPolicy }),
  z.object({ dummy: z.literal(true), name, permissions: grants, ...userPolicy }),
]);
export const mutateUserInput = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"), name: name.optional(), active: z.boolean().optional(),
    superAdmin: z.boolean().optional(), permissions: grants.optional(), authPhone: authPhone.nullable().optional(), telegramChatId: telegramChatId.nullable().optional(), ...userPolicy,
  }),
  z.object({ action: z.enum(["reset-password", "resend-invite", "cancel-invite", "reset-2fa", "delete-dummy", "simulate-dummy", "reset-sessions", "delete-account"]) }),
]);
const linkedin = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /^(?:[a-z0-9-]+\.)?linkedin\.com$/i.test(url.hostname)
      && /^\/in\/[^/]+\/?$/.test(url.pathname) && !url.username && !url.password && !url.port;
  } catch { return false; }
});
const profilePhotoUrl = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  if (value.startsWith("/uploads/")) return !!mediaUrl(value.slice(9)) && /\.(?:jpe?g|png|gif|webp|avif)$/i.test(value);
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port;
  } catch { return false; }
}).transform((value) => !value || value.startsWith("/") ? value : new URL(value).href);
export const profilePhoto = profilePhotoUrl.or(z.string().max(100_000).regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/));
export const profilePhotoMaxBytes = 2 * 1024 * 1024;
const profileSocialUrl = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
});

export const profileArticleQuery = z.object({
  status: z.enum(["published", "scheduled", "draft", "archived"]).default("published"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const profileInput = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"), name, bio: z.string().trim().max(500).optional(),
    linkedin: linkedin.optional(), avatarUrl: profilePhotoUrl.optional(), socialUrl: profileSocialUrl.optional(),
    phone: z.string().trim().max(30).regex(/^[+0-9 ()-]*$/).optional(),
    instagram: profileSocialUrl.optional(), twitter: profileSocialUrl.optional(), website: profileSocialUrl.optional(),
    photo: z.base64().max(Math.ceil(profilePhotoMaxBytes / 3) * 4).optional(),
    skills: z.array(z.string().trim().min(1).max(40)).max(20).transform((values) => [...new Set(values)]).optional(),
  }),
  z.object({ action: z.literal("password"), currentPassword: suppliedPassword.optional(), password }),
  z.object({ action: z.literal("start-2fa"), currentPassword: suppliedPassword.optional() }),
  z.object({ action: z.literal("confirm-2fa"), challenge: opaqueToken, code: totpCode }),
  z.object({ action: z.literal("recovery-codes"), code: totpCode }),
  z.object({ action: z.literal("disable-2fa"), currentPassword: suppliedPassword, code: totpCode }),
  z.object({ action: z.literal("revoke-session"), id: userId }),
]);
