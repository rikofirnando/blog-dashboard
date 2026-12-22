import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "../../src/db/client";
import { permissionCatalog } from "../../src/lib/permissions";
import { bootstrapAdmin } from "../../src/server/services/bootstrap-admin";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("Fondasi PostgreSQL 16", () => {
  beforeAll(() => vi.stubEnv("DATABASE_URL", testDatabaseUrl));
  afterAll(async () => {
    await getPool().end();
    vi.unstubAllEnvs();
  });

  it("menyediakan seluruh tabel dan ekstensi §4", async () => {
    const pool = getPool();
    const { rows: [server] } = await pool.query("SHOW server_version_num");
    expect(Number(server.server_version_num)).toBeGreaterThanOrEqual(160000);
    expect(Number(server.server_version_num)).toBeLessThan(170000);
    const { rows: tables } = await pool.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    expect(tables.map(({ tablename }) => tablename)).toEqual([
      "ad_banner_stats", "article_reactions", "article_visits", "audit_logs", "auth_challenges", "auth_rate_limits", "auth_tokens",
      "better_auth_accounts", "better_auth_sessions", "better_auth_two_factors", "better_auth_verifications",
      "categories", "comment_likes", "comments", "dashboard_notification_reads", "dashboard_notifications", "download_items", "import_jobs", "interview_questions", "media", "newsletter_subscribers",
      "otp_challenges", "permissions", "post_media", "post_redirects", "post_revisions", "post_tags", "posts", "practice_cart_items", "practice_orders",
      "practice_products", "practice_rate_limits", "practice_seed_inventory", "practice_sessions", "practice_settings",
      "practice_users", "practice_workspaces", "public_submissions",
      "registration_invites", "registration_requests", "scheduler_rules", "scheduler_tasks",
      "series", "sessions", "site_settings", "submission_replies", "tags", "user_permissions", "users",
    ]);
    const { rows: extensions } = await pool.query("SELECT extname FROM pg_extension");
    expect(extensions.map(({ extname }) => extname)).toEqual(
      expect.arrayContaining(["pgcrypto", "unaccent", "pg_trgm", "citext"]),
    );
  });

  it("mengindeks artikel ID/EN dan menyegarkan indeks saat tag berubah", async () => {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const { rows: [post] } = await client.query(`
        INSERT INTO posts (title, permalink, content_json, content_html, updated_at)
        VALUES ('Café', 'foundation-search-test',
          '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"menulis"}]}]}',
          '<p>menulis</p>', '2000-01-01')
        RETURNING id, search_vector
      `);
      expect(post.search_vector).toContain("'cafe':1A");
      expect(post.search_vector).toMatch(/'menulis':\d+C/);
      const { rows: [tag] } = await client.query(
        "INSERT INTO tags (name, slug) VALUES ('Sérver', 'foundation-test') RETURNING id",
      );
      await client.query("INSERT INTO post_tags VALUES ($1, $2)", [post.id, tag.id]);
      const { rows: [tagged] } = await client.query(
        "SELECT search_vector, updated_at FROM posts WHERE id = $1", [post.id],
      );
      expect(tagged.search_vector).toMatch(/'server':\d+B/);
      expect(tagged.updated_at.getUTCFullYear()).toBeGreaterThan(2000);

      const { rows: [english] } = await client.query(
        "UPDATE posts SET title = 'Running', language = 'en' WHERE id = $1 RETURNING search_vector",
        [post.id],
      );
      expect(english.search_vector).toContain("'run':1A");
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });

  it("menyimpan hash dari satu undangan meski seed dijalankan serentak", async () => {
    const pool = getPool();
    // This test requires a disposable, migrated database with no seeded admin.
    const { rowCount: existing } = await pool.query("SELECT 1 FROM users WHERE is_super_admin");
    expect(existing).toBe(0);
    const email = "foundation-admin@example.com";
    try {
      const tokens = await Promise.all([bootstrapAdmin(getDb(), email), bootstrapAdmin(getDb(), email)]);
      const issued = tokens.filter((token): token is string => token !== undefined);
      expect(issued).toHaveLength(1);
      const { rows } = await pool.query(`
        SELECT email, password_hash, token_hash, purpose, used_at,
          expires_at > now() + interval '71 hours' AS valid
        FROM users JOIN auth_tokens ON users.id = auth_tokens.user_id
        WHERE is_super_admin
      `);
      expect(rows).toEqual([{
        email,
        password_hash: null,
        token_hash: createHash("sha256").update(issued[0]).digest("hex"),
        purpose: "invite",
        used_at: null,
        valid: true,
      }]);
      const { rowCount } = await pool.query("SELECT 1 FROM permissions");
      expect(rowCount).toBe(permissionCatalog.length);
    } finally {
      await pool.query("DELETE FROM users WHERE email = $1", [email]);
    }
  });
});
