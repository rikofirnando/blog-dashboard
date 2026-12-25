ALTER TABLE "ad_banner_stats" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_banner_stats_deleted_at_idx" ON "ad_banner_stats" USING btree ("deleted_at") WHERE "ad_banner_stats"."deleted_at" IS NOT NULL;
