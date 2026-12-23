ALTER TABLE "ad_banner_stats" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ad_banner_stats" ADD COLUMN IF NOT EXISTS "deleted_banner" jsonb;