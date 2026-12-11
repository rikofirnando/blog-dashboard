CREATE TABLE "otp_challenges" (
	"id" uuid PRIMARY KEY NOT NULL,
	"purpose" text NOT NULL,
	"channel" text NOT NULL,
	"target" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"consumed_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dashboard_notification_reads" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dashboard_notifications" ADD COLUMN "target_ref" text;--> statement-breakpoint
ALTER TABLE "public_submissions" ADD COLUMN "positions" text[];--> statement-breakpoint
ALTER TABLE "registration_requests" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "registration_requests" ADD COLUMN "telegram_chat_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "telegram_chat_id" text;--> statement-breakpoint
CREATE INDEX "otp_challenge_target_idx" ON "otp_challenges" USING btree ("purpose","channel","target","last_sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "otp_challenge_expiry_idx" ON "otp_challenges" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_telegram_chat_id_unique" UNIQUE("telegram_chat_id");
--> statement-breakpoint
UPDATE "public_submissions" SET "positions" = ARRAY["category"]
WHERE "kind" = 'ad_request' AND "category" IN ('top', 'middle', 'bottom', 'right');--> statement-breakpoint
UPDATE "dashboard_notifications" SET "target_ref" = coalesce("submission_id", "comment_id", "post_id")::text
WHERE coalesce("submission_id", "comment_id", "post_id") IS NOT NULL;
