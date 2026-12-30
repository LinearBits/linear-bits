-- Add trigram GIN indexes for global catalog/article ILIKE + similarity() search ports
-- (domains/learning/content/ownership_search_port.go and domains/admin/youtubestudio/ownership_search_port.go).

CREATE INDEX IF NOT EXISTS courses_title_trgm_idx
  ON learn.courses USING gin (title public.gin_trgm_ops)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS courses_summary_trgm_idx
  ON learn.courses USING gin (summary public.gin_trgm_ops)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS items_title_trgm_idx
  ON learn.items USING gin (title public.gin_trgm_ops)
  WHERE archived_at IS NULL AND published_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS items_summary_trgm_idx
  ON learn.items USING gin (summary public.gin_trgm_ops)
  WHERE archived_at IS NULL AND published_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS articles_title_trgm_idx
  ON learn.articles USING gin (title public.gin_trgm_ops)
  WHERE deleted_at IS NULL AND status = 'published';

CREATE INDEX IF NOT EXISTS articles_summary_trgm_idx
  ON learn.articles USING gin (summary public.gin_trgm_ops)
  WHERE deleted_at IS NULL AND status = 'published';

CREATE INDEX IF NOT EXISTS articles_subtitle_trgm_idx
  ON learn.articles USING gin (subtitle public.gin_trgm_ops)
  WHERE deleted_at IS NULL AND status = 'published';
