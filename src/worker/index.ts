import { createServer } from "node:http";
import { PgBoss } from "pg-boss";
import { lt, sql } from "drizzle-orm";
import { otpChallenges } from "../db/schema";
import { createPool, getDb } from "../db/client";
import { databaseUrl } from "../lib/env";
import { emptyExpiredTrash, publishDuePosts } from "../server/services/posts";
import { purgeNotionUploads } from "../server/services/notion-import";
import { sweepTus } from "../server/services/tus-uploads";
import { registerJobs } from "./jobs";
import { prepareStorage } from "./storage";

async function main() {
  const connectionString = databaseUrl.parse(process.env.DATABASE_URL);
  const boss = new PgBoss(connectionString);
  const pool = createPool();
  boss.on("error", () => console.error("pg-boss melaporkan error."));
  await prepareStorage();
  await boss.start();
  await registerJobs(boss);

  let maintenance: Promise<void> | undefined;
  function maintain() {
    if (maintenance) return;
    maintenance = Promise.allSettled([publishDuePosts(), emptyExpiredTrash(), sweepTus(), purgeNotionUploads(),
      getDb().delete(otpChallenges).where(lt(otpChallenges.expiresAt, sql`now() - interval '1 day'`))])
      .then((results) => {
        if (results.some((result) => result.status === "rejected")) console.error("Pekerjaan pemeliharaan belum selesai.");
      }).finally(() => { maintenance = undefined; });
  }
  maintain();
  const timer = setInterval(maintain, 60_000);

  const server = createServer(async (request, response) => {
    if (request.method !== "GET" || request.url !== "/health") {
      response.writeHead(404).end();
      return;
    }
    try {
      await pool.query("SELECT 1");
      response.writeHead(200).end();
    } catch {
      response.writeHead(503).end();
    }
  });

  server.on("error", () => {
    console.error("Server health worker gagal.");
    process.exit(1);
  });
  server.listen(Number(process.env.WORKER_HEALTH_PORT ?? 3001), "0.0.0.0");

  async function stop() {
    server.close();
    clearInterval(timer);
    await maintenance;
    await Promise.all([boss.stop(), pool.end()]);
  }

  const shutdown = () => {
    void stop().catch(() => { process.exitCode = 1; });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

main().catch(() => {
  console.error("Worker gagal dimulai.");
  process.exit(1);
});
