CREATE TABLE "ad_banner_daily_stats" (
	"banner_id" uuid NOT NULL,
	"date" date NOT NULL,
	"views" bigint DEFAULT 0 NOT NULL,
	"clicks" bigint DEFAULT 0 NOT NULL,
	"dismissals" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "ad_banner_daily_stats_banner_id_date_pk" PRIMARY KEY("banner_id","date")
);
--> statement-breakpoint
CREATE INDEX "ad_banner_daily_stats_date_idx" ON "ad_banner_daily_stats" USING btree ("date");--> statement-breakpoint
INSERT INTO "site_settings" ("key", "value")
VALUES ('article.ads.dailyStatsStartedAt', to_jsonb(now()))
ON CONFLICT ("key") DO NOTHING;
