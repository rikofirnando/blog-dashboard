ALTER TABLE "media" ADD COLUMN "status" varchar(12) DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "upload_key" text;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "unreferenced_at" timestamp with time zone DEFAULT now();--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "poster_path" text;--> statement-breakpoint
CREATE INDEX "media_unreferenced_idx" ON "media" USING btree ("unreferenced_at");--> statement-breakpoint
CREATE INDEX "post_media_media_id_idx" ON "post_media" USING btree ("media_id");--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_status_check" CHECK ("media"."status" IN ('pending','ready','failed'));