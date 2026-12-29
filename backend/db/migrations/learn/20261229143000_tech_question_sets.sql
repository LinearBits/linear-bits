CREATE TABLE learn.tech_question_sets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_profile_id uuid NOT NULL,
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
    mode text NOT NULL CHECK (mode IN ('practice', 'take-home')),
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    questions jsonb NOT NULL CHECK (jsonb_array_length(questions) BETWEEN 1 AND 20),
    interviewer_name text NOT NULL DEFAULT '',
    candidate_email text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
    revoked_at timestamptz,
    candidate_profile_id uuid,
    submitted_at timestamptz,
    answers jsonb,
    CHECK ((mode = 'take-home') = (candidate_email <> '')),
    CHECK ((submitted_at IS NULL) = (candidate_profile_id IS NULL)),
    CHECK ((submitted_at IS NULL) = (answers IS NULL))
);

CREATE INDEX tech_question_sets_owner_idx
    ON learn.tech_question_sets (owner_profile_id, created_at DESC, id);
CREATE INDEX tech_question_sets_candidate_idx
    ON learn.tech_question_sets (candidate_profile_id) WHERE candidate_profile_id IS NOT NULL;
CREATE INDEX tech_question_sets_email_idx
    ON learn.tech_question_sets (candidate_email) WHERE candidate_email <> '';

CREATE TABLE learn.tech_question_audio (
    set_id uuid NOT NULL REFERENCES learn.tech_question_sets(id) ON DELETE CASCADE,
    question_id text NOT NULL,
    media_type text NOT NULL CHECK (media_type IN ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav')),
    recording bytea NOT NULL CHECK (octet_length(recording) BETWEEN 1 AND 10485760),
    PRIMARY KEY (set_id, question_id)
);

ALTER TABLE learn.tech_question_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE learn.tech_question_audio ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON learn.tech_question_sets, learn.tech_question_audio FROM PUBLIC;
