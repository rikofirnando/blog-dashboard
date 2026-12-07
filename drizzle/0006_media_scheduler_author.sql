ALTER TABLE "media" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scheduler_rules" ADD COLUMN "schedule" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "linkedin" text;