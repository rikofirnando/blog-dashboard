CREATE TABLE "article_hourly_views" (
	"post_id" uuid NOT NULL,
	"day" date NOT NULL,
	"hour" integer NOT NULL,
	"views" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "article_hourly_views_day_hour_post_id_pk" PRIMARY KEY("day","hour","post_id"),
	CONSTRAINT "article_hourly_views_hour_check" CHECK ("article_hourly_views"."hour" between 0 and 23)
);
--> statement-breakpoint
ALTER TABLE "article_hourly_views" ADD CONSTRAINT "article_hourly_views_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "article_hourly_views_post_idx" ON "article_hourly_views" USING btree ("post_id");