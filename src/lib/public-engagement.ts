import { z } from "zod";

export const reactionOptions = {
  like: ["👍", "Suka", "Like"], love: ["❤️", "Cinta", "Love"],
  strong: ["💪", "Mantap", "Strong"], clapping: ["👏", "Tepuk tangan", "Clapping"],
  salute: ["🫡", "Salut", "Salute"], okay: ["👌", "Sip", "Okay"],
} as const;

export const fingerprintInput = z.string().regex(/^[a-f0-9]{64}$/);
const visitorInput = z.object({ post: z.uuid(), fingerprint: fingerprintInput });
export const engagementInput = z.discriminatedUnion("action", [
  visitorInput.extend({ action: z.literal("view") }),
  visitorInput.extend({ action: z.literal("react"), reaction: z.enum(Object.keys(reactionOptions) as [keyof typeof reactionOptions, ...(keyof typeof reactionOptions)[]]).nullable() }),
]);

export const jakartaDay = (now: Date) => new Date(+now + 7 * 3600_000).toISOString().slice(0, 10);
