-- Extension Migration (study_journal): Owned by extensions/study-journal/backend.
CREATE SCHEMA IF NOT EXISTS learn;

CREATE TABLE IF NOT EXISTS learn.ext_study_journal_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    language text DEFAULT ''::text NOT NULL,
    takeaway text NOT NULL,
    invariant_note text DEFAULT ''::text NOT NULL,
    verified_solves integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ext_study_journal_entries_invariant_note_check CHECK ((char_length(invariant_note) <= 2000)),
    CONSTRAINT ext_study_journal_entries_item_id_check CHECK (((char_length(btrim(item_id)) >= 1) AND (char_length(btrim(item_id)) <= 128))),
    CONSTRAINT ext_study_journal_entries_language_check CHECK ((char_length(language) <= 48)),
    CONSTRAINT ext_study_journal_entries_takeaway_check CHECK (((char_length(btrim(takeaway)) >= 1) AND (char_length(btrim(takeaway)) <= 4000))),
    CONSTRAINT ext_study_journal_entries_verified_solves_check CHECK ((verified_solves >= 0)),
    CONSTRAINT ext_study_journal_entries_pkey PRIMARY KEY (id),
    CONSTRAINT ext_study_journal_entries_profile_id_item_id_key UNIQUE (profile_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_ext_study_journal_entries_profile_updated
    ON learn.ext_study_journal_entries USING btree (profile_id, updated_at DESC);
