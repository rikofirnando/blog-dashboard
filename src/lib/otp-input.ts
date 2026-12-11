import { z } from "zod";
import { authPhone, email, telegramChatId } from "./auth-input";

export const otpChannel = z.enum(["email", "whatsapp", "telegram"]);
export const otpStatusInput = z.strictObject({ channel: otpChannel });
export type OtpChannel = z.infer<typeof otpChannel>;

export const internationalPhone = authPhone.transform((value) => value.slice(1));
export const gatewayUrl = z.url({ protocol: /^https?$/ }).max(2048).refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password && !url.hash && !url.search;
});
const optionalEmail = email.or(z.literal(""));
const token = z.string().max(2048).regex(/^[\x21-\x7e]*$/);

export const otpSettingsInput = z.discriminatedUnion("channel", [
  z.object({ channel: z.literal("email"), host: z.string().trim().max(253).regex(/^[\w.-]*$/),
    port: z.coerce.number().int().min(1).max(65535), secure: z.boolean(), from: optionalEmail,
    user: z.string().trim().max(254), password: z.string().max(2048) })
    .refine((value) => Boolean(value.host) === Boolean(value.from)),
  z.object({ channel: z.literal("whatsapp"), provider: z.enum(["waha", "evolution", "webhook"]),
    url: gatewayUrl.or(z.literal("")), instance: z.string().trim().regex(/^[\w.-]{0,100}$/), apiKey: token })
    .refine((value) => !value.url || value.provider === "webhook" || Boolean(value.instance)),
  z.object({ channel: z.literal("telegram"), token: z.string().trim().regex(/^(?:|\d{5,20}:[\w-]{20,100})$/) }),
  z.object({ channel: z.literal("sandbox"), enabled: z.boolean() }),
]);

export const otpTestInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("verify-smtp") }),
  z.object({ action: z.literal("send-email"), target: email }),
  z.object({ action: z.literal("send-whatsapp"), target: internationalPhone }),
  z.object({ action: z.literal("verify-telegram") }),
  z.object({ action: z.literal("send-telegram"), target: telegramChatId }),
]);
