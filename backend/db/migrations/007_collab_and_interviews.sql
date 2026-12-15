-- Migration 007: Interview Sessions, Yjs Collaborative Documents, and Problem Canvases.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE public.interview_participants (
    session_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    role text DEFAULT 'guest'::text NOT NULL,
    first_joined_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    admission_status text DEFAULT 'pending'::text NOT NULL,
    display_name text DEFAULT ''::text NOT NULL,
    CONSTRAINT interview_participants_admission_check CHECK ((admission_status = ANY (ARRAY['pending'::text, 'approved'::text, 'kicked'::text]))),
    CONSTRAINT interview_participants_role_check CHECK ((role = ANY (ARRAY['host'::text, 'guest'::text])))
);

CREATE TABLE public.interview_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_profile_id uuid,
    room_code text,
    title text DEFAULT 'Untitled interview'::text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    guest_token text NOT NULL,
    guest_link_enabled boolean DEFAULT true NOT NULL,
    canvas_locked boolean DEFAULT false NOT NULL,
    canvas jsonb DEFAULT '{}'::jsonb NOT NULL,
    questions jsonb DEFAULT '[]'::jsonb NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    rubric jsonb DEFAULT '[]'::jsonb NOT NULL,
    recommendation text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    search_vector tsvector GENERATED ALWAYS AS ((setweight(to_tsvector('english'::regconfig, COALESCE(title, ''::text)), 'A'::"char") || setweight(to_tsvector('english'::regconfig, COALESCE(notes, ''::text)), 'B'::"char"))) STORED,
    timeline jsonb DEFAULT '[]'::jsonb NOT NULL,
    brief jsonb DEFAULT '{}'::jsonb NOT NULL,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    calendly_booking_id text,
    purpose text DEFAULT 'interview'::text NOT NULL,
    archived_at timestamp with time zone,
    CONSTRAINT interview_sessions_purpose_check CHECK ((purpose = ANY (ARRAY['interview'::text, 'study'::text]))),
    tenant_id uuid DEFAULT kernel.system_tenant_id() NOT NULL REFERENCES kernel.tenants(id),
    job_application_id uuid REFERENCES linear_job.jobtrace_applications(id) ON DELETE SET NULL,
    erp_job_application_id text REFERENCES people.job_applications(id) ON DELETE SET NULL
);

CREATE TABLE public.problem_canvas_versions (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    canvas_updated_at timestamp with time zone NOT NULL,
    captured_at timestamp with time zone DEFAULT now() NOT NULL,
    doc bytea NOT NULL,
    CONSTRAINT problem_canvas_versions_doc_check CHECK (((octet_length(doc) >= 1) AND (octet_length(doc) <= 524288)))
);

CREATE TABLE public.problem_canvases (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    doc bytea DEFAULT '\x'::bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    reset_at timestamp with time zone,
    CONSTRAINT problem_canvases_item_id_check CHECK (((char_length(item_id) >= 1) AND (char_length(item_id) <= 160)))
);

CREATE TABLE public.yjs_documents (
    name text NOT NULL,
    data bytea NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.interview_participants
    ADD CONSTRAINT interview_participants_pkey PRIMARY KEY (session_id, profile_id);

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_calendly_booking_key UNIQUE (calendly_booking_id);

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.problem_canvas_versions
    ADD CONSTRAINT problem_canvas_versions_pkey PRIMARY KEY (profile_id, item_id, canvas_updated_at);

ALTER TABLE ONLY public.problem_canvases
    ADD CONSTRAINT problem_canvases_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.yjs_documents
    ADD CONSTRAINT yjs_documents_pkey PRIMARY KEY (name);

CREATE INDEX idx_interview_sessions_owner_archived ON public.interview_sessions USING btree (owner_profile_id, ((archived_at IS NOT NULL)), updated_at DESC);

CREATE INDEX interview_participants_profile_idx ON public.interview_participants USING btree (profile_id, last_seen_at DESC);

CREATE INDEX interview_sessions_active_updated_idx ON public.interview_sessions USING btree (updated_at) WHERE (status = 'active'::text);

CREATE UNIQUE INDEX interview_sessions_guest_token_idx ON public.interview_sessions USING btree (guest_token);

CREATE INDEX interview_sessions_owner_idx ON public.interview_sessions USING btree (owner_profile_id, created_at DESC);

CREATE UNIQUE INDEX interview_sessions_room_code_key ON public.interview_sessions USING btree (room_code) WHERE (room_code IS NOT NULL);

CREATE INDEX interview_sessions_search_idx ON public.interview_sessions USING gin (search_vector);

CREATE INDEX interview_sessions_title_trgm_idx ON public.interview_sessions USING gin (title public.gin_trgm_ops);

CREATE INDEX problem_canvas_versions_captured_idx ON public.problem_canvas_versions USING btree (captured_at);

CREATE INDEX problem_canvas_versions_owner_captured_idx ON public.problem_canvas_versions USING btree (profile_id, captured_at DESC);

CREATE INDEX problem_canvases_profile_updated_idx ON public.problem_canvases USING btree (profile_id, updated_at DESC);

CREATE INDEX yjs_documents_updated_at_idx ON public.yjs_documents USING btree (updated_at DESC);

ALTER TABLE ONLY public.interview_participants
    ADD CONSTRAINT interview_participants_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.interview_participants
    ADD CONSTRAINT interview_participants_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.interview_sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.interview_sessions
    ADD CONSTRAINT interview_sessions_owner_profile_id_fkey FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.problem_canvas_versions
    ADD CONSTRAINT problem_canvas_versions_profile_id_item_id_fkey FOREIGN KEY (profile_id, item_id) REFERENCES public.problem_canvases(profile_id, item_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_canvases
    ADD CONSTRAINT problem_canvases_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.interview_participants.admission_status IS 'pending = waiting for host; approved = may join relay/Yjs; kicked = denied';

COMMENT ON COLUMN public.interview_participants.display_name IS 'Candidate-chosen name shown on the host admit roster';

COMMENT ON COLUMN public.interview_sessions.brief IS 'Private structured interview brief: candidate, role, company, objective, focus areas, duration, and agenda.';

COMMENT ON COLUMN public.interview_sessions.purpose IS 'Interview or peer study board; immutable after session creation.';

COMMENT ON COLUMN public.interview_sessions.settings IS 'Candidate-permission settings (hideHints, hideSolutions, guestCanEdit*). Opaque JSON.';

COMMENT ON COLUMN public.interview_sessions.timeline IS 'Interview Studio beat timeline — opaque JSON event log for jump-to-beat / debrief.';

COMMENT ON COLUMN public.problem_canvases.doc IS 'Opaque Yjs state update; the API never inspects it.';

COMMENT ON COLUMN public.problem_canvases.reset_at IS 'When the learner last reset the canvas to a fresh document; null when never reset.';

COMMENT ON TABLE public.interview_participants IS 'Profiles that actually joined an interview session collab document; the evidence attestation credentials bind to.';

COMMENT ON TABLE public.interview_sessions IS 'Durable interview whiteboard session (opaque canvas/questions/rubric JSON) with a guest link; real-time sync via room_code relay.';

COMMENT ON TABLE public.problem_canvases IS 'One built-in study canvas per learner per problem: an opaque Yjs state update. Reset, never deleted.';


ALTER TABLE ONLY linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_interview_session_id_fkey
  FOREIGN KEY (interview_session_id) REFERENCES public.interview_sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_interview_sessions_tenant
  ON public.interview_sessions (tenant_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_job_application
  ON public.interview_sessions (job_application_id) WHERE job_application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_interview_sessions_erp_application
  ON public.interview_sessions (erp_job_application_id) WHERE erp_job_application_id IS NOT NULL;
