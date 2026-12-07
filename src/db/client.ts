import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databaseUrl } from "../lib/env";
import * as schema from "./schema";

export function createPool(queryTimeout = 3000) {
  const pool = new Pool({
    connectionString: databaseUrl.parse(process.env.DATABASE_URL),
    connectionTimeoutMillis: 3000,
    query_timeout: queryTimeout,
  });
  pool.on("error", () => console.error("Koneksi database terputus."));
  return pool;
}

let pool: Pool | undefined;

export function getPool() {
  pool ??= createPool();
  return pool;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}

export async function closePool() {
  const current = pool;
  pool = undefined;
  await current?.end();
}
