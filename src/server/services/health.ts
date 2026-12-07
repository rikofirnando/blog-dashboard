import { statfs } from "node:fs/promises";
import { getPool } from "../../db/client";

async function isDbHealthy() {
  try {
    await getPool().query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

async function checkWorker() {
  const url = process.env.WORKER_HEALTH_URL;
  if (!url) return "disabled";
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });
    return response.ok ? "ok" : "down";
  } catch {
    return "down";
  }
}

async function checkDisk() {
  try {
    const disk = await statfs(process.env.UPLOADS_DIR ?? process.cwd());
    return disk.bavail > 0 ? "ok" : "down";
  } catch {
    return "down";
  }
}

export async function getHealth() {
  const [databaseReady, worker, disk] = await Promise.all([
    isDbHealthy(), checkWorker(), checkDisk(),
  ]);
  const db = databaseReady ? "ok" : "down";
  const status = databaseReady && worker !== "down" && disk === "ok" ? "ok" : "degraded";
  return { status, db, worker, disk };
}
