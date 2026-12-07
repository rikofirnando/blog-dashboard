import { getDb, getPool } from "../src/db/client";
import { bootstrapEnv } from "../src/lib/env";
import { bootstrapAdmin } from "../src/server/services/bootstrap-admin";

async function main() {
  const env = bootstrapEnv.safeParse(process.env);
  if (!env.success) throw new Error("Konfigurasi seed tidak valid");
  const pool = getPool();
  try {
    const token = await bootstrapAdmin(getDb(), env.data.SEED_ADMIN_EMAIL);
    if (token) {
      const url = new URL("/admin/invite", env.data.APP_URL);
      url.searchParams.set("token", token);
      console.log(`Undangan Super Admin (72 jam): ${url.href}`);
    } else {
      console.log("Katalog izin siap. Super Admin sudah ada.");
    }
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Seed gagal. Periksa konfigurasi, migrasi, dan apakah email sudah dipakai.");
  process.exitCode = 1;
});
