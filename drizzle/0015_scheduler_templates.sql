ALTER TABLE "scheduler_rules" ADD COLUMN "template_number" integer;--> statement-breakpoint
ALTER TABLE "scheduler_rules" ADD COLUMN "day_mode" text;--> statement-breakpoint
ALTER TABLE "scheduler_rules" ADD CONSTRAINT "scheduler_rules_template_number_unique" UNIQUE("template_number");--> statement-breakpoint
WITH defaults AS (
  SELECT n, 'Scheduler ' || n AS name,
    CASE WHEN n IN (3,4,5,6,7) THEN 'weekday' WHEN n IN (8,9) THEN 'weekend' WHEN n < 15 THEN 'daily' END AS day_mode,
    CASE WHEN n BETWEEN 3 AND 9 THEN n - 2 WHEN n BETWEEN 10 AND 14 THEN n - 9 END % 7 AS day,
    CASE n WHEN 15 THEN 1 WHEN 16 THEN 10 WHEN 17 THEN 20 WHEN 18 THEN 30 END AS month_date
  FROM generate_series(1, 18) AS n
), templates AS (
  SELECT n, name, day_mode,
    CASE day_mode WHEN 'weekday' THEN '[1,2,3,4,5]'::jsonb WHEN 'weekend' THEN '[0,6]'::jsonb ELSE '[]'::jsonb END AS days,
    CASE
      WHEN n < 3 THEN '{"frequency":"daily","slots":[{"hour":9,"minute":0}]}'::jsonb
      WHEN n < 15 THEN jsonb_build_object('frequency','weekly','slots',jsonb_build_array(jsonb_build_object('hour',9,'minute',0,'day',day)))
      ELSE jsonb_build_object('frequency','monthly','slots',jsonb_build_array(jsonb_build_object('hour',9,'minute',0,'date',month_date)) ||
        CASE WHEN n = 18 THEN '[{"hour":9,"minute":0,"date":31}]'::jsonb ELSE '[]'::jsonb END)
    END AS schedule
  FROM defaults
), original AS (
  SELECT DISTINCT ON (t.n) r.id, t.n
  FROM templates t JOIN scheduler_rules r ON r.name = t.name
  WHERE t.n <= 4 AND r.schedule IS NULL AND r.days = '[]'::jsonb AND r.hour = 9 + 3 * (t.n - 1)
    AND r.minute = 0 AND r.target = 'publish' AND NOT r.active AND r.platforms = '[]'::jsonb AND r.format = 'post'
    AND NOT EXISTS (SELECT 1 FROM scheduler_tasks task WHERE task.rule_id = r.id)
  ORDER BY t.n, r.id
), adopted AS (
  UPDATE scheduler_rules r SET template_number = t.n, day_mode = t.day_mode, days = t.days, schedule = t.schedule, hour = 9
  FROM original o JOIN templates t ON t.n = o.n
  WHERE r.id = o.id RETURNING r.template_number
)
INSERT INTO scheduler_rules (name, template_number, day_mode, days, schedule, hour, minute, target, active, platforms, format)
SELECT name, n, day_mode, days, schedule, 9, 0, 'publish', false, '[]'::jsonb, 'post'
FROM templates WHERE n NOT IN (SELECT template_number FROM adopted);
