-- Preserve legacy position keys and banner IDs used by submissions and statistics.
UPDATE site_settings AS settings
SET value = jsonb_set(value, '{banners}', (
  SELECT jsonb_agg(
    CASE WHEN item ? 'placement' THEN item
    ELSE item || jsonb_build_object(
      'placement', CASE item->>'position'
        WHEN 'top' THEN 'article_top'
        WHEN 'middle' THEN 'article_in_content'
        WHEN 'bottom' THEN 'article_bottom'
        WHEN 'right' THEN 'article_sidebar_right'
      END,
      'devices', jsonb_build_object('desktop', COALESCE(item#>'{devices,desktop}', 'true'::jsonb),
                                   'tablet', false, 'mobile', false)
    ) END ORDER BY ordinal
  )
  FROM jsonb_array_elements(settings.value->'banners') WITH ORDINALITY AS entries(item, ordinal)
))
WHERE key = 'article.ads' AND EXISTS (
  SELECT 1 FROM jsonb_array_elements(value->'banners') item WHERE NOT (item ? 'placement')
);
