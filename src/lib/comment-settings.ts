import { z } from "zod";

const blocklist = [
  "anjing", "anjir", "asu", "babi", "bangsat", "bajingan", "goblok", "tolol", "brengsek", "kampret",
  "kontol", "memek", "ngentot", "jancok", "pantek", "tai", "bokep", "ngewe", "pelacur",
  "fuck", "fucking", "fucker", "motherfucker", "shit", "bullshit", "bitch", "asshole", "cunt",
  "whore", "slut", "porn", "porno", "pornography", "xxx", "nigger", "nigga", "faggot", "kike", "chink",
  "judol", "togel", "gacor", "maxwin", "pragmaticplay", "slotbb", "pornoaksi", "pornografi",
  "mesum", "bugil", "ngentod", "pecun", "bencong", "jembut", "pussy", "blowjob", "hardcoreporn",
  "pornhub", "xvideos", "xnxx", "redtube", "xhamster", "youporn",
];
const phrases = [
  "judi online", "judi slot", "bandar judi", "slot online", "slot gacor", "situs slot", "link slot",
  "rtp slot", "deposit pulsa", "agen togel", "bonus deposit", "daftar slot", "bokep indo", "video panas",
  "bunuh semua orang", "dasar kafir", "gas the jews", "kill all people", "white power", "child porn", "sex chat",
  "online casino", "sports betting", "earn money fast", "click here to claim",
  "verify your wallet", "claim your prize", "verify your password", "konfirmasi akun anda",
  "video bokep", "konten dewasa", "live sex", "sex tape", "adult video", "free porn", "escort service",
  "bonus slot", "slot deposit", "togel online", "taruhan bola", "casino bonus", "casino online", "betting site",
  "verifikasi kata sandi", "klaim hadiah", "pinjaman tanpa syarat",
];
const disposable = [
  "10minutemail.com", "dispostable.com", "fakeinbox.com", "getnada.com", "grr.la", "guerrillamail.com",
  "guerrillamail.net", "guerrillamailblock.com", "maildrop.cc", "mailinator.com", "mailnesia.com",
  "mohmal.com", "sharklasers.com", "spam4.me", "temp-mail.org", "tempmail.com", "tempinbox.com",
  "throwawaymail.com", "trashmail.com", "yopmail.com", "yopmail.fr",
];
export const moderationMode = z.enum(["manual", "auto", "trusted", "closed"]);
export const commentCooldown = z.number().int().min(0).max(3600);
const settingFields = z.object({
  mode: moderationMode,
  requireEmail: z.boolean(),
  allowAnonymous: z.boolean(),
  nestedReplies: z.boolean(),
  maxDepth: z.number().int().min(1).max(5),
  closeAfterDays: z.number().int().min(0).max(36500),
  cooldownSeconds: commentCooldown,
  hourlyLimit: z.number().int().min(1).max(100),
  duplicateSeconds: commentCooldown,
  antiBot: z.boolean(),
  linkPolicy: z.enum(["reject", "moderate", "limit", "allow"]),
  maxLinks: z.number().int().min(0).max(50),
  minLength: z.number().int().min(1).max(2000),
  maxLength: z.number().int().min(1).max(2000),
  blockCaps: z.boolean(),
  filterAction: z.enum(["reject", "moderate"]),
  words: z.array(z.string().trim().min(1).max(80)).max(300),
  domains: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+$/).max(253)).max(100),
});

export const commentPreferences = settingFields.refine(({ minLength, maxLength }) => minLength <= maxLength, { path: ["maxLength"] });
export const commentPreferenceUpdate = settingFields.partial().extend({ action: z.literal("settings") });
export type CommentSettings = z.infer<typeof commentPreferences>;
export const defaultCommentSettings = commentPreferences.parse({
  mode: "manual", requireEmail: false, allowAnonymous: true, nestedReplies: true,
  maxDepth: 3, closeAfterDays: 0, cooldownSeconds: 30, hourlyLimit: 5,
  duplicateSeconds: 30, antiBot: true, linkPolicy: "limit", maxLinks: 2,
  minLength: 3, maxLength: 1000, blockCaps: false, filterAction: "reject",
  words: [...blocklist, ...phrases], domains: disposable,
});
