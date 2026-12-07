import { z } from "zod";

export const backupStatus = z.object({
  status: z.enum(["ok", "failed"]),
  finishedAt: z.iso.datetime(),
  durationSeconds: z.number().int().nonnegative(),
  offsiteConfigured: z.boolean(),
});
