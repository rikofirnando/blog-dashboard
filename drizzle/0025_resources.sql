CREATE TABLE IF NOT EXISTS "download_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"category" text NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"description" text,
	"version" text,
	"platform_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tech_stack" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"github_url" text,
	"download_url" text,
	"demo_url" text,
	"docs_url" text,
	"cover_image_url" text,
	"icon_key" text,
	"license" text,
	CONSTRAINT "download_items_slug_unique" UNIQUE("slug"),
	CONSTRAINT "downloads_status" CHECK ("download_items"."status" in ('draft','published'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "interview_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"category" text NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"question" text NOT NULL,
	"level" text NOT NULL,
	"short_answer" text NOT NULL,
	"full_answer" text NOT NULL,
	"tips" text,
	"ai_notes" text,
	"references_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "interview_questions_slug_unique" UNIQUE("slug"),
	CONSTRAINT "interviews_status" CHECK ("interview_questions"."status" in ('draft','published')),
	CONSTRAINT "interviews_level" CHECK ("interview_questions"."level" in ('junior','mid','senior'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "downloads_listing" ON "download_items" USING btree ("status","is_featured","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "interviews_listing" ON "interview_questions" USING btree ("status","is_featured","sort_order");