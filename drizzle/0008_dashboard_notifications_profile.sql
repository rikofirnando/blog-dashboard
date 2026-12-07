CREATE TABLE "dashboard_notification_reads" (
	"user_id" uuid NOT NULL,
	"notification_id" bigint NOT NULL,
	CONSTRAINT "dashboard_notification_reads_user_id_notification_id_pk" PRIMARY KEY("user_id","notification_id")
);
--> statement-breakpoint
CREATE TABLE "dashboard_notifications" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"post_id" uuid NOT NULL,
	"comment_id" uuid,
	"title" text NOT NULL,
	"rule" text,
	"actor_name" text,
	"airing_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "social_url" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "skills" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_notification_reads" ADD CONSTRAINT "dashboard_notification_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard_notification_reads" ADD CONSTRAINT "dashboard_notification_reads_notification_id_dashboard_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."dashboard_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard_notifications" ADD CONSTRAINT "dashboard_notifications_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard_notifications" ADD CONSTRAINT "dashboard_notifications_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;