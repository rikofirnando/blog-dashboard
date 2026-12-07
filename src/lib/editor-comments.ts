import { z } from "zod";

export const annotationLimit = 2000;
export const commentReactions = ["👍", "❤️", "🎉", "👀"] as const;
export const commentAuthor = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(255),
  avatar: z.string().max(2048).refine((value) => /^https:\/\/|^\/uploads\//.test(value)).nullable(),
});
const message = z.object({
  author: commentAuthor,
  createdAt: z.iso.datetime(),
  text: z.string().trim().min(1).max(annotationLimit),
});
export const commentThread = message.extend({
  author: commentAuthor.nullable(),
  createdAt: z.iso.datetime().nullable(),
  id: z.uuid(),
  resolved: z.boolean(),
  replies: z.array(message.extend({ id: z.uuid() })).max(50),
  reactions: z.array(z.object({ user: z.uuid(), emoji: z.enum(commentReactions) })).max(100),
});
export type CommentAuthor = z.infer<typeof commentAuthor>;
export type CommentThread = z.infer<typeof commentThread>;

export function parseCommentThread(value: string | null) {
  try { return commentThread.safeParse(JSON.parse(value ?? "null")).data ?? null; }
  catch { return null; }
}
