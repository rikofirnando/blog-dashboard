ALTER TABLE "comments" ADD COLUMN "filtered" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "source" text DEFAULT 'notion' NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "file_names" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "history_hidden" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
INSERT INTO "import_jobs" ("user_id", "source", "source_file", "status", "progress", "report", "created_at", "finished_at")
SELECT "actor_id", 'markdown', '', 'completed', 100, "metadata", "created_at", "created_at"
FROM "audit_logs"
WHERE "action" = 'markdown.import_completed';
