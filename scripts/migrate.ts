import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createPool } from "../src/db/client";

async function main() {
  const pool = createPool(0);
  try {
    const client = await pool.connect();
    try {
      // The lock and migration use the same session. Closing it releases the lock.
      await client.query("SELECT pg_advisory_lock(18463, 1)");
      await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
      console.log("Migrasi selesai.");
    } finally {
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Migrasi database gagal.");
  process.exitCode = 1;
});
