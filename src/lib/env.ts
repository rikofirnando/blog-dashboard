import { z } from "zod";

export const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });
export const bootstrapEnv = z.object({
  SEED_ADMIN_EMAIL: z.email().max(254).transform((email) => email.toLowerCase()),
  APP_URL: z.url({ protocol: /^https?$/ }),
});
