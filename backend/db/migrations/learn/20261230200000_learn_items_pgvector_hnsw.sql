-- Upgrade learn.items with stored tsvector GIN full-text search for Reciprocal
-- Rank Fusion (RRF) hybrid retrieval, and (when pgvector is installed) halfvec
-- HNSW similarity search.
--
-- Keeps embedding double precision[] intact for backward compatibility while
-- maintaining embedding_vec automatically via BEFORE INSERT/UPDATE trigger.

ALTER TABLE learn.items
  ADD COLUMN IF NOT EXISTS search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, COALESCE(title, ''::text)), 'A'::"char") ||
    setweight(to_tsvector('english'::regconfig, COALESCE(summary, ''::text)), 'B'::"char")
  ) STORED;

CREATE INDEX IF NOT EXISTS items_search_vector_gin_idx
  ON learn.items USING gin (search_vector)
  WHERE archived_at IS NULL AND published_at IS NOT NULL;

-- Ensure derived vector/search columns do not generate spurious content revisions
-- during embedding worker updates (extends 001_learn_schema.sql).
CREATE OR REPLACE FUNCTION learn.record_content_item_revision() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  derived constant text[] := array[
    'updated_at', 'embedding', 'embedding_model', 'embedding_dimensions', 'embedding_skipped_at',
    'embedding_vec', 'search_vector'
  ];
  revision_action text;
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - derived) = (to_jsonb(old) - derived) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    revision_action := 'created';
  elsif coalesce(current_setting('linearbits.content_writer', true), '') = 'source' then
    revision_action := 'source-sync';
  elsif old.published_at is null and new.published_at is not null then
    revision_action := 'published';
  elsif old.published_at is not null and new.published_at is null then
    revision_action := 'unpublished';
  else
    revision_action := 'updated';
  end if;

  insert into learn.content_item_revisions (item_id, content_version, action, snapshot)
  values (new.id, new.content_version, revision_action, to_jsonb(new));
  return new;
end
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    EXECUTE 'ALTER TABLE learn.items ADD COLUMN IF NOT EXISTS embedding_vec public.vector';

    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION learn.sync_items_embedding_vec()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $body$
      BEGIN
        IF NEW.embedding_dimensions > 0 AND cardinality(NEW.embedding) = NEW.embedding_dimensions THEN
          NEW.embedding_vec := (NEW.embedding::real[])::public.vector;
        ELSE
          NEW.embedding_vec := NULL;
        END IF;
        RETURN NEW;
      END;
      $body$;
    $fn$;

    -- Runs AFTER learning_item_embedding_invalidation alphabetically so content
    -- edits that zero embedding_dimensions also clear embedding_vec in the same update.
    EXECUTE 'DROP TRIGGER IF EXISTS trg_items_sync_embedding_vec ON learn.items';
    EXECUTE $trg$
      CREATE TRIGGER trg_items_sync_embedding_vec
        BEFORE INSERT OR UPDATE
        ON learn.items
        FOR EACH ROW
        EXECUTE FUNCTION learn.sync_items_embedding_vec()
    $trg$;

    -- Backfill existing embedded items once; safe and idempotent on empty tables.
    EXECUTE $bf$
      UPDATE learn.items
      SET embedding_vec = (embedding::real[])::public.vector
      WHERE embedding_vec IS NULL
        AND embedding_dimensions > 0
        AND cardinality(embedding) = embedding_dimensions
    $bf$;

    -- Partial halfvec HNSW indexes for the canonical embedding sizes (1536 OpenAI,
    -- 768 local models, 384 FastEmbed/MiniLM). Only live published items are indexed.
    EXECUTE $idx$
      CREATE INDEX IF NOT EXISTS items_embedding_vec_hnsw_1536_idx
        ON learn.items USING hnsw ((embedding_vec::public.halfvec(1536)) public.halfvec_cosine_ops)
        WHERE archived_at IS NULL AND published_at IS NOT NULL AND embedding_dimensions = 1536 AND embedding_vec IS NOT NULL
    $idx$;

    EXECUTE $idx$
      CREATE INDEX IF NOT EXISTS items_embedding_vec_hnsw_768_idx
        ON learn.items USING hnsw ((embedding_vec::public.halfvec(768)) public.halfvec_cosine_ops)
        WHERE archived_at IS NULL AND published_at IS NOT NULL AND embedding_dimensions = 768 AND embedding_vec IS NOT NULL
    $idx$;

    EXECUTE $idx$
      CREATE INDEX IF NOT EXISTS items_embedding_vec_hnsw_384_idx
        ON learn.items USING hnsw ((embedding_vec::public.halfvec(384)) public.halfvec_cosine_ops)
        WHERE archived_at IS NULL AND published_at IS NOT NULL AND embedding_dimensions = 384 AND embedding_vec IS NOT NULL
    $idx$;
  END IF;
END $$;
