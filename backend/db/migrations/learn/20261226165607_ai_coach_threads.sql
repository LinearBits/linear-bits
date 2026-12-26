-- Persisted conversational AI Coach threads and multi-turn tool-call transcripts.
-- No cross-schema foreign keys; identity erasure/export run via learning.PrivacyPlan().

CREATE TABLE IF NOT EXISTS learn.ai_coach_threads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    title text DEFAULT 'New conversation'::text NOT NULL,
    context_kind text DEFAULT 'general'::text NOT NULL,
    context_item_id text,
    context_meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    pending_confirmation jsonb,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT ai_coach_threads_pkey PRIMARY KEY (id),
    CONSTRAINT ai_coach_threads_title_check CHECK (((length(btrim(title)) >= 1) AND (length(title) <= 160))),
    CONSTRAINT ai_coach_threads_context_kind_check CHECK ((context_kind = ANY (ARRAY['general'::text, 'learn'::text, 'jobs'::text, 'erp'::text, 'workspace'::text]))),
    CONSTRAINT ai_coach_threads_context_item_id_check CHECK (((context_item_id IS NULL) OR (length(context_item_id) <= 200)))
);

CREATE INDEX IF NOT EXISTS ai_coach_threads_profile_updated_idx
    ON learn.ai_coach_threads USING btree (profile_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS learn.ai_coach_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    thread_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    seq integer NOT NULL,
    role text NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    tool_call_id text,
    tool_name text,
    tool_calls jsonb,
    tool_trace jsonb,
    citations jsonb,
    provider text,
    model text,
    is_error boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT ai_coach_messages_pkey PRIMARY KEY (id),
    CONSTRAINT ai_coach_messages_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES learn.ai_coach_threads(id) ON DELETE CASCADE,
    CONSTRAINT ai_coach_messages_thread_seq_key UNIQUE (thread_id, seq),
    CONSTRAINT ai_coach_messages_seq_check CHECK ((seq >= 1)),
    CONSTRAINT ai_coach_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text, 'tool'::text]))),
    CONSTRAINT ai_coach_messages_content_check CHECK ((length(content) <= 32000))
);

CREATE INDEX IF NOT EXISTS ai_coach_messages_profile_id_idx
    ON learn.ai_coach_messages USING btree (profile_id);
