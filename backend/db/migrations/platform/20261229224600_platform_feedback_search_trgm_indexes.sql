-- Add trigram GIN indexes for feedback ticket ILIKE search in
-- domains/enterprise/feedback/ownership_search_port.go.

CREATE INDEX IF NOT EXISTS feedback_tickets_subject_trgm_idx
  ON platform.feedback_tickets USING gin (subject public.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS feedback_tickets_description_trgm_idx
  ON platform.feedback_tickets USING gin (description public.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS feedback_tickets_reference_trgm_idx
  ON platform.feedback_tickets USING gin (reference public.gin_trgm_ops)
  WHERE reference IS NOT NULL;
