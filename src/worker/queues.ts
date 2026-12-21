import { sql } from "drizzle-orm";
import { fromDrizzle, PgBoss } from "pg-boss";
import { databaseUrl } from "../lib/env";
import type { Transaction } from "../server/services/security";

export const jobNames = {
  media: "media.process",
  remove: "media.remove",
  publish: "post.publish",
  invalidate: "public.invalidate",
  submissionNotify: "submission.notify",
  registrationNotify: "registration.notify",
  commentMail: "comment.notify",
  notion: "notion.import",
  scheduler: "scheduler.execute",
  schedulerSweep: "scheduler.sweep",
  newsletter: "newsletter.daily",
} as const;

export async function prepareQueues(boss: PgBoss) {
  for (const name of Object.values(jobNames)) {
    await boss.createQueue(name, { retryLimit: 3, retryDelay: 10, retryBackoff: true, expireInSeconds: name === jobNames.notion ? 3600 : 600 });
  }
}

let client: Promise<PgBoss> | undefined;

async function producer() {
  const boss = new PgBoss({
    connectionString: databaseUrl.parse(process.env.DATABASE_URL),
    supervise: false, schedule: false,
  });
  boss.on("error", () => console.error("Koneksi antrean tidak tersedia."));
  try {
    await boss.start();
    await prepareQueues(boss);
    return boss;
  } catch (error) {
    await boss.stop().catch(() => {});
    throw error;
  }
}

export async function enqueue(
  tx: Transaction, name: typeof jobNames[keyof typeof jobNames], data: object, startAfter?: Date,
) {
  client ??= producer().catch((error) => { client = undefined; throw error; });
  const boss = await client;
  const job = await boss.send(name, data, { db: fromDrizzle(tx, sql), startAfter });
  if (!job) throw new Error("Job was not enqueued");
}

export async function stopJobClient() {
  const current = client;
  client = undefined;
  if (current) await (await current).stop();
}
