CREATE TABLE "scheduler_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"days" jsonb NOT NULL,
	"hour" integer NOT NULL,
	"minute" integer NOT NULL,
	"target" text NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"platforms" jsonb NOT NULL,
	"format" text NOT NULL,
	CONSTRAINT "scheduler_rules_time_check" CHECK ("scheduler_rules"."hour" between 0 and 23 and "scheduler_rules"."minute" between 0 and 59)
);
--> statement-breakpoint
CREATE TABLE "scheduler_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"actor_id" uuid,
	"rule_id" uuid,
	"target" text NOT NULL,
	"platforms" jsonb NOT NULL,
	"format" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"lease_until" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"message" text
);
--> statement-breakpoint
ALTER TABLE "scheduler_tasks" ADD CONSTRAINT "scheduler_tasks_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduler_tasks" ADD CONSTRAINT "scheduler_tasks_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduler_tasks" ADD CONSTRAINT "scheduler_tasks_rule_id_scheduler_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."scheduler_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scheduler_tasks_due_idx" ON "scheduler_tasks" USING btree ("due_at") WHERE "scheduler_tasks"."status" in ('queued', 'running');--> statement-breakpoint
CREATE INDEX "scheduler_tasks_rule_idx" ON "scheduler_tasks" USING btree ("rule_id");
--> statement-breakpoint
INSERT INTO "scheduler_rules" ("name", "days", "hour", "minute", "target", "platforms", "format")
VALUES ('Scheduler 1', '[]', 9, 0, 'publish', '[]', 'post'),
       ('Scheduler 2', '[]', 12, 0, 'publish', '[]', 'post'),
       ('Scheduler 3', '[]', 15, 0, 'publish', '[]', 'post'),
       ('Scheduler 4', '[]', 18, 0, 'publish', '[]', 'post');
