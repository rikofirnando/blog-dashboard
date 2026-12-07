CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON site_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE FUNCTION posts_search_vector() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  config regconfig := CASE NEW.language
    WHEN 'en' THEN 'pg_catalog.english'::regconfig
    ELSE 'pg_catalog.simple'::regconfig END;
  tag_text text;
  article_text text;
  summary text;
BEGIN
  SELECT string_agg(tags.name, ' ' ORDER BY tags.id) INTO tag_text
    FROM post_tags JOIN tags ON tags.id = post_tags.tag_id
    WHERE post_tags.post_id = NEW.id;

  SELECT string_agg(node #>> '{}', ' ') INTO article_text
    FROM jsonb_path_query(
      NEW.content_json,
      'strict $.** ? (@.type() == "object" && @.type == "text" && exists(@.text)).text'
    ) AS node
    WHERE jsonb_typeof(node) = 'string';

  summary := concat_ws(' ', tag_text, NEW.excerpt);
  IF NEW.language = 'id' THEN
    NEW.search_vector :=
      setweight(to_tsvector(config, unaccent(NEW.title)), 'A') ||
      setweight(to_tsvector(config, unaccent(summary)), 'B') ||
      setweight(to_tsvector(config, unaccent(coalesce(article_text, ''))), 'C');
  ELSE
    NEW.search_vector :=
      setweight(to_tsvector(config, NEW.title), 'A') ||
      setweight(to_tsvector(config, summary), 'B') ||
      setweight(to_tsvector(config, coalesce(article_text, '')), 'C');
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER posts_search_vector BEFORE INSERT OR UPDATE OF title, language, excerpt, content_json ON posts
  FOR EACH ROW EXECUTE FUNCTION posts_search_vector();
--> statement-breakpoint
CREATE FUNCTION refresh_posts_after_tag_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'tags' THEN
    UPDATE posts SET title = title WHERE id IN
      (SELECT post_id FROM post_tags WHERE tag_id = NEW.id);
  ELSE
    UPDATE posts SET title = title WHERE id IN (
      CASE WHEN TG_OP <> 'INSERT' THEN OLD.post_id END,
      CASE WHEN TG_OP <> 'DELETE' THEN NEW.post_id END
    );
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER refresh_posts_after_tag_change AFTER INSERT OR UPDATE OR DELETE ON post_tags
  FOR EACH ROW EXECUTE FUNCTION refresh_posts_after_tag_change();
--> statement-breakpoint
CREATE TRIGGER refresh_posts_after_tag_rename AFTER UPDATE OF name ON tags
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name)
  EXECUTE FUNCTION refresh_posts_after_tag_change();
