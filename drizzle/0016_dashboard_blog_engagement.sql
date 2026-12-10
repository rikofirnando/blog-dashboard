CREATE TABLE "article_reactions" (
	"post_id" uuid NOT NULL,
	"visitor" text NOT NULL,
	"reaction" text NOT NULL,
	CONSTRAINT "article_reactions_post_id_visitor_pk" PRIMARY KEY("post_id","visitor")
);
--> statement-breakpoint
CREATE TABLE "article_visits" (
	"post_id" uuid NOT NULL,
	"day" varchar(10) NOT NULL,
	"reader" text NOT NULL,
	"views" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "article_visits_post_id_day_reader_pk" PRIMARY KEY("post_id","day","reader")
);
--> statement-breakpoint
CREATE TABLE "public_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(254) NOT NULL,
	"category" text NOT NULL,
	"phone" varchar(16),
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dashboard_notifications" ALTER COLUMN "post_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_notifications" ADD COLUMN "submission_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_dummy" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "require_totp" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "session_limit" integer;--> statement-breakpoint
ALTER TABLE "article_reactions" ADD CONSTRAINT "article_reactions_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_visits" ADD CONSTRAINT "article_visits_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "public_submissions_kind_created_idx" ON "public_submissions" USING btree ("kind","created_at");--> statement-breakpoint
ALTER TABLE "dashboard_notifications" ADD CONSTRAINT "dashboard_notifications_submission_id_public_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."public_submissions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "permissions" ("code", "description") VALUES
  ('ads:manage', 'Mengelola banner dan pengajuan iklan'),
  ('scheduler:manage', 'Mengelola aturan dan antrean scheduler'),
  ('feedback:manage', 'Mengelola masukan dan membalas pengirim')
ON CONFLICT ("code") DO NOTHING;
