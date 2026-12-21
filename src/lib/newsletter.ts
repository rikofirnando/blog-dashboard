import { z } from "zod";

export const subscriptionInput = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  website: z.literal("").optional(),
});

export const newsletterLink = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
