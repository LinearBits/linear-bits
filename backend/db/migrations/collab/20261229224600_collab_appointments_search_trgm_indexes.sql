-- Add trigram GIN indexes for appointment ILIKE search in
-- domains/career/calendly/ownership_search_port.go.

CREATE INDEX IF NOT EXISTS collab_appointments_invitee_name_trgm_idx
  ON collab.appointments USING gin (invitee_name public.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS collab_appointments_invitee_email_trgm_idx
  ON collab.appointments USING gin (invitee_email public.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS collab_appointments_invitee_notes_trgm_idx
  ON collab.appointments USING gin (invitee_notes public.gin_trgm_ops);
