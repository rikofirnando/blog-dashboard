CREATE TABLE "comment_likes" (
	"comment_id" uuid NOT NULL,
	"visitor" text NOT NULL,
	CONSTRAINT "comment_likes_comment_id_visitor_pk" PRIMARY KEY("comment_id","visitor")
);
--> statement-breakpoint
ALTER TABLE "comments" DROP CONSTRAINT "comments_status_check";--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "body_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "instagram" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "twitter" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "website" text;--> statement-breakpoint
ALTER TABLE "comment_likes" ADD CONSTRAINT "comment_likes_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "comments_post_body_hash_idx" ON "comments" USING btree ("post_id","body_hash");--> statement-breakpoint
CREATE INDEX "comments_parent_id_idx" ON "comments" USING btree ("parent_id");--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_status_check" CHECK ("comments"."status" IN ('pending','approved','spam','rejected','hidden'));