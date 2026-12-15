-- Migration 004: Learning Platform, Content Catalog, Arcade/Games, Memory Rooms, Credentials, Orbit, and Extensions.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE public.achievements (
    id text NOT NULL,
    title text NOT NULL,
    description text NOT NULL,
    icon text DEFAULT 'trophy'::text NOT NULL,
    points integer DEFAULT 10 NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    scope text DEFAULT 'arcade'::text NOT NULL,
    CONSTRAINT achievements_scope_check CHECK ((scope = ANY (ARRAY['arcade'::text, 'learning'::text])))
);

CREATE TABLE public.assessment_results (
    profile_id uuid NOT NULL,
    checkpoint_id text NOT NULL,
    best_pct integer DEFAULT 0 NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    passed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    correct_question_ids text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT assessment_results_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT assessment_results_best_pct_check CHECK (((best_pct >= 0) AND (best_pct <= 100)))
);

CREATE TABLE public.bookmarks (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.browse_categories (
    id text NOT NULL,
    title text NOT NULL,
    summary text,
    description text,
    icon text,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    item_mode text DEFAULT 'problems'::text NOT NULL,
    curriculum_contract text DEFAULT 'teach-practice-assess'::text NOT NULL,
    extension_pack_id text,
    CONSTRAINT browse_categories_curriculum_contract_check CHECK ((curriculum_contract = ANY (ARRAY['teach-practice-assess'::text, 'lesson-only'::text]))),
    CONSTRAINT browse_categories_item_mode_check CHECK ((item_mode = ANY (ARRAY['problems'::text, 'curriculum'::text])))
);

CREATE TABLE public.browse_category_sources (
    category_id text NOT NULL,
    course_id text NOT NULL,
    topic_ids text[],
    sort_order integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.browse_track_categories (
    track_id text NOT NULL,
    category_id text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.browse_tracks (
    id text NOT NULL,
    title text NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    icon text DEFAULT ''::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    extension_pack_id text
);

CREATE TABLE public.code_drafts (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    language text NOT NULL,
    code text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT code_drafts_code_check CHECK ((length(code) <= 65536))
);

CREATE TABLE public.content_item_revisions (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    item_id text NOT NULL,
    content_version text NOT NULL,
    action text NOT NULL,
    snapshot jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT content_item_revisions_action_check CHECK ((action = ANY (ARRAY['created'::text, 'updated'::text, 'published'::text, 'unpublished'::text])))
);

CREATE TABLE public.content_reactions (
    profile_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    reaction text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT content_reactions_entity_id_check CHECK (((length(btrim(entity_id)) >= 1) AND (length(btrim(entity_id)) <= 200))),
    CONSTRAINT content_reactions_entity_type_check CHECK ((entity_type = ANY (ARRAY['scene'::text, 'animation'::text, 'game'::text]))),
    CONSTRAINT content_reactions_reaction_check CHECK ((reaction = ANY (ARRAY['locks-in'::text, 'over-the-top'::text, 'hard-to-picture'::text])))
);

CREATE TABLE public.course_enrollments (
    profile_id uuid NOT NULL,
    course_id text NOT NULL,
    enrolled_at timestamp with time zone DEFAULT now() NOT NULL,
    last_item_id text,
    progress real DEFAULT 0 NOT NULL,
    completed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT course_enrollments_progress_check CHECK (((progress >= (0)::double precision) AND (progress <= (1)::double precision)))
);

CREATE TABLE public.courses (
    id text NOT NULL,
    title text NOT NULL,
    summary text,
    icon text,
    "group" text DEFAULT 'curated'::text NOT NULL,
    family text DEFAULT 'Other'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    extension_pack_id text
);

CREATE TABLE public.credential_anchor_leaves (
    anchor_id uuid NOT NULL,
    credential_id uuid NOT NULL,
    leaf_index integer NOT NULL,
    proof jsonb DEFAULT '[]'::jsonb NOT NULL,
    evidence_hash bytea,
    CONSTRAINT credential_anchor_leaves_evidence_hash_len_check CHECK (((evidence_hash IS NULL) OR (octet_length(evidence_hash) = 32))),
    CONSTRAINT credential_anchor_leaves_index_check CHECK ((leaf_index >= 0))
);

CREATE TABLE public.credential_anchors (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    merkle_root bytea NOT NULL,
    chain_id bigint NOT NULL,
    tx_hash bytea,
    status text DEFAULT 'pending'::text NOT NULL,
    leaf_count integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    confirmed_at timestamp with time zone,
    CONSTRAINT credential_anchors_leaf_count_check CHECK ((leaf_count >= 0)),
    CONSTRAINT credential_anchors_root_len_check CHECK ((octet_length(merkle_root) = 32)),
    CONSTRAINT credential_anchors_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'submitted'::text, 'confirmed'::text, 'failed'::text]))),
    CONSTRAINT credential_anchors_tx_len_check CHECK (((tx_hash IS NULL) OR (octet_length(tx_hash) = 32)))
);

CREATE TABLE public.credential_evidence (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    subject_kind text NOT NULL,
    subject_id text NOT NULL,
    content_version text NOT NULL,
    evidence jsonb NOT NULL,
    evidence_hash bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT credential_evidence_hash_len_check CHECK ((octet_length(evidence_hash) = 32)),
    CONSTRAINT credential_evidence_kind_check CHECK ((subject_kind = ANY (ARRAY['problem'::text, 'track'::text, 'interview'::text, 'certification'::text]))),
    CONSTRAINT credential_evidence_subject_len_check CHECK (((length(subject_id) >= 1) AND (length(subject_id) <= 200))),
    CONSTRAINT credential_evidence_version_len_check CHECK (((length(content_version) >= 1) AND (length(content_version) <= 80)))
);

CREATE TABLE public.credentials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    evidence_id uuid NOT NULL,
    subject_kind text NOT NULL,
    status text DEFAULT 'issued'::text NOT NULL,
    public_slug text NOT NULL,
    format text DEFAULT 'jws-ed25519'::text NOT NULL,
    jws text NOT NULL,
    signing_key_id text NOT NULL,
    attested_by_profile_id uuid,
    issued_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    revocation_reason text,
    CONSTRAINT credentials_format_check CHECK ((format = 'jws-ed25519'::text)),
    CONSTRAINT credentials_jws_len_check CHECK (((length(jws) >= 1) AND (length(jws) <= 65536))),
    CONSTRAINT credentials_kind_check CHECK ((subject_kind = ANY (ARRAY['problem'::text, 'track'::text, 'interview'::text, 'certification'::text]))),
    CONSTRAINT credentials_revocation_check CHECK ((((status = 'issued'::text) AND (revoked_at IS NULL) AND (revocation_reason IS NULL)) OR ((status = 'revoked'::text) AND (revoked_at IS NOT NULL)))),
    CONSTRAINT credentials_slug_len_check CHECK (((length(public_slug) >= 16) AND (length(public_slug) <= 128))),
    CONSTRAINT credentials_status_check CHECK ((status = ANY (ARRAY['issued'::text, 'revoked'::text])))
);

CREATE TABLE public.daily_challenge_attempts (
    nonce text NOT NULL,
    profile_id uuid NOT NULL,
    challenge_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    consumed_at timestamp with time zone
);

CREATE TABLE public.daily_challenge_scores (
    challenge_date date NOT NULL,
    profile_id uuid NOT NULL,
    score integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.daily_challenges (
    challenge_date date NOT NULL,
    game_id text NOT NULL,
    seed text NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.erp_learning_sync_watermarks (
    source text NOT NULL,
    watermark timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT erp_learning_sync_watermarks_source_check CHECK (((length(source) >= 1) AND (length(source) <= 60)))
);

CREATE TABLE public.ext_study_journal_entries (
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
    CONSTRAINT ext_study_journal_entries_verified_solves_check CHECK ((verified_solves >= 0))
);

CREATE TABLE public.extension_account_storage (
    profile_id uuid NOT NULL,
    extension_id text NOT NULL,
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT extension_account_storage_extension_id_check CHECK (((extension_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$'::text) AND (length(extension_id) <= 200))),
    CONSTRAINT extension_account_storage_key_check CHECK (((key ~ '^[A-Za-z0-9._:-]{1,128}$'::text) AND (key <> ALL (ARRAY['.'::text, '..'::text])))),
    CONSTRAINT extension_account_storage_value_check CHECK ((octet_length((value)::text) <= 65536))
);

CREATE TABLE public.extension_catalog_state (
    singleton boolean DEFAULT true NOT NULL,
    digest text NOT NULL,
    CONSTRAINT extension_catalog_state_singleton_check CHECK (singleton)
);

CREATE TABLE public.extension_course_migrations (
    pack_id text NOT NULL,
    migration_id text NOT NULL,
    digest text NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT extension_course_migrations_digest_check CHECK ((digest ~ '^[0-9a-f]{64}$'::text))
);

CREATE TABLE public.game_stats (
    profile_id uuid NOT NULL,
    game_id text NOT NULL,
    mmr integer DEFAULT 1000 NOT NULL,
    wins integer DEFAULT 0 NOT NULL,
    losses integer DEFAULT 0 NOT NULL,
    draws integer DEFAULT 0 NOT NULL,
    streak integer DEFAULT 0 NOT NULL,
    best_streak integer DEFAULT 0 NOT NULL,
    matches_played integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.games (
    id text NOT NULL,
    title text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    search_vector tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english'::regconfig, COALESCE(title, ''::text)), 'A'::"char")) STORED
);

CREATE TABLE public.item_aliases (
    retired_id text NOT NULL,
    canonical_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT item_aliases_distinct CHECK ((retired_id <> canonical_id)),
    CONSTRAINT item_aliases_ids_present CHECK ((((length(btrim(retired_id)) >= 1) AND (length(btrim(retired_id)) <= 200)) AND ((length(btrim(canonical_id)) >= 1) AND (length(btrim(canonical_id)) <= 200))))
);

CREATE TABLE public.items (
    id text NOT NULL,
    course_id text NOT NULL,
    topic_id text,
    problem_id text,
    kind text DEFAULT 'problem'::text NOT NULL,
    title text,
    summary text,
    difficulty text,
    estimated_minutes integer,
    prereqs text[] DEFAULT '{}'::text[] NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    svg text,
    icon text,
    archived_at timestamp with time zone,
    lesson_body jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    curriculum_role text,
    required_for_completion boolean,
    skill_ids text[] DEFAULT '{}'::text[] NOT NULL,
    learning_objectives text[] DEFAULT '{}'::text[] NOT NULL,
    content_version text DEFAULT '1'::text NOT NULL,
    pass_pct integer,
    published_at timestamp with time zone,
    embedding double precision[] DEFAULT '{}'::double precision[] NOT NULL,
    embedding_model text DEFAULT ''::text NOT NULL,
    embedding_dimensions integer DEFAULT 0 NOT NULL,
    embedding_skipped_at timestamp with time zone,
    extension_pack_id text,
    CONSTRAINT items_content_version_check CHECK ((length(btrim(content_version)) > 0)),
    CONSTRAINT items_curriculum_role_check CHECK (((curriculum_role IS NULL) OR (curriculum_role = ANY (ARRAY['core'::text, 'practice'::text, 'reference'::text, 'assessment'::text])))),
    CONSTRAINT items_difficulty_check CHECK ((difficulty = ANY (ARRAY['Easy'::text, 'Medium'::text, 'Hard'::text]))),
    CONSTRAINT items_embedding_dimensions_check CHECK ((embedding_dimensions = cardinality(embedding))),
    CONSTRAINT items_embedding_metadata_check CHECK ((((embedding_dimensions = 0) AND (embedding_model = ''::text)) OR ((embedding_dimensions > 0) AND (embedding_model <> ''::text)))),
    CONSTRAINT items_kind_check CHECK ((kind = ANY (ARRAY['problem'::text, 'reading'::text, 'quiz'::text]))),
    CONSTRAINT items_pass_pct_check CHECK (((pass_pct IS NULL) OR ((pass_pct >= 1) AND (pass_pct <= 100)))),
    CONSTRAINT items_quiz_pass_pct_100_check CHECK (((kind <> 'quiz'::text) OR ((pass_pct IS NOT NULL) AND (pass_pct = 100))))
);

CREATE TABLE public.learner_memory_language_progress (
    profile_id uuid NOT NULL,
    content_version text NOT NULL,
    completed_question_ids text[] DEFAULT '{}'::text[] NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learner_memory_language_completed_count CHECK (((cardinality(completed_question_ids) >= 0) AND (cardinality(completed_question_ids) <= 256))),
    CONSTRAINT learner_memory_language_completed_no_nulls CHECK ((array_position(completed_question_ids, NULL::text) IS NULL)),
    CONSTRAINT learner_memory_language_revision_valid CHECK ((revision >= 1)),
    CONSTRAINT learner_memory_language_version_valid CHECK ((content_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'::text))
);

CREATE TABLE public.learner_problem_tags (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    tags text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learner_problem_tags_count_valid CHECK (((cardinality(tags) >= 1) AND (cardinality(tags) <= 12))),
    CONSTRAINT learner_problem_tags_item_id_valid CHECK (((char_length(item_id) >= 1) AND (char_length(item_id) <= 200))),
    CONSTRAINT learner_problem_tags_no_nulls CHECK ((array_position(tags, NULL::text) IS NULL))
);

CREATE TABLE public.learner_synced_records (
    profile_id uuid NOT NULL,
    collection text NOT NULL,
    record_key text NOT NULL,
    body jsonb NOT NULL,
    client_updated_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learner_synced_records_body_check CHECK ((octet_length((body)::text) <= 1048576)),
    CONSTRAINT learner_synced_records_collection_check CHECK ((collection = ANY (ARRAY['scratch-pads'::text, 'run-history'::text, 'typealong-records'::text]))),
    CONSTRAINT learner_synced_records_record_key_check CHECK (((length(record_key) >= 1) AND (length(record_key) <= 512)))
);

CREATE TABLE public.learning_activity_days (
    profile_id uuid NOT NULL,
    day date NOT NULL,
    kind text NOT NULL,
    first_at timestamp with time zone DEFAULT now() NOT NULL,
    count integer DEFAULT 1 NOT NULL,
    last_at timestamp with time zone,
    CONSTRAINT learning_activity_days_count_check CHECK ((count > 0)),
    CONSTRAINT learning_activity_days_kind_check CHECK ((kind = ANY (ARRAY['onboarding_room'::text, 'recall'::text, 'run'::text])))
);

CREATE TABLE public.learning_ai_audit (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    profile_id uuid NOT NULL,
    request_id text NOT NULL,
    mode text NOT NULL,
    item_id text NOT NULL,
    hint_level smallint,
    policy_version text NOT NULL,
    provider text NOT NULL,
    fallback boolean NOT NULL,
    fallback_reason text,
    citation_ids text[] DEFAULT '{}'::text[] NOT NULL,
    quota_consumed boolean DEFAULT false NOT NULL,
    requested_at timestamp with time zone NOT NULL,
    completed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_ai_audit_citation_ids_check CHECK ((cardinality(citation_ids) <= 8)),
    CONSTRAINT learning_ai_audit_hint_level_check CHECK (((hint_level >= 1) AND (hint_level <= 3))),
    CONSTRAINT learning_ai_audit_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT learning_ai_audit_mode_check CHECK (((length(btrim(mode)) >= 1) AND (length(btrim(mode)) <= 100))),
    CONSTRAINT learning_ai_audit_policy_version_check CHECK (((length(btrim(policy_version)) >= 1) AND (length(btrim(policy_version)) <= 100))),
    CONSTRAINT learning_ai_audit_provider_check CHECK (((length(btrim(provider)) >= 1) AND (length(btrim(provider)) <= 100))),
    CONSTRAINT learning_ai_audit_request_id_check CHECK (((length(btrim(request_id)) >= 1) AND (length(btrim(request_id)) <= 200)))
);

CREATE TABLE public.learning_ai_daily_usage (
    profile_id uuid NOT NULL,
    usage_day date NOT NULL,
    request_count integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_ai_daily_usage_request_count_check CHECK ((request_count >= 0))
);

CREATE TABLE public.learning_ai_hint_progress (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    highest_hint_level smallint NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_ai_hint_progress_highest_hint_level_check CHECK (((highest_hint_level >= 1) AND (highest_hint_level <= 3))),
    CONSTRAINT learning_ai_hint_progress_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200)))
);

CREATE TABLE public.learning_ai_saved_replies (
    id uuid NOT NULL,
    profile_id uuid NOT NULL,
    cache_key bytea NOT NULL,
    content_hash bytea NOT NULL,
    item_id text NOT NULL,
    mode text NOT NULL,
    hint_level integer DEFAULT 0 NOT NULL,
    policy_version text NOT NULL,
    policy_hash bytea NOT NULL,
    provider text NOT NULL,
    model text NOT NULL,
    answer_text text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_ai_saved_replies_answer_text_check CHECK (((length(answer_text) >= 1) AND (length(answer_text) <= 8000))),
    CONSTRAINT learning_ai_saved_replies_cache_key_check CHECK ((octet_length(cache_key) = 32)),
    CONSTRAINT learning_ai_saved_replies_content_hash_check CHECK ((octet_length(content_hash) = 32)),
    CONSTRAINT learning_ai_saved_replies_hint_level_check CHECK (((hint_level >= 0) AND (hint_level <= 3))),
    CONSTRAINT learning_ai_saved_replies_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT learning_ai_saved_replies_mode_check CHECK (((length(btrim(mode)) >= 1) AND (length(btrim(mode)) <= 100))),
    CONSTRAINT learning_ai_saved_replies_model_check CHECK (((length(btrim(model)) >= 1) AND (length(btrim(model)) <= 200))),
    CONSTRAINT learning_ai_saved_replies_policy_hash_check CHECK ((octet_length(policy_hash) = 32)),
    CONSTRAINT learning_ai_saved_replies_policy_version_check CHECK (((length(btrim(policy_version)) >= 1) AND (length(btrim(policy_version)) <= 100))),
    CONSTRAINT learning_ai_saved_replies_provider_check CHECK (((length(btrim(provider)) >= 1) AND (length(btrim(provider)) <= 100)))
);

CREATE TABLE public.learning_ai_shared_replies (
    cache_key bytea NOT NULL,
    content_hash bytea NOT NULL,
    item_id text NOT NULL,
    mode text NOT NULL,
    hint_level integer DEFAULT 0 NOT NULL,
    policy_version text NOT NULL,
    policy_hash bytea NOT NULL,
    provider text NOT NULL,
    model text NOT NULL,
    answer_text text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_ai_shared_replies_answer_text_check CHECK (((length(answer_text) >= 1) AND (length(answer_text) <= 8000))),
    CONSTRAINT learning_ai_shared_replies_cache_key_check CHECK ((octet_length(cache_key) = 32)),
    CONSTRAINT learning_ai_shared_replies_content_hash_check CHECK ((octet_length(content_hash) = 32)),
    CONSTRAINT learning_ai_shared_replies_hint_level_check CHECK (((hint_level >= 0) AND (hint_level <= 3))),
    CONSTRAINT learning_ai_shared_replies_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT learning_ai_shared_replies_mode_check CHECK (((length(btrim(mode)) >= 1) AND (length(btrim(mode)) <= 100))),
    CONSTRAINT learning_ai_shared_replies_model_check CHECK (((length(btrim(model)) >= 1) AND (length(btrim(model)) <= 200))),
    CONSTRAINT learning_ai_shared_replies_policy_hash_check CHECK ((octet_length(policy_hash) = 32)),
    CONSTRAINT learning_ai_shared_replies_policy_version_check CHECK (((length(btrim(policy_version)) >= 1) AND (length(btrim(policy_version)) <= 100))),
    CONSTRAINT learning_ai_shared_replies_provider_check CHECK (((length(btrim(provider)) >= 1) AND (length(btrim(provider)) <= 100)))
);

CREATE TABLE public.learning_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    learner_profile_id uuid NOT NULL,
    educator_profile_id uuid NOT NULL,
    title text NOT NULL,
    item_ids text[] NOT NULL,
    due_at timestamp with time zone,
    status text DEFAULT 'assigned'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_assignments_item_ids_check CHECK (((cardinality(item_ids) >= 1) AND (cardinality(item_ids) <= 100))),
    CONSTRAINT learning_assignments_status_check CHECK ((status = ANY (ARRAY['assigned'::text, 'in_progress'::text, 'completed'::text, 'cancelled'::text]))),
    CONSTRAINT learning_assignments_title_check CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 300)))
);

CREATE TABLE public.learning_coaching_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    learner_profile_id uuid NOT NULL,
    educator_profile_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_coaching_notes_body_check CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 5000)))
);

CREATE TABLE public.learning_coaching_shares (
    learner_profile_id uuid NOT NULL,
    educator_profile_id uuid NOT NULL,
    scopes text[] DEFAULT '{}'::text[] NOT NULL,
    granted_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_coaching_shares_check CHECK ((learner_profile_id <> educator_profile_id)),
    CONSTRAINT learning_coaching_shares_scopes_check CHECK ((scopes <@ ARRAY['progress'::text, 'assessments'::text, 'reviews'::text, 'assignments'::text, 'notes'::text]))
);

CREATE TABLE public.learning_daily_challenges (
    challenge_date date NOT NULL,
    item_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_daily_challenges_item_id_check CHECK (((length(item_id) >= 1) AND (length(item_id) <= 200)))
);

CREATE TABLE public.learning_daily_completions (
    challenge_date date NOT NULL,
    profile_id uuid NOT NULL,
    item_id text DEFAULT ''::text NOT NULL,
    completed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_daily_completions_item_id_check CHECK ((length(item_id) <= 200))
);

CREATE TABLE public.learning_drip_preferences (
    profile_id uuid NOT NULL,
    unsubscribe_token text NOT NULL,
    opted_out_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_drip_preferences_unsubscribe_token_check CHECK (((length(unsubscribe_token) >= 32) AND (length(unsubscribe_token) <= 128)))
);

CREATE TABLE public.learning_email_preference_changes (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    profile_id uuid NOT NULL,
    category text NOT NULL,
    opted_in boolean NOT NULL,
    source text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_email_preference_changes_category_check CHECK ((category = ANY (ARRAY['product_updates'::text, 'progress_summary'::text, 'review_digest'::text]))),
    CONSTRAINT learning_email_preference_changes_source_check CHECK ((source = ANY (ARRAY['profile'::text, 'unsubscribe'::text])))
);

CREATE TABLE public.learning_engagement_email_preferences (
    profile_id uuid NOT NULL,
    product_updates boolean DEFAULT false NOT NULL,
    progress_summary boolean DEFAULT false NOT NULL,
    timezone text DEFAULT 'UTC'::text NOT NULL,
    unsubscribe_token text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_engagement_email_preferences_timezone_check CHECK (((length(btrim(timezone)) >= 1) AND (length(btrim(timezone)) <= 64))),
    CONSTRAINT learning_engagement_email_preferences_unsubscribe_token_check CHECK (((length(unsubscribe_token) >= 32) AND (length(unsubscribe_token) <= 128)))
);

CREATE TABLE public.learning_guest_import_replays (
    profile_id uuid NOT NULL,
    idempotency_key text NOT NULL,
    body_hash text NOT NULL,
    payload jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_guest_import_replays_hash_len CHECK ((char_length(body_hash) = 64)),
    CONSTRAINT learning_guest_import_replays_key_len CHECK (((char_length(idempotency_key) >= 8) AND (char_length(idempotency_key) <= 128)))
);

CREATE TABLE public.learning_lifecycle_mail (
    profile_id uuid NOT NULL,
    kind text NOT NULL,
    sent_on date NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_lifecycle_mail_kind_check CHECK ((kind = ANY (ARRAY['winback'::text, 'quota'::text])))
);

CREATE TABLE public.learning_memory_decay_alert_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    room_slug text NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    channel text NOT NULL,
    delivered boolean DEFAULT true NOT NULL,
    CONSTRAINT learning_memory_decay_alert_log_channel_check CHECK ((channel = ANY (ARRAY['email'::text, 'in_app'::text, 'push'::text])))
);

CREATE TABLE public.learning_memory_decay_telemetry (
    profile_id uuid NOT NULL,
    room_slug text NOT NULL,
    last_reviewed_at timestamp with time zone DEFAULT now() NOT NULL,
    stability_days double precision DEFAULT 1.0 NOT NULL,
    difficulty double precision DEFAULT 5.0 NOT NULL,
    retention_probability double precision DEFAULT 1.0 NOT NULL,
    decay_alert_due_at timestamp with time zone NOT NULL,
    decay_alert_sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.learning_mistake_journal (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    source_kind text NOT NULL,
    item_id text DEFAULT ''::text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    topic text DEFAULT ''::text NOT NULL,
    root_cause text DEFAULT 'other'::text NOT NULL,
    prompt_excerpt text DEFAULT ''::text NOT NULL,
    takeaway text DEFAULT ''::text NOT NULL,
    confidence smallint DEFAULT 2 NOT NULL,
    next_review_at timestamp with time zone DEFAULT now() NOT NULL,
    review_count integer DEFAULT 0 NOT NULL,
    resolved_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_mistake_journal_confidence_check CHECK (((confidence >= 1) AND (confidence <= 5))),
    CONSTRAINT learning_mistake_journal_review_count_check CHECK ((review_count >= 0)),
    CONSTRAINT learning_mistake_journal_root_cause_check CHECK ((root_cause = ANY (ARRAY['edge_case'::text, 'complexity'::text, 'logic_bug'::text, 'pattern_mismatch'::text, 'communication'::text, 'star_framing'::text, 'other'::text]))),
    CONSTRAINT learning_mistake_journal_source_kind_check CHECK ((source_kind = ANY (ARRAY['problem'::text, 'mock_interview'::text, 'pattern_quest'::text, 'quiz'::text])))
);

CREATE TABLE public.learning_notes (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    kind text DEFAULT 'note'::text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    CONSTRAINT learning_notes_kind_check CHECK ((kind = ANY (ARRAY['note'::text, 'edge_cases'::text])))
);

CREATE TABLE public.learning_onboarding_drip (
    profile_id uuid NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    recall_due_at timestamp with time zone NOT NULL,
    timeline_due_at timestamp with time zone NOT NULL,
    recall_sent_at timestamp with time zone,
    timeline_sent_at timestamp with time zone,
    day7_due_at timestamp with time zone,
    day7_sent_at timestamp with time zone,
    day14_due_at timestamp with time zone,
    day14_sent_at timestamp with time zone
);

CREATE TABLE public.learning_reminder_digests (
    profile_id uuid NOT NULL,
    local_date date NOT NULL,
    outcome text DEFAULT 'queued'::text NOT NULL,
    due_count integer DEFAULT 0 NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_reminder_digests_due_count_check CHECK ((due_count >= 0)),
    CONSTRAINT learning_reminder_digests_outcome_check CHECK ((outcome = ANY (ARRAY['queued'::text, 'skipped'::text]))),
    CONSTRAINT learning_reminder_digests_reason_check CHECK ((length(reason) <= 80))
);

CREATE TABLE public.learning_reminder_preferences (
    profile_id uuid NOT NULL,
    opted_in boolean DEFAULT false NOT NULL,
    cadence text DEFAULT 'daily'::text NOT NULL,
    timezone text DEFAULT 'UTC'::text NOT NULL,
    quiet_hours_start time without time zone,
    quiet_hours_end time without time zone,
    unsubscribe_token text NOT NULL,
    opted_in_at timestamp with time zone,
    opted_out_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_reminder_preferences_cadence_check CHECK ((cadence = ANY (ARRAY['daily'::text, 'weekly'::text]))),
    CONSTRAINT learning_reminder_preferences_timezone_check CHECK (((length(btrim(timezone)) >= 1) AND (length(btrim(timezone)) <= 64))),
    CONSTRAINT learning_reminder_preferences_unsubscribe_token_check CHECK (((length(unsubscribe_token) >= 32) AND (length(unsubscribe_token) <= 128)))
);

CREATE TABLE public.learning_run_challenges (
    nonce_hash bytea NOT NULL,
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    content_version text NOT NULL,
    policy_version text NOT NULL,
    language text NOT NULL,
    issued_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    result_jti text,
    result_token_hash bytea,
    source_hash bytea,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_run_challenges_consumption_shape CHECK ((((consumed_at IS NULL) AND (result_jti IS NULL) AND (result_token_hash IS NULL) AND (source_hash IS NULL)) OR ((consumed_at IS NOT NULL) AND (result_jti IS NOT NULL) AND (result_token_hash IS NOT NULL) AND (source_hash IS NOT NULL)))),
    CONSTRAINT learning_run_challenges_nonce_hash_size CHECK ((octet_length(nonce_hash) = 32)),
    CONSTRAINT learning_run_challenges_result_hash_size CHECK (((result_token_hash IS NULL) OR (octet_length(result_token_hash) = 32))),
    CONSTRAINT learning_run_challenges_source_hash_size CHECK (((source_hash IS NULL) OR (octet_length(source_hash) = 32))),
    CONSTRAINT learning_run_challenges_time_order CHECK (((expires_at > issued_at) AND (expires_at <= (issued_at + '00:05:00'::interval))))
);

CREATE TABLE public.learning_skill_evidence (
    attempt_id uuid NOT NULL,
    skill_ordinal integer NOT NULL,
    profile_id uuid NOT NULL,
    skill_id text NOT NULL,
    problem_id text NOT NULL,
    score numeric NOT NULL,
    created_at timestamp with time zone NOT NULL
);

CREATE TABLE public.learning_streak_freezes (
    profile_id uuid NOT NULL,
    freeze_date date NOT NULL,
    source text DEFAULT 'manual'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_streak_freezes_source_check CHECK ((source = ANY (ARRAY['earned'::text, 'pro_monthly'::text, 'starter'::text, 'manual'::text])))
);

CREATE TABLE public.learning_sync_tombstones (
    profile_id uuid NOT NULL,
    collection text NOT NULL,
    item_id text NOT NULL,
    variant text DEFAULT ''::text NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_sync_tombstones_collection_check CHECK ((collection = ANY (ARRAY['note'::text, 'draft'::text, 'read'::text, 'memory_card'::text]))),
    CONSTRAINT learning_sync_tombstones_item_id_check CHECK (((length(item_id) >= 1) AND (length(item_id) <= 200))),
    CONSTRAINT learning_sync_tombstones_variant_check CHECK ((length(variant) <= 64))
);

CREATE TABLE public.learning_winback_offer (
    profile_id uuid NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.learning_xp_events (
    profile_id uuid NOT NULL,
    earned_on date NOT NULL,
    source text NOT NULL,
    amount integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_xp_events_amount_check CHECK (((amount > 0) AND (amount <= 500))),
    CONSTRAINT learning_xp_events_source_check CHECK (((length(source) >= 1) AND (length(source) <= 40)))
);

CREATE TABLE public.learning_year_offer (
    profile_id uuid NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.lesson_reads (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.match_participants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    match_id uuid NOT NULL,
    profile_id uuid,
    display_name text NOT NULL,
    placement integer DEFAULT 1 NOT NULL,
    score integer DEFAULT 0 NOT NULL,
    mmr_before integer,
    mmr_after integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.matches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    game_id text NOT NULL,
    room_code text,
    mode text DEFAULT 'duel'::text NOT NULL,
    winner_profile_id uuid,
    started_at timestamp with time zone,
    ended_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT matches_mode_check CHECK ((mode = ANY (ARRAY['duel'::text, 'ffa'::text, 'tournament'::text])))
);

CREATE TABLE public.memory_house_tours (
    profile_id uuid NOT NULL,
    active_locus_id text NOT NULL,
    mode text DEFAULT 'guided'::text NOT NULL,
    visited_locus_ids text[] NOT NULL,
    completed_tour boolean DEFAULT false NOT NULL,
    content_version text NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_house_tours_active_locus_check CHECK ((active_locus_id = ANY (ARRAY['two-pointers'::text, 'sliding-window'::text, 'prefix-sum'::text, 'hash-map'::text, 'sort-then-solve'::text, 'binary-search'::text, 'monotonic-stack'::text, 'merge-intervals'::text, 'top-k'::text, 'fast-slow-pointers'::text, 'reverse-linked-list'::text, 'trie'::text, 'bit-manipulation'::text, 'breadth-first-search'::text, 'depth-first-search'::text, 'graph-coloring'::text, 'topological-sort'::text, 'union-find'::text, 'minimum-spanning-tree'::text, 'dijkstra'::text, 'greedy-choice'::text, 'backtracking'::text, 'dynamic-programming'::text, 'divide-and-conquer'::text]))),
    CONSTRAINT memory_house_tours_completion_check CHECK ((completed_tour = (ARRAY['two-pointers'::text, 'sliding-window'::text, 'prefix-sum'::text, 'hash-map'::text, 'sort-then-solve'::text, 'binary-search'::text, 'monotonic-stack'::text, 'merge-intervals'::text, 'top-k'::text, 'fast-slow-pointers'::text, 'reverse-linked-list'::text, 'trie'::text, 'bit-manipulation'::text, 'breadth-first-search'::text, 'depth-first-search'::text, 'graph-coloring'::text, 'topological-sort'::text, 'union-find'::text, 'minimum-spanning-tree'::text, 'dijkstra'::text, 'greedy-choice'::text, 'backtracking'::text, 'dynamic-programming'::text, 'divide-and-conquer'::text] <@ visited_locus_ids))),
    CONSTRAINT memory_house_tours_content_version_check CHECK ((content_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'::text)),
    CONSTRAINT memory_house_tours_mode_check CHECK ((mode = ANY (ARRAY['guided'::text, 'free-roam'::text, 'review'::text, 'interview'::text]))),
    CONSTRAINT memory_house_tours_revision_check CHECK ((revision >= 1)),
    CONSTRAINT memory_house_tours_visited_loci_check CHECK ((((cardinality(visited_locus_ids) >= 1) AND (cardinality(visited_locus_ids) <= 24)) AND (visited_locus_ids <@ ARRAY['two-pointers'::text, 'sliding-window'::text, 'prefix-sum'::text, 'hash-map'::text, 'sort-then-solve'::text, 'binary-search'::text, 'monotonic-stack'::text, 'merge-intervals'::text, 'top-k'::text, 'fast-slow-pointers'::text, 'reverse-linked-list'::text, 'trie'::text, 'bit-manipulation'::text, 'breadth-first-search'::text, 'depth-first-search'::text, 'graph-coloring'::text, 'topological-sort'::text, 'union-find'::text, 'minimum-spanning-tree'::text, 'dijkstra'::text, 'greedy-choice'::text, 'backtracking'::text, 'dynamic-programming'::text, 'divide-and-conquer'::text]) AND (active_locus_id = ANY (visited_locus_ids))))
);

CREATE TABLE public.memory_room_annotations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_id text NOT NULL,
    room_id text NOT NULL,
    asset_key text NOT NULL,
    placements jsonb DEFAULT '[]'::jsonb NOT NULL,
    spec_grammar text NOT NULL,
    plate_aligned boolean DEFAULT false NOT NULL,
    note text,
    version bigint DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by_profile_id uuid,
    updated_by_email text,
    CONSTRAINT memory_room_annotations_aligned_needs_placements_check CHECK (((NOT plate_aligned) OR ((jsonb_typeof(placements) = 'array'::text) AND (jsonb_array_length(placements) > 0)))),
    CONSTRAINT memory_room_annotations_asset_key_check CHECK (((length(btrim(asset_key)) >= 1) AND (length(btrim(asset_key)) <= 300))),
    CONSTRAINT memory_room_annotations_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT memory_room_annotations_note_check CHECK (((note IS NULL) OR ((length(btrim(note)) >= 1) AND (length(btrim(note)) <= 500)))),
    CONSTRAINT memory_room_annotations_placements_check CHECK (((jsonb_typeof(placements) = 'array'::text) AND (jsonb_array_length(placements) <= 64))),
    CONSTRAINT memory_room_annotations_room_id_check CHECK ((room_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text)),
    CONSTRAINT memory_room_annotations_version_check CHECK ((version > 0))
);

CREATE TABLE public.memory_room_assets (
    item_id text NOT NULL,
    room_id text NOT NULL,
    logical_path text NOT NULL,
    asset_key text NOT NULL,
    sha256 text NOT NULL,
    source_image_path text NOT NULL,
    CONSTRAINT memory_room_assets_room_id_check CHECK ((room_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text)),
    CONSTRAINT memory_room_assets_sha256_check CHECK ((sha256 ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT memory_room_assets_source_check CHECK ((source_image_path ~ '^problems/[a-z0-9-]+/[a-z0-9-]+/[a-z0-9-]+/(variants/)?[a-z0-9.-]+[.]png$'::text))
);

CREATE TABLE public.memory_room_choices (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    room_id text NOT NULL,
    chosen_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_room_choices_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT memory_room_choices_room_id_check CHECK ((room_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text))
);

CREATE TABLE public.memory_room_drill_scores (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    kind text NOT NULL,
    score_at bigint NOT NULL,
    score double precision NOT NULL,
    rounds integer NOT NULL,
    elapsed_ms double precision,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_room_drill_scores_elapsed_ms_check CHECK (((elapsed_ms IS NULL) OR ((elapsed_ms >= (0)::double precision) AND (elapsed_ms <= (86400000)::double precision)))),
    CONSTRAINT memory_room_drill_scores_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT memory_room_drill_scores_kind_check CHECK ((kind = ANY (ARRAY['dots'::text, 'pairs'::text, 'blitz'::text]))),
    CONSTRAINT memory_room_drill_scores_rounds_check CHECK (((rounds >= 0) AND (rounds <= 100000))),
    CONSTRAINT memory_room_drill_scores_score_at_check CHECK ((score_at > 0)),
    CONSTRAINT memory_room_drill_scores_score_check CHECK (((score >= (0)::double precision) AND (score <= (1)::double precision)))
);

CREATE TABLE public.memory_room_overrides (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_id text NOT NULL,
    room_id text NOT NULL,
    hidden boolean DEFAULT false NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    sort_order integer,
    version bigint DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by_profile_id uuid,
    updated_by_email text,
    publish_status text DEFAULT 'published'::text NOT NULL,
    status_note text,
    status_changed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_room_overrides_default_is_published_check CHECK (((NOT is_default) OR (publish_status = 'published'::text))),
    CONSTRAINT memory_room_overrides_hidden_matches_status_check CHECK ((hidden = (publish_status <> 'published'::text))),
    CONSTRAINT memory_room_overrides_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT memory_room_overrides_publish_status_check CHECK ((publish_status = ANY (ARRAY['published'::text, 'in_review'::text, 'unpublished'::text]))),
    CONSTRAINT memory_room_overrides_room_id_check CHECK ((room_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text)),
    CONSTRAINT memory_room_overrides_status_note_check CHECK (((status_note IS NULL) OR ((length(btrim(status_note)) >= 1) AND (length(btrim(status_note)) <= 500)))),
    CONSTRAINT memory_room_overrides_version_check CHECK ((version > 0))
);

CREATE TABLE public.memory_room_recall_attempts (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    attempt_at bigint NOT NULL,
    grades jsonb DEFAULT '[]'::jsonb NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_room_recall_attempts_attempt_at_check CHECK ((attempt_at > 0)),
    CONSTRAINT memory_room_recall_attempts_grades_check CHECK (
CASE
    WHEN (jsonb_typeof(grades) = 'array'::text) THEN (jsonb_array_length(grades) <= 16)
    ELSE false
END),
    CONSTRAINT memory_room_recall_attempts_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200)))
);

CREATE TABLE public.memory_room_similar (
    source_item_id text NOT NULL,
    target_item_id text NOT NULL,
    relation text NOT NULL,
    score real NOT NULL,
    CONSTRAINT memory_room_similar_not_self_check CHECK ((source_item_id <> target_item_id)),
    CONSTRAINT memory_room_similar_relation_check CHECK ((relation = ANY (ARRAY['pattern'::text, 'technique'::text, 'family'::text, 'echo'::text, 'curriculum'::text])))
);

CREATE TABLE public.memory_room_specs (
    item_id text NOT NULL,
    setting text NOT NULL,
    kit text NOT NULL,
    anchor_owner text,
    anchor_beacon text,
    performers text[] DEFAULT '{}'::text[] NOT NULL,
    cast_ids text[] DEFAULT '{}'::text[] NOT NULL,
    register text NOT NULL,
    intensity text NOT NULL,
    climb text NOT NULL,
    climb_key text NOT NULL,
    prop_ids text[] DEFAULT '{}'::text[] NOT NULL,
    modifier_names text[] DEFAULT '{}'::text[] NOT NULL,
    witness_id text,
    has_null boolean DEFAULT false NOT NULL,
    has_trap boolean DEFAULT false NOT NULL,
    rug_color text NOT NULL,
    rug_stripes smallint NOT NULL,
    turn text NOT NULL,
    oddity text NOT NULL,
    trap text,
    probe jsonb NOT NULL,
    spec_grammar text NOT NULL,
    source_digest text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_room_specs_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT memory_room_specs_probe_check CHECK ((jsonb_typeof(probe) = 'object'::text)),
    CONSTRAINT memory_room_specs_rug_color_check CHECK ((rug_color = ANY (ARRAY['green'::text, 'amber'::text, 'red'::text]))),
    CONSTRAINT memory_room_specs_rug_stripes_check CHECK (((rug_stripes >= 1) AND (rug_stripes <= 3)))
);

CREATE TABLE public.memory_room_study_notes (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_room_study_notes_body_check CHECK ((char_length(body) <= 2000)),
    CONSTRAINT memory_room_study_notes_item_id_check CHECK (((length(btrim(item_id)) >= 1) AND (length(btrim(item_id)) <= 200))),
    CONSTRAINT memory_room_study_notes_tombstone_check CHECK (((deleted_at IS NULL) = (body <> ''::text)))
);

CREATE TABLE public.memory_scene_display (
    topic_id text NOT NULL,
    problem_id text NOT NULL,
    scene_id text NOT NULL,
    sort_order integer,
    is_default boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by_profile_id uuid,
    updated_by_email text,
    CONSTRAINT memory_scene_display_version_check CHECK ((version > 0))
);

CREATE TABLE public.memory_scene_images (
    sha256 text NOT NULL,
    mime text NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    byte_size integer NOT NULL,
    data bytea NOT NULL,
    original_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_profile_id uuid,
    created_by_email text,
    CONSTRAINT memory_scene_images_dimensions_check CHECK ((((width >= 1) AND (width <= 8192)) AND ((height >= 1) AND (height <= 8192)))),
    CONSTRAINT memory_scene_images_mime_check CHECK ((mime = ANY (ARRAY['image/webp'::text, 'image/png'::text, 'image/jpeg'::text]))),
    CONSTRAINT memory_scene_images_original_name_check CHECK (((original_name IS NULL) OR ((length(original_name) >= 1) AND (length(original_name) <= 200)))),
    CONSTRAINT memory_scene_images_sha256_check CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT memory_scene_images_size_check CHECK ((((byte_size >= 1) AND (byte_size <= 6291456)) AND (octet_length(data) = byte_size)))
);

CREATE TABLE public.memory_scene_overrides (
    topic_id text NOT NULL,
    problem_id text NOT NULL,
    scene_id text NOT NULL,
    source text NOT NULL,
    title text NOT NULL,
    trigger_text text NOT NULL,
    story text NOT NULL,
    art_src text,
    motif_ids text[] DEFAULT '{}'::text[] NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_profile_id uuid,
    created_by_email text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by_profile_id uuid,
    updated_by_email text,
    CONSTRAINT memory_scene_overrides_art_src_check CHECK (((art_src IS NULL) OR ((length(btrim(art_src)) >= 1) AND (length(btrim(art_src)) <= 2048)))),
    CONSTRAINT memory_scene_overrides_created_art_check CHECK (((source <> 'admin_created'::text) OR (art_src IS NOT NULL))),
    CONSTRAINT memory_scene_overrides_motif_count_check CHECK (((cardinality(motif_ids) >= 1) AND (cardinality(motif_ids) <= 20))),
    CONSTRAINT memory_scene_overrides_problem_id_check CHECK (((length(btrim(problem_id)) >= 1) AND (length(btrim(problem_id)) <= 200))),
    CONSTRAINT memory_scene_overrides_scene_id_check CHECK (((scene_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND ((length(scene_id) >= 2) AND (length(scene_id) <= 120)))),
    CONSTRAINT memory_scene_overrides_source_check CHECK ((source = ANY (ARRAY['embedded_override'::text, 'admin_created'::text]))),
    CONSTRAINT memory_scene_overrides_story_check CHECK (((length(btrim(story)) >= 10) AND (length(btrim(story)) <= 5000))),
    CONSTRAINT memory_scene_overrides_title_check CHECK (((length(btrim(title)) >= 2) AND (length(btrim(title)) <= 120))),
    CONSTRAINT memory_scene_overrides_topic_id_check CHECK (((length(btrim(topic_id)) >= 1) AND (length(btrim(topic_id)) <= 120))),
    CONSTRAINT memory_scene_overrides_trigger_check CHECK (((length(btrim(trigger_text)) >= 2) AND (length(btrim(trigger_text)) <= 240))),
    CONSTRAINT memory_scene_overrides_version_check CHECK ((version > 0))
);

CREATE TABLE public.memory_scene_preferences (
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    scene_id text NOT NULL,
    reaction text DEFAULT ''::text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT memory_scene_preferences_problem_id_check CHECK (((length(btrim(problem_id)) >= 1) AND (length(btrim(problem_id)) <= 200))),
    CONSTRAINT memory_scene_preferences_reaction_check CHECK ((reaction = ANY (ARRAY[''::text, 'locks-in'::text, 'over-the-top'::text, 'hard-to-picture'::text]))),
    CONSTRAINT memory_scene_preferences_scene_id_check CHECK ((scene_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text))
);

CREATE TABLE public.memory_scene_retirements (
    topic_id text NOT NULL,
    problem_id text NOT NULL,
    scene_id text NOT NULL,
    retired_at timestamp with time zone DEFAULT now() NOT NULL,
    retired_by_profile_id uuid,
    retired_by_email text,
    CONSTRAINT memory_scene_retirements_problem_id_check CHECK (((length(btrim(problem_id)) >= 1) AND (length(btrim(problem_id)) <= 200))),
    CONSTRAINT memory_scene_retirements_scene_id_check CHECK (((length(btrim(scene_id)) >= 1) AND (length(btrim(scene_id)) <= 120))),
    CONSTRAINT memory_scene_retirements_topic_id_check CHECK (((length(btrim(topic_id)) >= 1) AND (length(btrim(topic_id)) <= 120)))
);

CREATE TABLE public.orbit_comments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    profile_id uuid,
    reaction text,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    edited_at timestamp with time zone,
    deleted_at timestamp with time zone,
    deleted_by_profile_id uuid,
    CONSTRAINT orbit_comments_body_check CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 280))),
    CONSTRAINT orbit_comments_entity_id_check CHECK (((length(btrim(entity_id)) >= 1) AND (length(btrim(entity_id)) <= 200))),
    CONSTRAINT orbit_comments_entity_type_check CHECK ((entity_type = ANY (ARRAY['item'::text, 'memory_room'::text, 'plan_template'::text, 'topic'::text, 'course'::text, 'scene'::text, 'article'::text]))),
    CONSTRAINT orbit_comments_reaction_check CHECK ((reaction = ANY (ARRAY['locks-in'::text, 'over-the-top'::text, 'hard-to-picture'::text])))
);

CREATE TABLE public.orbit_reactions (
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    profile_id uuid NOT NULL,
    reaction text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT orbit_reactions_entity_id_check CHECK (((length(btrim(entity_id)) >= 1) AND (length(btrim(entity_id)) <= 200))),
    CONSTRAINT orbit_reactions_entity_type_check CHECK ((entity_type = ANY (ARRAY['item'::text, 'memory_room'::text, 'plan_template'::text, 'topic'::text, 'course'::text, 'scene'::text, 'article'::text]))),
    CONSTRAINT orbit_reactions_reaction_check CHECK ((reaction = ANY (ARRAY['locks-in'::text, 'over-the-top'::text, 'hard-to-picture'::text])))
);

CREATE TABLE public.pattern_cards (
    id text NOT NULL,
    title text NOT NULL,
    idea text NOT NULL,
    when_to_use text DEFAULT ''::text NOT NULL,
    complexity text DEFAULT ''::text NOT NULL,
    real_world text DEFAULT ''::text NOT NULL,
    interview_tip text DEFAULT ''::text NOT NULL,
    pitfall text,
    tradeoff text,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    edited_by_admin_at timestamp with time zone,
    deleted_at timestamp with time zone
);

CREATE TABLE public.plan_template_items (
    template_id text NOT NULL,
    item_id text NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL
);

CREATE TABLE public.plan_templates (
    id text NOT NULL,
    title text NOT NULL,
    tagline text DEFAULT ''::text NOT NULL,
    icon text DEFAULT 'BookMarked'::text NOT NULL,
    accent text,
    target_minutes integer,
    sort_order integer DEFAULT 0 NOT NULL,
    published_at timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_free_set boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT plan_templates_lifecycle_check CHECK ((NOT ((published_at IS NOT NULL) AND (archived_at IS NOT NULL)))),
    CONSTRAINT plan_templates_target_minutes_check CHECK (((target_minutes IS NULL) OR (target_minutes > 0)))
);

CREATE TABLE public.prep_plan_items (
    plan_id uuid NOT NULL,
    item_id text NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    completed boolean DEFAULT false NOT NULL
);

CREATE TABLE public.prep_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_profile_id uuid NOT NULL,
    title text DEFAULT 'Untitled plan'::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    search_vector tsvector GENERATED ALWAYS AS ((setweight(to_tsvector('english'::regconfig, COALESCE(title, ''::text)), 'A'::"char") || setweight(to_tsvector('english'::regconfig, COALESCE(notes, ''::text)), 'B'::"char"))) STORED,
    origin text DEFAULT 'manual'::text NOT NULL,
    source_template_id text,
    generation_params jsonb,
    archived_at timestamp with time zone,
    CONSTRAINT prep_plans_origin_check CHECK ((origin = ANY (ARRAY['manual'::text, 'template'::text, 'generated'::text])))
);

CREATE TABLE public.problem_animations (
    problem_id text NOT NULL,
    animation_id text NOT NULL,
    label text,
    is_default boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.problem_attempts (
    id uuid NOT NULL,
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    kind text NOT NULL,
    correct boolean NOT NULL,
    duration_ms integer,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT problem_attempts_duration_ms_check CHECK ((duration_ms >= 0)),
    CONSTRAINT problem_attempts_kind_check CHECK ((kind = ANY (ARRAY['quiz'::text, 'reassemble'::text, 'recall'::text, 'learning_event'::text])))
);

CREATE TABLE public.problem_memory_cards (
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    personal_title text,
    personal_body text,
    personal_updated_at timestamp with time zone,
    scene jsonb,
    scene_updated_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT problem_memory_cards_content_check CHECK (((personal_updated_at IS NOT NULL) OR (scene_updated_at IS NOT NULL))),
    CONSTRAINT problem_memory_cards_personal_check CHECK ((((personal_title IS NULL) AND (personal_body IS NULL) AND (personal_updated_at IS NULL)) OR ((personal_title IS NOT NULL) AND ((length(btrim(personal_title)) >= 1) AND (length(btrim(personal_title)) <= 72)) AND (personal_body IS NOT NULL) AND ((length(btrim(personal_body)) >= 1) AND (length(btrim(personal_body)) <= 720)) AND (personal_updated_at IS NOT NULL)))),
    CONSTRAINT problem_memory_cards_problem_id_check CHECK (((length(btrim(problem_id)) >= 1) AND (length(btrim(problem_id)) <= 200))),
    CONSTRAINT problem_memory_cards_scene_check CHECK ((((scene IS NULL) AND (scene_updated_at IS NULL)) OR ((scene IS NOT NULL) AND (scene_updated_at IS NOT NULL) AND (jsonb_typeof(scene) = 'object'::text) AND (octet_length((scene)::text) <= 65536))))
);

CREATE TABLE public.problem_progress (
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    correct integer DEFAULT 0 NOT NULL,
    streak integer DEFAULT 0 NOT NULL,
    best_streak integer DEFAULT 0 NOT NULL,
    mastered boolean DEFAULT false NOT NULL,
    last_attempt_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    run_passed boolean DEFAULT false NOT NULL,
    run_passed_version text,
    run_passed_at timestamp with time zone,
    dojo_levels jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT problem_progress_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT problem_progress_best_streak_check CHECK ((best_streak >= 0)),
    CONSTRAINT problem_progress_correct_ceiling_check CHECK (((correct >= 0) AND ((correct <= attempts) OR ((problem_id ~~ 'dojo:_%'::text) AND (correct <= (attempts * 3)))))),
    CONSTRAINT problem_progress_dojo_levels_check CHECK (((dojo_levels = '{}'::jsonb) OR ((problem_id ~~ 'dojo:_%'::text) AND (jsonb_typeof(dojo_levels) = 'object'::text)))),
    CONSTRAINT problem_progress_run_evidence_check CHECK ((((run_passed = false) AND (run_passed_version IS NULL) AND (run_passed_at IS NULL)) OR ((run_passed = true) AND (run_passed_version IS NOT NULL) AND ((length(btrim(run_passed_version)) >= 1) AND (length(btrim(run_passed_version)) <= 80)) AND (run_passed_at IS NOT NULL)))),
    CONSTRAINT problem_progress_streak_check CHECK ((streak >= 0))
);

CREATE TABLE public.problem_stats (
    problem_id text NOT NULL,
    language text DEFAULT ''::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    accepted integer DEFAULT 0 NOT NULL,
    distinct_attempters integer DEFAULT 0 NOT NULL,
    distinct_solvers integer DEFAULT 0 NOT NULL,
    runtime_samples integer DEFAULT 0 NOT NULL,
    runtime_ladder_ms integer[] DEFAULT '{}'::integer[] NOT NULL,
    computed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT problem_stats_accepted_check CHECK ((accepted >= 0)),
    CONSTRAINT problem_stats_accepted_lte_attempts CHECK ((accepted <= attempts)),
    CONSTRAINT problem_stats_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT problem_stats_distinct_attempters_check CHECK ((distinct_attempters >= 0)),
    CONSTRAINT problem_stats_distinct_solvers_check CHECK ((distinct_solvers >= 0)),
    CONSTRAINT problem_stats_language_check CHECK ((length(language) <= 24)),
    CONSTRAINT problem_stats_problem_id_check CHECK (((length(problem_id) >= 1) AND (length(problem_id) <= 200))),
    CONSTRAINT problem_stats_runtime_samples_check CHECK ((runtime_samples >= 0)),
    CONSTRAINT problem_stats_solvers_lte_attempters CHECK ((distinct_solvers <= distinct_attempters))
);

CREATE TABLE public.problem_stats_dirty (
    problem_id text NOT NULL,
    touched_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE public.problem_stats_refresh (
    singleton boolean DEFAULT true NOT NULL,
    watermark timestamp with time zone DEFAULT '-infinity'::timestamp with time zone NOT NULL,
    refreshed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT problem_stats_refresh_singleton_check CHECK (singleton)
);

CREATE TABLE public.problem_submissions (
    id uuid NOT NULL,
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    language text DEFAULT 'go'::text NOT NULL,
    verdict text NOT NULL,
    code text DEFAULT ''::text NOT NULL,
    cases_passed integer DEFAULT 0 NOT NULL,
    cases_total integer DEFAULT 0 NOT NULL,
    runtime_ms integer,
    content_version text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ingested_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT problem_submissions_cases_check CHECK ((cases_passed <= cases_total)),
    CONSTRAINT problem_submissions_cases_passed_check CHECK ((cases_passed >= 0)),
    CONSTRAINT problem_submissions_cases_total_check CHECK ((cases_total >= 0)),
    CONSTRAINT problem_submissions_code_check CHECK ((octet_length(code) <= 65536)),
    CONSTRAINT problem_submissions_content_version_check CHECK ((length(content_version) <= 80)),
    CONSTRAINT problem_submissions_language_check CHECK (((length(language) >= 1) AND (length(language) <= 24))),
    CONSTRAINT problem_submissions_problem_id_check CHECK (((length(problem_id) >= 1) AND (length(problem_id) <= 200))),
    CONSTRAINT problem_submissions_runtime_ms_check CHECK (((runtime_ms IS NULL) OR (runtime_ms >= 0))),
    CONSTRAINT problem_submissions_verdict_check CHECK ((verdict = ANY (ARRAY['accepted'::text, 'wrong_answer'::text, 'runtime_error'::text, 'compile_error'::text, 'timeout'::text, 'error'::text])))
);

CREATE TABLE public.problem_tags (
    problem_id text NOT NULL,
    tag_id text NOT NULL
);

CREATE TABLE public.problem_verifications (
    item_id text NOT NULL,
    verified boolean DEFAULT true NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    verified_at timestamp with time zone,
    verified_by_profile_id uuid,
    verified_by_email text,
    version bigint DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT problem_verifications_item_id_check CHECK (((char_length(item_id) >= 1) AND (char_length(item_id) <= 200))),
    CONSTRAINT problem_verifications_note_check CHECK ((char_length(note) <= 500)),
    CONSTRAINT problem_verifications_verified_at_check CHECK (((NOT verified) OR (verified_at IS NOT NULL))),
    CONSTRAINT problem_verifications_version_check CHECK ((version >= 1))
);

CREATE TABLE public.problems (
    id text NOT NULL,
    title text NOT NULL,
    difficulty text DEFAULT 'Medium'::text NOT NULL,
    summary text,
    pattern text,
    visual text,
    time_complexity text,
    space_complexity text,
    source_url text,
    region_id text,
    narrative text,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    svg text,
    icon text,
    plugin_id text,
    archived_at timestamp with time zone,
    gist text,
    extension_pack_id text,
    extension_doodles jsonb,
    CONSTRAINT problems_difficulty_check CHECK ((difficulty = ANY (ARRAY['Easy'::text, 'Medium'::text, 'Hard'::text]))),
    CONSTRAINT problems_extension_doodles_owner CHECK (((extension_doodles IS NULL) OR ((extension_pack_id IS NOT NULL) AND (jsonb_typeof(extension_doodles) = 'object'::text))))
);

CREATE TABLE public.profile_achievements (
    profile_id uuid NOT NULL,
    achievement_id text NOT NULL,
    unlocked_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.quiz_choices (
    id text NOT NULL,
    question_id text NOT NULL,
    label text NOT NULL,
    is_correct boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.quiz_questions (
    id text NOT NULL,
    problem_id text,
    prompt text NOT NULL,
    explain text,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    difficulty text,
    CONSTRAINT quiz_questions_difficulty_check CHECK (((difficulty IS NULL) OR (difficulty = ANY (ARRAY['Easy'::text, 'Medium'::text, 'Hard'::text]))))
);

CREATE TABLE public.review_schedule (
    profile_id uuid NOT NULL,
    problem_id text NOT NULL,
    due timestamp with time zone NOT NULL,
    interval_days integer DEFAULT 0 NOT NULL,
    reps integer DEFAULT 0 NOT NULL,
    fsrs jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT review_schedule_interval_days_check CHECK ((interval_days >= 0)),
    CONSTRAINT review_schedule_reps_check CHECK ((reps >= 0))
);

CREATE TABLE public.rooms (
    code text NOT NULL,
    host_profile_id uuid,
    title text,
    game_id text,
    mode text DEFAULT 'duel'::text NOT NULL,
    capacity integer DEFAULT 2 NOT NULL,
    is_public boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_active_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT rooms_capacity_check CHECK (((capacity >= 2) AND (capacity <= 8))),
    CONSTRAINT rooms_mode_check CHECK ((mode = ANY (ARRAY['duel'::text, 'ffa'::text, 'tournament'::text])))
);

CREATE TABLE public.run_token_mints (
    profile_id uuid NOT NULL,
    day date NOT NULL,
    count integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT run_token_mints_count_check CHECK ((count >= 0))
);

CREATE TABLE public.solutions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    problem_id text NOT NULL,
    language text DEFAULT 'go'::text NOT NULL,
    file text DEFAULT 'solution'::text NOT NULL,
    code text NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    method_summary text,
    method_time_complexity text,
    method_space_complexity text,
    approach_id text,
    approach_label text,
    CONSTRAINT solutions_language_check CHECK ((language = ANY (ARRAY['go'::text, 'python'::text, 'java'::text, 'typescript'::text, 'javascript'::text, 'cpp'::text, 'rust'::text, 'sql'::text])))
);

CREATE TABLE public.story_regions (
    id text NOT NULL,
    course_id text NOT NULL,
    code_name text,
    title text NOT NULL,
    subtitle text,
    blurb text,
    sort_order integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.study_events (
    id uuid NOT NULL,
    profile_id uuid NOT NULL,
    kind text NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.study_group_members (
    cohort_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.study_group_passes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cohort_name text NOT NULL,
    creator_id uuid NOT NULL,
    invite_code text NOT NULL,
    required_members integer DEFAULT 3 NOT NULL,
    current_members integer DEFAULT 1 NOT NULL,
    unlocked_at timestamp with time zone,
    expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.tags (
    id text NOT NULL,
    label text,
    color text
);

CREATE TABLE public.tech_skill_categories (
    id text NOT NULL,
    title text NOT NULL,
    summary text,
    icon text,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.tech_skill_category_map (
    skill_id text NOT NULL,
    category_id text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.tech_skill_relations (
    from_id text NOT NULL,
    to_id text NOT NULL,
    kind text DEFAULT 'related'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.tech_skills (
    id text NOT NULL,
    name text NOT NULL,
    lexicon_name text,
    kind text DEFAULT 'skill'::text NOT NULL,
    aliases text[] DEFAULT '{}'::text[] NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    description text,
    usage_examples jsonb DEFAULT '[]'::jsonb NOT NULL,
    review_points jsonb DEFAULT '[]'::jsonb NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    icon text,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    when_to_use jsonb DEFAULT '[]'::jsonb NOT NULL,
    when_not jsonb DEFAULT '[]'::jsonb NOT NULL,
    pitfalls jsonb DEFAULT '[]'::jsonb NOT NULL,
    interview_angles jsonb DEFAULT '[]'::jsonb NOT NULL,
    cheat_sheet jsonb DEFAULT '[]'::jsonb NOT NULL,
    docs_url text DEFAULT ''::text NOT NULL,
    production_checklist jsonb DEFAULT '[]'::jsonb NOT NULL
);

CREATE TABLE public.topics (
    id text NOT NULL,
    course_id text NOT NULL,
    title text NOT NULL,
    summary text,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    extension_pack_id text
);

CREATE TABLE public.typealong_progress (
    profile_id uuid NOT NULL,
    item_id text NOT NULL,
    best_progress real DEFAULT 0 NOT NULL,
    required boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT typealong_progress_best_check CHECK (((best_progress >= (0)::double precision) AND (best_progress <= (1)::double precision))),
    CONSTRAINT typealong_progress_item_id_check CHECK (((length(btrim(item_id)) > 0) AND (length(item_id) <= 200)))
);

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.assessment_results
    ADD CONSTRAINT assessment_results_pkey PRIMARY KEY (profile_id, checkpoint_id);

ALTER TABLE ONLY public.bookmarks
    ADD CONSTRAINT bookmarks_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.browse_categories
    ADD CONSTRAINT browse_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.browse_category_sources
    ADD CONSTRAINT browse_category_sources_pkey PRIMARY KEY (category_id, course_id);

ALTER TABLE ONLY public.browse_track_categories
    ADD CONSTRAINT browse_track_categories_pkey PRIMARY KEY (track_id, category_id);

ALTER TABLE ONLY public.browse_tracks
    ADD CONSTRAINT browse_tracks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.code_drafts
    ADD CONSTRAINT code_drafts_pkey PRIMARY KEY (profile_id, item_id, language);

ALTER TABLE ONLY public.content_item_revisions
    ADD CONSTRAINT content_item_revisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.content_reactions
    ADD CONSTRAINT content_reactions_pkey PRIMARY KEY (profile_id, entity_type, entity_id);

ALTER TABLE ONLY public.course_enrollments
    ADD CONSTRAINT course_enrollments_pkey PRIMARY KEY (profile_id, course_id);

ALTER TABLE ONLY public.courses
    ADD CONSTRAINT courses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.credential_anchor_leaves
    ADD CONSTRAINT credential_anchor_leaves_anchor_id_leaf_index_key UNIQUE (anchor_id, leaf_index);

ALTER TABLE ONLY public.credential_anchor_leaves
    ADD CONSTRAINT credential_anchor_leaves_pkey PRIMARY KEY (anchor_id, credential_id);

ALTER TABLE ONLY public.credential_anchors
    ADD CONSTRAINT credential_anchors_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.credential_evidence
    ADD CONSTRAINT credential_evidence_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.credential_evidence
    ADD CONSTRAINT credential_evidence_profile_id_subject_kind_subject_id_cont_key UNIQUE (profile_id, subject_kind, subject_id, content_version);

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_public_slug_key UNIQUE (public_slug);

ALTER TABLE ONLY public.daily_challenge_attempts
    ADD CONSTRAINT daily_challenge_attempts_pkey PRIMARY KEY (nonce);

ALTER TABLE ONLY public.daily_challenge_scores
    ADD CONSTRAINT daily_challenge_scores_pkey PRIMARY KEY (challenge_date, profile_id);

ALTER TABLE ONLY public.daily_challenges
    ADD CONSTRAINT daily_challenges_pkey PRIMARY KEY (challenge_date);

ALTER TABLE ONLY public.erp_learning_sync_watermarks
    ADD CONSTRAINT erp_learning_sync_watermarks_pkey PRIMARY KEY (source);

ALTER TABLE ONLY public.ext_study_journal_entries
    ADD CONSTRAINT ext_study_journal_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ext_study_journal_entries
    ADD CONSTRAINT ext_study_journal_entries_profile_id_item_id_key UNIQUE (profile_id, item_id);

ALTER TABLE ONLY public.extension_account_storage
    ADD CONSTRAINT extension_account_storage_pkey PRIMARY KEY (profile_id, extension_id, key);

ALTER TABLE ONLY public.extension_catalog_state
    ADD CONSTRAINT extension_catalog_state_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY public.extension_course_migrations
    ADD CONSTRAINT extension_course_migrations_pkey PRIMARY KEY (pack_id, migration_id);

ALTER TABLE ONLY public.game_stats
    ADD CONSTRAINT game_stats_pkey PRIMARY KEY (profile_id, game_id);

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.item_aliases
    ADD CONSTRAINT item_aliases_pkey PRIMARY KEY (retired_id);

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learner_memory_language_progress
    ADD CONSTRAINT learner_memory_language_progress_pkey PRIMARY KEY (profile_id, content_version);

ALTER TABLE ONLY public.learner_problem_tags
    ADD CONSTRAINT learner_problem_tags_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.learner_synced_records
    ADD CONSTRAINT learner_synced_records_pkey PRIMARY KEY (profile_id, collection, record_key);

ALTER TABLE ONLY public.learning_activity_days
    ADD CONSTRAINT learning_activity_days_pkey PRIMARY KEY (profile_id, day, kind);

ALTER TABLE ONLY public.learning_ai_audit
    ADD CONSTRAINT learning_ai_audit_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_ai_audit
    ADD CONSTRAINT learning_ai_audit_profile_id_request_id_key UNIQUE (profile_id, request_id);

ALTER TABLE ONLY public.learning_ai_daily_usage
    ADD CONSTRAINT learning_ai_daily_usage_pkey PRIMARY KEY (profile_id, usage_day);

ALTER TABLE ONLY public.learning_ai_hint_progress
    ADD CONSTRAINT learning_ai_hint_progress_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.learning_ai_saved_replies
    ADD CONSTRAINT learning_ai_saved_replies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_ai_saved_replies
    ADD CONSTRAINT learning_ai_saved_replies_profile_id_cache_key_key UNIQUE (profile_id, cache_key);

ALTER TABLE ONLY public.learning_ai_shared_replies
    ADD CONSTRAINT learning_ai_shared_replies_pkey PRIMARY KEY (cache_key);

ALTER TABLE ONLY public.learning_assignments
    ADD CONSTRAINT learning_assignments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_coaching_notes
    ADD CONSTRAINT learning_coaching_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_coaching_shares
    ADD CONSTRAINT learning_coaching_shares_pkey PRIMARY KEY (learner_profile_id, educator_profile_id);

ALTER TABLE ONLY public.learning_daily_challenges
    ADD CONSTRAINT learning_daily_challenges_pkey PRIMARY KEY (challenge_date);

ALTER TABLE ONLY public.learning_daily_completions
    ADD CONSTRAINT learning_daily_completions_pkey PRIMARY KEY (challenge_date, profile_id);

ALTER TABLE ONLY public.learning_drip_preferences
    ADD CONSTRAINT learning_drip_preferences_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.learning_email_preference_changes
    ADD CONSTRAINT learning_email_preference_changes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_engagement_email_preferences
    ADD CONSTRAINT learning_engagement_email_preferences_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.learning_engagement_email_preferences
    ADD CONSTRAINT learning_engagement_email_preferences_unsubscribe_token_key UNIQUE (unsubscribe_token);

ALTER TABLE ONLY public.learning_guest_import_replays
    ADD CONSTRAINT learning_guest_import_replays_pkey PRIMARY KEY (profile_id, idempotency_key);

ALTER TABLE ONLY public.learning_lifecycle_mail
    ADD CONSTRAINT learning_lifecycle_mail_pkey PRIMARY KEY (profile_id, kind, sent_on);

ALTER TABLE ONLY public.learning_memory_decay_alert_log
    ADD CONSTRAINT learning_memory_decay_alert_log_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_memory_decay_telemetry
    ADD CONSTRAINT learning_memory_decay_telemetry_pkey PRIMARY KEY (profile_id, room_slug);

ALTER TABLE ONLY public.learning_mistake_journal
    ADD CONSTRAINT learning_mistake_journal_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.learning_notes
    ADD CONSTRAINT learning_notes_pkey PRIMARY KEY (profile_id, item_id, kind);

ALTER TABLE ONLY public.learning_onboarding_drip
    ADD CONSTRAINT learning_onboarding_drip_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.learning_reminder_digests
    ADD CONSTRAINT learning_reminder_digests_pkey PRIMARY KEY (profile_id, local_date);

ALTER TABLE ONLY public.learning_reminder_preferences
    ADD CONSTRAINT learning_reminder_preferences_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.learning_run_challenges
    ADD CONSTRAINT learning_run_challenges_pkey PRIMARY KEY (nonce_hash);

ALTER TABLE ONLY public.learning_skill_evidence
    ADD CONSTRAINT learning_skill_evidence_pkey PRIMARY KEY (attempt_id, skill_ordinal);

ALTER TABLE ONLY public.learning_streak_freezes
    ADD CONSTRAINT learning_streak_freezes_pkey PRIMARY KEY (profile_id, freeze_date);

ALTER TABLE ONLY public.learning_sync_tombstones
    ADD CONSTRAINT learning_sync_tombstones_pkey PRIMARY KEY (profile_id, collection, item_id, variant);

ALTER TABLE ONLY public.learning_winback_offer
    ADD CONSTRAINT learning_winback_offer_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.learning_xp_events
    ADD CONSTRAINT learning_xp_events_pkey PRIMARY KEY (profile_id, earned_on, source);

ALTER TABLE ONLY public.learning_year_offer
    ADD CONSTRAINT learning_year_offer_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.lesson_reads
    ADD CONSTRAINT lesson_reads_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.match_participants
    ADD CONSTRAINT match_participants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.matches
    ADD CONSTRAINT matches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.memory_house_tours
    ADD CONSTRAINT memory_house_tours_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.memory_room_annotations
    ADD CONSTRAINT memory_room_annotations_item_id_room_id_asset_key_key UNIQUE (item_id, room_id, asset_key);

ALTER TABLE ONLY public.memory_room_annotations
    ADD CONSTRAINT memory_room_annotations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.memory_room_assets
    ADD CONSTRAINT memory_room_assets_asset_key_key UNIQUE (asset_key);

ALTER TABLE ONLY public.memory_room_assets
    ADD CONSTRAINT memory_room_assets_logical_path_key UNIQUE (logical_path);

ALTER TABLE ONLY public.memory_room_assets
    ADD CONSTRAINT memory_room_assets_pkey PRIMARY KEY (item_id, room_id);

ALTER TABLE ONLY public.memory_room_assets
    ADD CONSTRAINT memory_room_assets_source_image_path_key UNIQUE (source_image_path);

ALTER TABLE ONLY public.memory_room_choices
    ADD CONSTRAINT memory_room_choices_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.memory_room_drill_scores
    ADD CONSTRAINT memory_room_drill_scores_pkey PRIMARY KEY (profile_id, item_id, kind, score_at);

ALTER TABLE ONLY public.memory_room_overrides
    ADD CONSTRAINT memory_room_overrides_item_id_room_id_key UNIQUE (item_id, room_id);

ALTER TABLE ONLY public.memory_room_overrides
    ADD CONSTRAINT memory_room_overrides_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.memory_room_recall_attempts
    ADD CONSTRAINT memory_room_recall_attempts_pkey PRIMARY KEY (profile_id, item_id, attempt_at);

ALTER TABLE ONLY public.memory_room_similar
    ADD CONSTRAINT memory_room_similar_pkey PRIMARY KEY (source_item_id, target_item_id);

ALTER TABLE ONLY public.memory_room_specs
    ADD CONSTRAINT memory_room_specs_pkey PRIMARY KEY (item_id);

ALTER TABLE ONLY public.memory_room_study_notes
    ADD CONSTRAINT memory_room_study_notes_pkey PRIMARY KEY (profile_id, item_id);

ALTER TABLE ONLY public.memory_scene_display
    ADD CONSTRAINT memory_scene_display_pkey PRIMARY KEY (problem_id, scene_id);

ALTER TABLE ONLY public.memory_scene_images
    ADD CONSTRAINT memory_scene_images_pkey PRIMARY KEY (sha256);

ALTER TABLE ONLY public.memory_scene_overrides
    ADD CONSTRAINT memory_scene_overrides_pkey PRIMARY KEY (problem_id, scene_id);

ALTER TABLE ONLY public.memory_scene_preferences
    ADD CONSTRAINT memory_scene_preferences_pkey PRIMARY KEY (profile_id, problem_id, scene_id);

ALTER TABLE ONLY public.memory_scene_retirements
    ADD CONSTRAINT memory_scene_retirements_pkey PRIMARY KEY (problem_id, scene_id);

ALTER TABLE ONLY public.orbit_comments
    ADD CONSTRAINT orbit_comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.orbit_reactions
    ADD CONSTRAINT orbit_reactions_pkey PRIMARY KEY (entity_type, entity_id, profile_id);

ALTER TABLE ONLY public.pattern_cards
    ADD CONSTRAINT pattern_cards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.plan_template_items
    ADD CONSTRAINT plan_template_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.plan_templates
    ADD CONSTRAINT plan_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prep_plan_items
    ADD CONSTRAINT prep_plan_items_pkey PRIMARY KEY (plan_id, item_id);

ALTER TABLE ONLY public.prep_plans
    ADD CONSTRAINT prep_plans_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.problem_animations
    ADD CONSTRAINT problem_animations_pkey PRIMARY KEY (problem_id, animation_id);

ALTER TABLE ONLY public.problem_attempts
    ADD CONSTRAINT problem_attempts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.problem_memory_cards
    ADD CONSTRAINT problem_memory_cards_pkey PRIMARY KEY (profile_id, problem_id);

ALTER TABLE ONLY public.problem_progress
    ADD CONSTRAINT problem_progress_pkey PRIMARY KEY (profile_id, problem_id);

ALTER TABLE ONLY public.problem_stats
    ADD CONSTRAINT problem_stats_pkey PRIMARY KEY (problem_id, language);

ALTER TABLE ONLY public.problem_stats_dirty
    ADD CONSTRAINT problem_stats_dirty_pkey PRIMARY KEY (problem_id);

ALTER TABLE ONLY public.problem_stats_refresh
    ADD CONSTRAINT problem_stats_refresh_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY public.problem_submissions
    ADD CONSTRAINT problem_submissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.problem_tags
    ADD CONSTRAINT problem_tags_pkey PRIMARY KEY (problem_id, tag_id);

ALTER TABLE ONLY public.problem_verifications
    ADD CONSTRAINT problem_verifications_pkey PRIMARY KEY (item_id);

ALTER TABLE ONLY public.problems
    ADD CONSTRAINT problems_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profile_achievements
    ADD CONSTRAINT profile_achievements_pkey PRIMARY KEY (profile_id, achievement_id);

ALTER TABLE ONLY public.quiz_choices
    ADD CONSTRAINT quiz_choices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quiz_questions
    ADD CONSTRAINT quiz_questions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.review_schedule
    ADD CONSTRAINT review_schedule_pkey PRIMARY KEY (profile_id, problem_id);

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (code);

ALTER TABLE ONLY public.run_token_mints
    ADD CONSTRAINT run_token_mints_pkey PRIMARY KEY (profile_id, day);

ALTER TABLE ONLY public.solutions
    ADD CONSTRAINT solutions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.solutions
    ADD CONSTRAINT solutions_problem_id_language_file_key UNIQUE (problem_id, language, file);

ALTER TABLE ONLY public.story_regions
    ADD CONSTRAINT story_regions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.study_events
    ADD CONSTRAINT study_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.study_group_members
    ADD CONSTRAINT study_group_members_pkey PRIMARY KEY (cohort_id, profile_id);

ALTER TABLE ONLY public.study_group_passes
    ADD CONSTRAINT study_group_passes_invite_code_key UNIQUE (invite_code);

ALTER TABLE ONLY public.study_group_passes
    ADD CONSTRAINT study_group_passes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tech_skill_categories
    ADD CONSTRAINT tech_skill_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tech_skill_category_map
    ADD CONSTRAINT tech_skill_category_map_pkey PRIMARY KEY (skill_id, category_id);

ALTER TABLE ONLY public.tech_skill_relations
    ADD CONSTRAINT tech_skill_relations_pkey PRIMARY KEY (from_id, to_id, kind);

ALTER TABLE ONLY public.tech_skills
    ADD CONSTRAINT tech_skills_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_id_course_id_key UNIQUE (id, course_id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.typealong_progress
    ADD CONSTRAINT typealong_progress_pkey PRIMARY KEY (profile_id, item_id);

CREATE INDEX achievements_scope_idx ON public.achievements USING btree (scope, sort_order);

CREATE INDEX browse_categories_active_sort_idx ON public.browse_categories USING btree (sort_order, id) WHERE (archived_at IS NULL);

CREATE INDEX browse_category_sources_category_idx ON public.browse_category_sources USING btree (category_id, sort_order);

CREATE INDEX browse_track_categories_track_idx ON public.browse_track_categories USING btree (track_id, sort_order);

CREATE INDEX code_drafts_profile_idx ON public.code_drafts USING btree (profile_id, updated_at DESC);

CREATE INDEX content_item_revisions_item_idx ON public.content_item_revisions USING btree (item_id, created_at DESC, id DESC);

CREATE INDEX content_reactions_entity_idx ON public.content_reactions USING btree (entity_type, entity_id, reaction);

CREATE INDEX content_reactions_scene_tally_idx ON public.content_reactions USING btree (split_part(entity_id, ':'::text, 1), split_part(entity_id, ':'::text, 2), reaction) INCLUDE (entity_id) WHERE (entity_type = 'scene'::text);

CREATE INDEX courses_active_sort_idx ON public.courses USING btree (sort_order, id) WHERE (archived_at IS NULL);

CREATE INDEX credential_anchor_leaves_credential_idx ON public.credential_anchor_leaves USING btree (credential_id);

CREATE UNIQUE INDEX credential_anchor_leaves_revision_key ON public.credential_anchor_leaves USING btree (credential_id, evidence_hash) WHERE (evidence_hash IS NOT NULL);

CREATE INDEX credential_anchors_status_idx ON public.credential_anchors USING btree (status, created_at DESC);

CREATE INDEX credential_evidence_profile_idx ON public.credential_evidence USING btree (profile_id, created_at DESC);

CREATE INDEX credentials_attester_idx ON public.credentials USING btree (attested_by_profile_id) WHERE (attested_by_profile_id IS NOT NULL);

CREATE INDEX credentials_evidence_idx ON public.credentials USING btree (evidence_id);

CREATE UNIQUE INDEX credentials_holder_evidence_key ON public.credentials USING btree (profile_id, evidence_id);

CREATE INDEX credentials_profile_idx ON public.credentials USING btree (profile_id, issued_at DESC);

CREATE INDEX daily_challenge_attempts_created_at_idx ON public.daily_challenge_attempts USING btree (created_at);

CREATE INDEX daily_challenge_attempts_profile_idx ON public.daily_challenge_attempts USING btree (profile_id, challenge_date DESC);

CREATE INDEX daily_challenge_scores_profile_idx ON public.daily_challenge_scores USING btree (profile_id);

CREATE INDEX game_stats_leaderboard_idx ON public.game_stats USING btree (game_id, mmr DESC);

CREATE INDEX games_search_idx ON public.games USING gin (search_vector);

CREATE INDEX games_title_trgm_idx ON public.games USING gin (title public.gin_trgm_ops);

CREATE INDEX idx_ext_study_journal_entries_profile_updated ON public.ext_study_journal_entries USING btree (profile_id, updated_at DESC);

CREATE INDEX items_active_topic_idx ON public.items USING btree (topic_id, sort_order) WHERE (archived_at IS NULL);

CREATE INDEX items_course_idx ON public.items USING btree (course_id, sort_order);

CREATE INDEX items_needs_embedding_idx ON public.items USING btree (topic_id) WHERE ((archived_at IS NULL) AND (embedding_dimensions = 0));

CREATE INDEX items_problem_idx ON public.items USING btree (problem_id);

CREATE INDEX items_published_catalog_idx ON public.items USING btree (topic_id, sort_order, id) WHERE ((archived_at IS NULL) AND (published_at IS NOT NULL));

CREATE INDEX items_published_course_idx ON public.items USING btree (course_id) WHERE ((archived_at IS NULL) AND (published_at IS NOT NULL));

CREATE INDEX items_topic_idx ON public.items USING btree (topic_id, sort_order);

CREATE INDEX learner_memory_language_progress_updated_idx ON public.learner_memory_language_progress USING btree (profile_id, updated_at DESC);

CREATE INDEX learner_problem_tags_profile_updated_idx ON public.learner_problem_tags USING btree (profile_id, updated_at DESC);

CREATE INDEX learning_activity_days_day_idx ON public.learning_activity_days USING btree (day);

CREATE INDEX learning_activity_days_first_at_idx ON public.learning_activity_days USING btree (first_at);

CREATE INDEX learning_ai_audit_profile_time_idx ON public.learning_ai_audit USING btree (profile_id, requested_at DESC);

CREATE INDEX learning_ai_saved_replies_profile_item_time_idx ON public.learning_ai_saved_replies USING btree (profile_id, item_id, updated_at DESC);

CREATE INDEX learning_ai_shared_replies_item_idx ON public.learning_ai_shared_replies USING btree (item_id, created_at DESC);

CREATE INDEX learning_assignments_educator_created_page_idx ON public.learning_assignments USING btree (educator_profile_id, learner_profile_id, created_at DESC, id DESC);

CREATE INDEX learning_assignments_educator_idx ON public.learning_assignments USING btree (educator_profile_id, learner_profile_id, updated_at DESC);

CREATE INDEX learning_assignments_learner_created_page_idx ON public.learning_assignments USING btree (learner_profile_id, created_at DESC, id DESC);

CREATE INDEX learning_assignments_learner_idx ON public.learning_assignments USING btree (learner_profile_id, status, due_at);

CREATE INDEX learning_coaching_notes_pair_created_page_idx ON public.learning_coaching_notes USING btree (educator_profile_id, learner_profile_id, created_at DESC, id DESC);

CREATE INDEX learning_coaching_notes_pair_idx ON public.learning_coaching_notes USING btree (educator_profile_id, learner_profile_id, updated_at DESC);

CREATE INDEX learning_coaching_shares_educator_idx ON public.learning_coaching_shares USING btree (educator_profile_id, updated_at DESC);

CREATE INDEX learning_daily_completions_profile_idx ON public.learning_daily_completions USING btree (profile_id, challenge_date DESC);

CREATE UNIQUE INDEX learning_drip_preferences_token_uidx ON public.learning_drip_preferences USING btree (unsubscribe_token);

CREATE INDEX learning_email_preference_changes_profile_idx ON public.learning_email_preference_changes USING btree (profile_id, created_at DESC);

CREATE INDEX learning_email_preference_changes_time_idx ON public.learning_email_preference_changes USING btree (created_at DESC, category, opted_in);

CREATE INDEX learning_engagement_email_progress_idx ON public.learning_engagement_email_preferences USING btree (profile_id) WHERE progress_summary;

CREATE INDEX learning_memory_decay_due_idx ON public.learning_memory_decay_telemetry USING btree (decay_alert_due_at) WHERE (decay_alert_sent_at IS NULL);

CREATE INDEX learning_memory_decay_log_profile_idx ON public.learning_memory_decay_alert_log USING btree (profile_id, sent_at DESC);

CREATE INDEX learning_memory_decay_profile_idx ON public.learning_memory_decay_telemetry USING btree (profile_id, last_reviewed_at DESC);

CREATE INDEX learning_mistake_journal_due_idx ON public.learning_mistake_journal USING btree (profile_id, resolved_at, next_review_at);

CREATE INDEX learning_notes_profile_idx ON public.learning_notes USING btree (profile_id, updated_at DESC);

CREATE INDEX learning_onboarding_drip_day14_due_idx ON public.learning_onboarding_drip USING btree (day14_due_at) WHERE ((day14_sent_at IS NULL) AND (day14_due_at IS NOT NULL));

CREATE INDEX learning_onboarding_drip_day7_due_idx ON public.learning_onboarding_drip USING btree (day7_due_at) WHERE ((day7_sent_at IS NULL) AND (day7_due_at IS NOT NULL));

CREATE INDEX learning_onboarding_drip_recall_due_idx ON public.learning_onboarding_drip USING btree (recall_due_at) WHERE (recall_sent_at IS NULL);

CREATE INDEX learning_onboarding_drip_timeline_due_idx ON public.learning_onboarding_drip USING btree (timeline_due_at) WHERE (timeline_sent_at IS NULL);

CREATE INDEX learning_reminder_digests_created_idx ON public.learning_reminder_digests USING btree (created_at);

CREATE INDEX learning_reminder_preferences_optin_idx ON public.learning_reminder_preferences USING btree (profile_id) WHERE opted_in;

CREATE UNIQUE INDEX learning_reminder_preferences_token_uidx ON public.learning_reminder_preferences USING btree (unsubscribe_token);

CREATE INDEX learning_run_challenges_profile_consumed_idx ON public.learning_run_challenges USING btree (profile_id, consumed_at) WHERE (consumed_at IS NOT NULL);

CREATE INDEX learning_run_challenges_profile_pending_idx ON public.learning_run_challenges USING btree (profile_id, expires_at) WHERE (consumed_at IS NULL);

CREATE UNIQUE INDEX learning_run_challenges_result_jti_uidx ON public.learning_run_challenges USING btree (result_jti) WHERE (result_jti IS NOT NULL);

CREATE INDEX learning_skill_evidence_profile_created_idx ON public.learning_skill_evidence USING btree (profile_id, created_at DESC) INCLUDE (skill_id, score);

CREATE INDEX learning_skill_evidence_representative_idx ON public.learning_skill_evidence USING btree (profile_id, skill_id, score, created_at DESC) INCLUDE (problem_id);

CREATE INDEX learning_streak_freezes_profile_idx ON public.learning_streak_freezes USING btree (profile_id, freeze_date DESC);

CREATE INDEX learning_sync_tombstones_recent_idx ON public.learning_sync_tombstones USING btree (profile_id, collection, deleted_at DESC);

CREATE INDEX learning_xp_events_profile_idx ON public.learning_xp_events USING btree (profile_id, earned_on DESC);

CREATE INDEX matches_ended_at_idx ON public.matches USING btree (ended_at DESC);

CREATE INDEX matches_game_ended_idx ON public.matches USING btree (game_id, ended_at DESC);

CREATE INDEX memory_room_annotations_item_idx ON public.memory_room_annotations USING btree (item_id, room_id);

CREATE INDEX memory_room_choices_profile_idx ON public.memory_room_choices USING btree (profile_id, updated_at DESC);

CREATE INDEX memory_room_overrides_item_idx ON public.memory_room_overrides USING btree (item_id, sort_order);

CREATE UNIQUE INDEX memory_room_overrides_one_default_per_item ON public.memory_room_overrides USING btree (item_id) WHERE is_default;

CREATE INDEX memory_room_overrides_review_queue_idx ON public.memory_room_overrides USING btree (status_changed_at) WHERE (publish_status = 'in_review'::text);

CREATE INDEX memory_room_similar_source_score_idx ON public.memory_room_similar USING btree (source_item_id, score DESC);

CREATE INDEX memory_room_specs_anchor_beacon_idx ON public.memory_room_specs USING btree (anchor_beacon) WHERE (anchor_beacon IS NOT NULL);

CREATE INDEX memory_room_specs_anchor_owner_idx ON public.memory_room_specs USING btree (anchor_owner) WHERE (anchor_owner IS NOT NULL);

CREATE INDEX memory_room_specs_kit_idx ON public.memory_room_specs USING btree (kit);

CREATE INDEX memory_room_specs_setting_idx ON public.memory_room_specs USING btree (setting);

CREATE INDEX memory_room_study_notes_profile_idx ON public.memory_room_study_notes USING btree (profile_id, updated_at DESC);

CREATE UNIQUE INDEX memory_scene_display_one_default_per_problem ON public.memory_scene_display USING btree (problem_id) WHERE is_default;

CREATE INDEX memory_scene_display_problem_idx ON public.memory_scene_display USING btree (problem_id, sort_order);

CREATE INDEX memory_scene_images_created_idx ON public.memory_scene_images USING btree (created_at DESC);

CREATE INDEX memory_scene_overrides_topic_idx ON public.memory_scene_overrides USING btree (topic_id, problem_id, scene_id);

CREATE UNIQUE INDEX memory_scene_preferences_one_default_per_problem ON public.memory_scene_preferences USING btree (profile_id, problem_id) WHERE (is_default = true);

CREATE INDEX memory_scene_preferences_problem_scene_idx ON public.memory_scene_preferences USING btree (problem_id, scene_id) WHERE (reaction <> ''::text);

CREATE INDEX memory_scene_preferences_profile_idx ON public.memory_scene_preferences USING btree (profile_id, updated_at DESC);

CREATE INDEX memory_scene_retirements_topic_idx ON public.memory_scene_retirements USING btree (topic_id, problem_id, retired_at DESC);

CREATE INDEX mp_match_idx ON public.match_participants USING btree (match_id);

CREATE INDEX mp_profile_idx ON public.match_participants USING btree (profile_id, created_at DESC);

CREATE INDEX orbit_comments_profile_idx ON public.orbit_comments USING btree (profile_id, created_at DESC);

CREATE INDEX orbit_comments_thread_idx ON public.orbit_comments USING btree (entity_type, entity_id, created_at DESC, id DESC) WHERE (deleted_at IS NULL);

CREATE INDEX orbit_reactions_entity_idx ON public.orbit_reactions USING btree (entity_type, entity_id, reaction, updated_at DESC);

CREATE UNIQUE INDEX plan_template_items_template_item_uidx ON public.plan_template_items USING btree (template_id, item_id);

CREATE INDEX plan_template_items_tpl_idx ON public.plan_template_items USING btree (template_id, "position");

CREATE INDEX plan_templates_admin_lifecycle_idx ON public.plan_templates USING btree (archived_at, published_at, sort_order, id);

CREATE UNIQUE INDEX plan_templates_free_set_uidx ON public.plan_templates USING btree (is_free_set) WHERE is_free_set;

CREATE INDEX prep_plan_items_plan_idx ON public.prep_plan_items USING btree (plan_id, "position");

CREATE INDEX prep_plans_owner_idx ON public.prep_plans USING btree (owner_profile_id, created_at DESC);

CREATE INDEX prep_plans_search_idx ON public.prep_plans USING gin (search_vector);

CREATE INDEX prep_plans_source_template_idx ON public.prep_plans USING btree (source_template_id) WHERE (source_template_id IS NOT NULL);

CREATE INDEX prep_plans_title_trgm_idx ON public.prep_plans USING gin (title public.gin_trgm_ops);

CREATE INDEX problem_animations_problem_idx ON public.problem_animations USING btree (problem_id, sort_order);

CREATE INDEX problem_attempts_created_idx ON public.problem_attempts USING btree (created_at DESC);

CREATE INDEX problem_attempts_problem_idx ON public.problem_attempts USING btree (profile_id, problem_id, created_at DESC);

CREATE INDEX problem_attempts_problem_incorrect_created_idx ON public.problem_attempts USING btree (problem_id, created_at DESC) WHERE (correct = false);

CREATE INDEX problem_attempts_profile_idx ON public.problem_attempts USING btree (profile_id, created_at DESC);

CREATE INDEX problem_attempts_profile_kind_created_at_idx ON public.problem_attempts USING btree (profile_id, kind, created_at DESC);

CREATE INDEX problem_attempts_profile_mistakes_page_idx ON public.problem_attempts USING btree (profile_id, created_at DESC, id DESC) WHERE (correct = false);

CREATE INDEX problem_memory_cards_profile_idx ON public.problem_memory_cards USING btree (profile_id, updated_at DESC);

CREATE INDEX problem_progress_profile_idx ON public.problem_progress USING btree (profile_id, updated_at DESC);

CREATE INDEX problem_submissions_ingested_idx ON public.problem_submissions USING btree (ingested_at);

CREATE INDEX problem_submissions_owner_idx ON public.problem_submissions USING btree (profile_id, created_at DESC);

CREATE INDEX problem_submissions_owner_problem_idx ON public.problem_submissions USING btree (profile_id, problem_id, created_at DESC);

CREATE INDEX problem_submissions_problem_profile_ingested_idx ON public.problem_submissions USING btree (problem_id, profile_id, ingested_at) INCLUDE (language, verdict, runtime_ms);

CREATE INDEX problem_tags_tag_idx ON public.problem_tags USING btree (tag_id);

CREATE INDEX problem_verifications_verified_idx ON public.problem_verifications USING btree (item_id) WHERE verified;

CREATE INDEX problems_active_idx ON public.problems USING btree (id) WHERE (archived_at IS NULL);

CREATE INDEX problems_difficulty_idx ON public.problems USING btree (difficulty);

CREATE INDEX problems_region_idx ON public.problems USING btree (region_id);

CREATE INDEX quiz_choices_question_idx ON public.quiz_choices USING btree (question_id, sort_order);

CREATE INDEX quiz_questions_problem_idx ON public.quiz_questions USING btree (problem_id, sort_order);

CREATE INDEX review_schedule_due_idx ON public.review_schedule USING btree (profile_id, due);

CREATE INDEX review_schedule_profile_updated_idx ON public.review_schedule USING btree (profile_id, updated_at DESC);

CREATE INDEX rooms_host_profile_idx ON public.rooms USING btree (host_profile_id);

CREATE INDEX rooms_public_idx ON public.rooms USING btree (is_public, last_active_at DESC);

CREATE INDEX run_token_mints_day_idx ON public.run_token_mints USING btree (day);

CREATE INDEX solutions_problem_idx ON public.solutions USING btree (problem_id, language);

CREATE INDEX story_regions_course_idx ON public.story_regions USING btree (course_id, sort_order);

CREATE INDEX study_events_profile_idx ON public.study_events USING btree (profile_id, created_at DESC);

CREATE INDEX study_group_members_profile_idx ON public.study_group_members USING btree (profile_id);

CREATE INDEX study_group_passes_code_idx ON public.study_group_passes USING btree (invite_code);

CREATE INDEX study_group_passes_creator_idx ON public.study_group_passes USING btree (creator_id);

CREATE INDEX tech_skill_categories_active_sort_idx ON public.tech_skill_categories USING btree (sort_order, id) WHERE (archived_at IS NULL);

CREATE INDEX tech_skill_category_map_category_idx ON public.tech_skill_category_map USING btree (category_id, sort_order);

CREATE INDEX tech_skill_relations_from_idx ON public.tech_skill_relations USING btree (from_id, kind, sort_order);

CREATE INDEX tech_skills_active_sort_idx ON public.tech_skills USING btree (sort_order, id) WHERE (archived_at IS NULL);

CREATE INDEX tech_skills_aliases_gin_idx ON public.tech_skills USING gin (aliases);

CREATE INDEX tech_skills_lexicon_idx ON public.tech_skills USING btree (lower(lexicon_name)) WHERE (lexicon_name IS NOT NULL);

CREATE INDEX topics_active_course_idx ON public.topics USING btree (course_id, sort_order) WHERE (archived_at IS NULL);

CREATE INDEX topics_course_idx ON public.topics USING btree (course_id, sort_order);

CREATE INDEX typealong_progress_profile_updated_idx ON public.typealong_progress USING btree (profile_id, updated_at DESC);

ALTER TABLE ONLY public.assessment_results
    ADD CONSTRAINT assessment_results_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.bookmarks
    ADD CONSTRAINT bookmarks_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.browse_category_sources
    ADD CONSTRAINT browse_category_sources_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.browse_categories(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.browse_track_categories
    ADD CONSTRAINT browse_track_categories_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.browse_categories(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.browse_track_categories
    ADD CONSTRAINT browse_track_categories_track_id_fkey FOREIGN KEY (track_id) REFERENCES public.browse_tracks(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.code_drafts
    ADD CONSTRAINT code_drafts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.content_item_revisions
    ADD CONSTRAINT content_item_revisions_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.content_reactions
    ADD CONSTRAINT content_reactions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.course_enrollments
    ADD CONSTRAINT course_enrollments_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.credential_anchor_leaves
    ADD CONSTRAINT credential_anchor_leaves_anchor_id_fkey FOREIGN KEY (anchor_id) REFERENCES public.credential_anchors(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.credential_anchor_leaves
    ADD CONSTRAINT credential_anchor_leaves_credential_id_fkey FOREIGN KEY (credential_id) REFERENCES public.credentials(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.credential_evidence
    ADD CONSTRAINT credential_evidence_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_attested_by_profile_id_fkey FOREIGN KEY (attested_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_evidence_id_fkey FOREIGN KEY (evidence_id) REFERENCES public.credential_evidence(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.daily_challenge_attempts
    ADD CONSTRAINT daily_challenge_attempts_challenge_date_fkey FOREIGN KEY (challenge_date) REFERENCES public.daily_challenges(challenge_date) ON DELETE CASCADE;

ALTER TABLE ONLY public.daily_challenge_attempts
    ADD CONSTRAINT daily_challenge_attempts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.daily_challenge_scores
    ADD CONSTRAINT daily_challenge_scores_challenge_date_fkey FOREIGN KEY (challenge_date) REFERENCES public.daily_challenges(challenge_date) ON DELETE CASCADE;

ALTER TABLE ONLY public.daily_challenge_scores
    ADD CONSTRAINT daily_challenge_scores_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.daily_challenges
    ADD CONSTRAINT daily_challenges_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.games(id);

ALTER TABLE ONLY public.ext_study_journal_entries
    ADD CONSTRAINT ext_study_journal_entries_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.extension_account_storage
    ADD CONSTRAINT extension_account_storage_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.game_stats
    ADD CONSTRAINT game_stats_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_problem_id_fkey FOREIGN KEY (problem_id) REFERENCES public.problems(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_topic_course_fkey FOREIGN KEY (topic_id, course_id) REFERENCES public.topics(id, course_id) ON UPDATE CASCADE ON DELETE CASCADE NOT VALID;

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.topics(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learner_memory_language_progress
    ADD CONSTRAINT learner_memory_language_progress_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learner_problem_tags
    ADD CONSTRAINT learner_problem_tags_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learner_synced_records
    ADD CONSTRAINT learner_synced_records_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_activity_days
    ADD CONSTRAINT learning_activity_days_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_ai_audit
    ADD CONSTRAINT learning_ai_audit_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_ai_daily_usage
    ADD CONSTRAINT learning_ai_daily_usage_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_ai_hint_progress
    ADD CONSTRAINT learning_ai_hint_progress_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_ai_saved_replies
    ADD CONSTRAINT learning_ai_saved_replies_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_assignments
    ADD CONSTRAINT learning_assignments_educator_profile_id_fkey FOREIGN KEY (educator_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_assignments
    ADD CONSTRAINT learning_assignments_learner_profile_id_fkey FOREIGN KEY (learner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_coaching_notes
    ADD CONSTRAINT learning_coaching_notes_educator_profile_id_fkey FOREIGN KEY (educator_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_coaching_notes
    ADD CONSTRAINT learning_coaching_notes_learner_profile_id_educator_profil_fkey FOREIGN KEY (learner_profile_id, educator_profile_id) REFERENCES public.learning_coaching_shares(learner_profile_id, educator_profile_id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.learning_coaching_notes
    ADD CONSTRAINT learning_coaching_notes_learner_profile_id_fkey FOREIGN KEY (learner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_coaching_shares
    ADD CONSTRAINT learning_coaching_shares_educator_profile_id_fkey FOREIGN KEY (educator_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_coaching_shares
    ADD CONSTRAINT learning_coaching_shares_learner_profile_id_fkey FOREIGN KEY (learner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_daily_completions
    ADD CONSTRAINT learning_daily_completions_challenge_date_fkey FOREIGN KEY (challenge_date) REFERENCES public.learning_daily_challenges(challenge_date) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_daily_completions
    ADD CONSTRAINT learning_daily_completions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_drip_preferences
    ADD CONSTRAINT learning_drip_preferences_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_email_preference_changes
    ADD CONSTRAINT learning_email_preference_changes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_engagement_email_preferences
    ADD CONSTRAINT learning_engagement_email_preferences_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_guest_import_replays
    ADD CONSTRAINT learning_guest_import_replays_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_lifecycle_mail
    ADD CONSTRAINT learning_lifecycle_mail_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_memory_decay_alert_log
    ADD CONSTRAINT learning_memory_decay_alert_log_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_memory_decay_telemetry
    ADD CONSTRAINT learning_memory_decay_telemetry_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_mistake_journal
    ADD CONSTRAINT learning_mistake_journal_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_notes
    ADD CONSTRAINT learning_notes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_onboarding_drip
    ADD CONSTRAINT learning_onboarding_drip_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_reminder_digests
    ADD CONSTRAINT learning_reminder_digests_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_reminder_preferences
    ADD CONSTRAINT learning_reminder_preferences_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_run_challenges
    ADD CONSTRAINT learning_run_challenges_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_skill_evidence
    ADD CONSTRAINT learning_skill_evidence_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES public.problem_attempts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_streak_freezes
    ADD CONSTRAINT learning_streak_freezes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_sync_tombstones
    ADD CONSTRAINT learning_sync_tombstones_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_winback_offer
    ADD CONSTRAINT learning_winback_offer_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_xp_events
    ADD CONSTRAINT learning_xp_events_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.learning_year_offer
    ADD CONSTRAINT learning_year_offer_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lesson_reads
    ADD CONSTRAINT lesson_reads_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.match_participants
    ADD CONSTRAINT match_participants_match_id_fkey FOREIGN KEY (match_id) REFERENCES public.matches(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.match_participants
    ADD CONSTRAINT match_participants_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.matches
    ADD CONSTRAINT matches_winner_profile_id_fkey FOREIGN KEY (winner_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_house_tours
    ADD CONSTRAINT memory_house_tours_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_annotations
    ADD CONSTRAINT memory_room_annotations_updated_by_profile_id_fkey FOREIGN KEY (updated_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_room_assets
    ADD CONSTRAINT memory_room_assets_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.memory_room_specs(item_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_choices
    ADD CONSTRAINT memory_room_choices_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_drill_scores
    ADD CONSTRAINT memory_room_drill_scores_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_overrides
    ADD CONSTRAINT memory_room_overrides_updated_by_profile_id_fkey FOREIGN KEY (updated_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_room_recall_attempts
    ADD CONSTRAINT memory_room_recall_attempts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_similar
    ADD CONSTRAINT memory_room_similar_source_item_id_fkey FOREIGN KEY (source_item_id) REFERENCES public.memory_room_specs(item_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_similar
    ADD CONSTRAINT memory_room_similar_target_item_id_fkey FOREIGN KEY (target_item_id) REFERENCES public.memory_room_specs(item_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_room_study_notes
    ADD CONSTRAINT memory_room_study_notes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_scene_display
    ADD CONSTRAINT memory_scene_display_updated_by_profile_id_fkey FOREIGN KEY (updated_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_scene_images
    ADD CONSTRAINT memory_scene_images_created_by_profile_id_fkey FOREIGN KEY (created_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_scene_overrides
    ADD CONSTRAINT memory_scene_overrides_created_by_profile_id_fkey FOREIGN KEY (created_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_scene_overrides
    ADD CONSTRAINT memory_scene_overrides_updated_by_profile_id_fkey FOREIGN KEY (updated_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.memory_scene_preferences
    ADD CONSTRAINT memory_scene_preferences_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memory_scene_retirements
    ADD CONSTRAINT memory_scene_retirements_retired_by_profile_id_fkey FOREIGN KEY (retired_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.orbit_comments
    ADD CONSTRAINT orbit_comments_deleted_by_profile_id_fkey FOREIGN KEY (deleted_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.orbit_comments
    ADD CONSTRAINT orbit_comments_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.orbit_reactions
    ADD CONSTRAINT orbit_reactions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.plan_template_items
    ADD CONSTRAINT plan_template_items_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.plan_templates(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prep_plan_items
    ADD CONSTRAINT prep_plan_items_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.prep_plans(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prep_plans
    ADD CONSTRAINT prep_plans_owner_profile_id_fkey FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_animations
    ADD CONSTRAINT problem_animations_problem_id_fkey FOREIGN KEY (problem_id) REFERENCES public.problems(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_attempts
    ADD CONSTRAINT problem_attempts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_memory_cards
    ADD CONSTRAINT problem_memory_cards_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_progress
    ADD CONSTRAINT problem_progress_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_submissions
    ADD CONSTRAINT problem_submissions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_tags
    ADD CONSTRAINT problem_tags_problem_id_fkey FOREIGN KEY (problem_id) REFERENCES public.problems(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_tags
    ADD CONSTRAINT problem_tags_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.problem_verifications
    ADD CONSTRAINT problem_verifications_verified_by_profile_id_fkey FOREIGN KEY (verified_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.problems
    ADD CONSTRAINT problems_region_id_fkey FOREIGN KEY (region_id) REFERENCES public.story_regions(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.profile_achievements
    ADD CONSTRAINT profile_achievements_achievement_id_fkey FOREIGN KEY (achievement_id) REFERENCES public.achievements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_achievements
    ADD CONSTRAINT profile_achievements_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.quiz_choices
    ADD CONSTRAINT quiz_choices_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.quiz_questions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.quiz_questions
    ADD CONSTRAINT quiz_questions_problem_id_fkey FOREIGN KEY (problem_id) REFERENCES public.problems(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.review_schedule
    ADD CONSTRAINT review_schedule_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_host_profile_id_fkey FOREIGN KEY (host_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.run_token_mints
    ADD CONSTRAINT run_token_mints_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.solutions
    ADD CONSTRAINT solutions_problem_id_fkey FOREIGN KEY (problem_id) REFERENCES public.problems(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.story_regions
    ADD CONSTRAINT story_regions_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.study_events
    ADD CONSTRAINT study_events_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.study_group_members
    ADD CONSTRAINT study_group_members_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES public.study_group_passes(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.study_group_members
    ADD CONSTRAINT study_group_members_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.study_group_passes
    ADD CONSTRAINT study_group_passes_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tech_skill_category_map
    ADD CONSTRAINT tech_skill_category_map_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.tech_skill_categories(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tech_skill_category_map
    ADD CONSTRAINT tech_skill_category_map_skill_id_fkey FOREIGN KEY (skill_id) REFERENCES public.tech_skills(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tech_skill_relations
    ADD CONSTRAINT tech_skill_relations_from_id_fkey FOREIGN KEY (from_id) REFERENCES public.tech_skills(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tech_skill_relations
    ADD CONSTRAINT tech_skill_relations_to_id_fkey FOREIGN KEY (to_id) REFERENCES public.tech_skills(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.typealong_progress
    ADD CONSTRAINT typealong_progress_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.typealong_progress
    ADD CONSTRAINT typealong_progress_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE FUNCTION public.award_if(p_profile uuid, p_ach text) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
  insert into public.profile_achievements (profile_id, achievement_id)
  select p_profile, a.id from public.achievements a where a.id = p_ach
  on conflict do nothing;
$$;

CREATE FUNCTION public.get_or_create_daily_challenge(p_date date DEFAULT CURRENT_DATE) RETURNS public.daily_challenges
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
declare
  v_row   public.daily_challenges;
  v_games text[];
  v_idx   int;
begin
  select * into v_row from public.daily_challenges where challenge_date = p_date;
  if found then
    return v_row;
  end if;

  select coalesce(array_agg(id order by sort_order), array[]::text[])
  into v_games
  from public.games
  where active;

  if coalesce(array_length(v_games, 1), 0) = 0 then
    raise exception 'no active games in catalog';
  end if;

  v_idx := (('x' || substr(md5(p_date::text), 1, 8))::bit(32)::bigint % array_length(v_games, 1)) + 1;
  insert into public.daily_challenges (challenge_date, game_id, seed)
  values (p_date, v_games[v_idx], md5(p_date::text))
  on conflict (challenge_date) do nothing;

  select * into v_row from public.daily_challenges where challenge_date = p_date;
  return v_row;
end;
$$;

CREATE FUNCTION public.invalidate_learning_item_embedding() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if row(new.title, new.summary, new.learning_objectives, new.skill_ids)
       is distinct from
     row(old.title, old.summary, old.learning_objectives, old.skill_ids) then
    new.embedding := '{}'::double precision[];
    new.embedding_model := '';
    new.embedding_dimensions := 0;
    new.embedding_skipped_at := null;
  end if;
  return new;
end
$$;

CREATE FUNCTION public.leaderboard_game(p_game text, p_limit integer DEFAULT 50) RETURNS TABLE(rank bigint, profile_id uuid, display_name text, avatar_seed text, level integer, mmr integer, wins integer, losses integer, matches_played integer)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
  select row_number() over (order by gs.mmr desc, gs.wins desc) as rank,
         p.id, p.display_name, p.avatar_seed, p.level,
         gs.mmr, gs.wins, gs.losses, gs.matches_played
  from public.game_stats gs
  join public.profiles p on p.id = gs.profile_id
  where gs.game_id = p_game
  order by gs.mmr desc, gs.wins desc
  limit greatest(p_limit, 1);
$$;

CREATE FUNCTION public.leaderboard_global(p_limit integer DEFAULT 50) RETURNS TABLE(rank bigint, profile_id uuid, display_name text, avatar_seed text, level integer, xp integer)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
  select row_number() over (order by p.xp desc) as rank,
         p.id, p.display_name, p.avatar_seed, p.level, p.xp
  from public.profiles p
  order by p.xp desc
  limit greatest(p_limit, 1);
$$;

CREATE FUNCTION public.leaderboard_recent(p_since timestamp with time zone, p_game text DEFAULT NULL::text, p_limit integer DEFAULT 50) RETURNS TABLE(rank bigint, profile_id uuid, display_name text, avatar_seed text, level integer, wins bigint)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
  select row_number() over (order by count(*) desc) as rank,
         p.id, p.display_name, p.avatar_seed, p.level, count(*) as wins
  from public.match_participants mp
  join public.matches m  on m.id = mp.match_id
  join public.profiles p on p.id = mp.profile_id
  where mp.placement = 1
    and m.ended_at >= p_since
    and (p_game is null or m.game_id = p_game)
  group by p.id, p.display_name, p.avatar_seed, p.level
  order by wins desc
  limit greatest(p_limit, 1);
$$;

CREATE FUNCTION public.mark_problem_stats_dirty() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  affected_id text;
begin
  if tg_op = 'DELETE' then
    affected_id := old.problem_id;
  else
    affected_id := new.problem_id;
  end if;
  insert into public.problem_stats_dirty (problem_id, touched_at)
  values (affected_id, clock_timestamp())
  on conflict (problem_id) do update set touched_at = excluded.touched_at;
  return null;
end;
$$;

CREATE FUNCTION public.merge_dojo_level_progress(saved jsonb, incoming jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    SET search_path TO 'pg_catalog'
    AS $$
  select case
    when incoming = '{}'::jsonb or saved @> incoming then saved
    else coalesce((
      select jsonb_object_agg(level_id, jsonb_build_object('stars', stars, 'bestMoves', best_moves))
      from (
        select coalesce(a.key, b.key) as level_id,
               greatest((a.value->>'stars')::int, (b.value->>'stars')::int) as stars,
               least((a.value->>'bestMoves')::bigint, (b.value->>'bestMoves')::bigint) as best_moves
        from jsonb_each(saved) a
        full join jsonb_each(incoming) b on a.key = b.key
        order by a.key is null, coalesce(a.key, b.key)
        limit 128
      ) as merged
    ), '{}'::jsonb)
  end
$$;

CREATE FUNCTION public.project_learning_skill_evidence() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  insert into public.learning_skill_evidence (
    attempt_id, skill_ordinal, profile_id, skill_id, problem_id, score, created_at
  )
  select new.id,
         skills.skill_ordinal::integer,
         new.profile_id,
         skills.skill_id,
         new.problem_id,
         case
           when jsonb_typeof(new.detail #> '{learningEvent,scorePct}') = 'number'
             then (new.detail #>> '{learningEvent,scorePct}')::numeric
           when new.detail #> '{learningEvent,correct}' = 'true'::jsonb then 100
           when new.detail #> '{learningEvent,correct}' = 'false'::jsonb then 0
           when jsonb_typeof(new.detail #> '{fsrsGrade,rating}') = 'number'
             and (new.detail #>> '{fsrsGrade,rating}')::numeric >= 3 then 100
           else 0
         end,
         new.created_at
  from jsonb_array_elements_text(
    new.detail #> '{learningEvent,skillIds}'
  ) with ordinality as skills(skill_id, skill_ordinal)
  on conflict (attempt_id, skill_ordinal) do nothing;
  return new;
end
$$;

CREATE FUNCTION public.record_content_item_revision() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  revision_action text;
begin
  if tg_op = 'INSERT' then
    revision_action := 'created';
  elsif old.published_at is null and new.published_at is not null then
    revision_action := 'published';
  elsif old.published_at is not null and new.published_at is null then
    revision_action := 'unpublished';
  else
    revision_action := 'updated';
  end if;

  insert into public.content_item_revisions (item_id, content_version, action, snapshot)
  values (new.id, new.content_version, revision_action, to_jsonb(new));
  return new;
end
$$;

CREATE FUNCTION public.submit_daily_score(p_profile uuid, p_date date, p_score integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
begin
  if p_profile is null then
    return;
  end if;
  insert into public.daily_challenge_scores (challenge_date, profile_id, score)
  values (p_date, p_profile, p_score)
  on conflict (challenge_date, profile_id)
    do update set score = greatest(public.daily_challenge_scores.score, excluded.score);
end;
$$;

CREATE FUNCTION public.submit_match_result(p_game text, p_room text, p_mode text, p_participants jsonb, p_metadata jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
declare
  v_match_id   uuid;
  v_n          int;
  v_total      numeric;
  v_num_first  int;
  v_winner     uuid;
  v_results    jsonb := '[]'::jsonb;
  rec          record;
  v_actual     numeric;
  v_avg_other  numeric;
  v_expected   numeric;
  v_delta      int;
  v_new_mmr    int;
  v_res        text;
  v_streak     int;
begin
  if p_participants is null or jsonb_typeof(p_participants) <> 'array'
     or jsonb_array_length(p_participants) = 0 then
    raise exception 'p_participants must be a non-empty json array';
  end if;

  create temp table _mp (
    profile_id   uuid,
    display_name text,
    placement    int,
    score        int,
    mmr_before   int
  ) on commit drop;

  insert into _mp (profile_id, display_name, placement, score, mmr_before)
  select
    nullif(e->>'profile_id', '')::uuid,
    coalesce(e->>'display_name', 'Player'),
    coalesce((e->>'placement')::int, 1),
    coalesce((e->>'score')::int, 0),
    coalesce(gs.mmr, 1000)
  from jsonb_array_elements(p_participants) e
  left join public.game_stats gs
    on gs.profile_id = nullif(e->>'profile_id', '')::uuid and gs.game_id = p_game;

  select count(*), coalesce(sum(mmr_before), 0) into v_n, v_total from _mp;
  select count(*) into v_num_first from _mp where placement = 1;
  if v_num_first = 1 then
    select profile_id into v_winner from _mp where placement = 1 limit 1;
  else
    v_winner := null;
  end if;

  insert into public.matches (game_id, room_code, mode, winner_profile_id, metadata)
  values (p_game, p_room, coalesce(p_mode, 'duel'), v_winner, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_match_id;

  for rec in select * from _mp loop
    if v_n > 1 then
      v_actual    := (v_n - rec.placement)::numeric / (v_n - 1);
      v_avg_other := (v_total - rec.mmr_before)::numeric / (v_n - 1);
    else
      v_actual    := 0.5;
      v_avg_other := rec.mmr_before;
    end if;
    v_expected := 1.0 / (1.0 + power(10.0, (v_avg_other - rec.mmr_before) / 400.0));
    v_delta    := round(32 * (v_actual - v_expected));
    v_new_mmr  := rec.mmr_before + v_delta;

    if rec.placement = 1 and v_num_first = 1 then
      v_res := 'win';
    elsif rec.placement = 1 then
      v_res := 'draw';
    else
      v_res := 'loss';
    end if;

    insert into public.match_participants
      (match_id, profile_id, display_name, placement, score, mmr_before, mmr_after)
    values
      (v_match_id, rec.profile_id, rec.display_name, rec.placement, rec.score,
       rec.mmr_before, case when rec.profile_id is null then null else v_new_mmr end);

    if rec.profile_id is not null then
      insert into public.game_stats
        (profile_id, game_id, mmr, wins, losses, draws, streak, best_streak, matches_played)
      values
        (rec.profile_id, p_game, v_new_mmr,
         (v_res = 'win')::int, (v_res = 'loss')::int, (v_res = 'draw')::int,
         (v_res = 'win')::int, (v_res = 'win')::int, 1)
      on conflict (profile_id, game_id) do update set
        mmr            = v_new_mmr,
        wins           = public.game_stats.wins   + (v_res = 'win')::int,
        losses         = public.game_stats.losses + (v_res = 'loss')::int,
        draws          = public.game_stats.draws  + (v_res = 'draw')::int,
        streak         = case when v_res = 'win' then greatest(public.game_stats.streak, 0) + 1 else 0 end,
        best_streak    = greatest(public.game_stats.best_streak,
                                  case when v_res = 'win' then greatest(public.game_stats.streak, 0) + 1 else 0 end),
        matches_played = public.game_stats.matches_played + 1,
        updated_at     = now();

      select streak into v_streak from public.game_stats
        where profile_id = rec.profile_id and game_id = p_game;

      update public.profiles
        set xp = xp + case when v_res = 'win' then 25 when v_res = 'draw' then 12 else 6 end
        where id = rec.profile_id;

      perform public.award_if(rec.profile_id, 'first-match');
      if v_res = 'win' then perform public.award_if(rec.profile_id, 'first-win'); end if;
      if v_streak >= 5  then perform public.award_if(rec.profile_id, 'streak-5');  end if;
      if v_streak >= 10 then perform public.award_if(rec.profile_id, 'streak-10'); end if;
    else
      v_streak := 0;
    end if;

    v_results := v_results || jsonb_build_object(
      'profile_id', rec.profile_id,
      'result',     v_res,
      'mmr_before', rec.mmr_before,
      'mmr_after',  v_new_mmr,
      'mmr_delta',  v_delta,
      'streak',     v_streak
    );
  end loop;

  return jsonb_build_object('match_id', v_match_id, 'participants', v_results);
end;
$$;

CREATE FUNCTION public.unlock_achievement(p_profile uuid, p_ach text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
begin
  if p_profile is null then
    return;
  end if;
  perform public.award_if(p_profile, p_ach);
end;
$$;

CREATE TRIGGER content_item_revision_trigger AFTER INSERT OR UPDATE ON public.items FOR EACH ROW EXECUTE FUNCTION public.record_content_item_revision();

CREATE TRIGGER learning_item_embedding_invalidation BEFORE UPDATE OF title, summary, learning_objectives, skill_ids ON public.items FOR EACH ROW EXECUTE FUNCTION public.invalidate_learning_item_embedding();

CREATE TRIGGER learning_skill_evidence_projection AFTER INSERT ON public.problem_attempts FOR EACH ROW WHEN (((new.kind = 'learning_event'::text) AND ((new.detail ? 'fsrsGrade'::text) OR (new.detail ? 'scheduler'::text)) AND (jsonb_typeof((new.detail #> '{learningEvent,skillIds}'::text[])) = 'array'::text) AND ((jsonb_typeof((new.detail #> '{learningEvent,scorePct}'::text[])) = 'number'::text) OR (jsonb_typeof((new.detail #> '{learningEvent,correct}'::text[])) = 'boolean'::text) OR (jsonb_typeof((new.detail #> '{fsrsGrade,rating}'::text[])) = 'number'::text)))) EXECUTE FUNCTION public.project_learning_skill_evidence();

CREATE TRIGGER problem_stats_progress_pass_changed AFTER UPDATE OF run_passed ON public.problem_progress FOR EACH ROW WHEN ((old.run_passed IS DISTINCT FROM new.run_passed)) EXECUTE FUNCTION public.mark_problem_stats_dirty();

CREATE TRIGGER problem_stats_progress_pass_deleted AFTER DELETE ON public.problem_progress FOR EACH ROW WHEN (old.run_passed) EXECUTE FUNCTION public.mark_problem_stats_dirty();

CREATE TRIGGER problem_stats_progress_pass_inserted AFTER INSERT ON public.problem_progress FOR EACH ROW WHEN (new.run_passed) EXECUTE FUNCTION public.mark_problem_stats_dirty();

CREATE TRIGGER problem_stats_submission_deleted AFTER DELETE ON public.problem_submissions FOR EACH ROW EXECUTE FUNCTION public.mark_problem_stats_dirty();

COMMENT ON COLUMN public.content_reactions.entity_id IS 'Scene ids are problemId:sceneId. Animation, room, and game ids are that surface''s own id.';

COMMENT ON COLUMN public.content_reactions.entity_type IS 'scene, animation, or game.';

COMMENT ON COLUMN public.content_reactions.reaction IS 'locks-in, over-the-top, or hard-to-picture. Clearing the vote deletes the row.';

COMMENT ON COLUMN public.courses."group" IS 'Plugin/authoring group (free-form text; curated|imported|prep).';

COMMENT ON COLUMN public.courses.family IS 'Course family (free-form text; DataStructures|Algorithms|Design|Other).';

COMMENT ON COLUMN public.credential_anchor_leaves.evidence_hash IS 'Exact credential evidence revision committed by this leaf; NULL marks a legacy membership that must not be served or block re-anchoring.';

COMMENT ON COLUMN public.credential_evidence.evidence_hash IS 'SHA-256 (32 bytes) of the JCS-canonical evidence; the value anchoring commits to.';

COMMENT ON COLUMN public.credentials.attested_by_profile_id IS 'Interview host that issued an attestation for the holder; null for self-issued credentials.';

COMMENT ON COLUMN public.credentials.public_slug IS 'Unguessable public identifier for /verify/{slug}; rotatable, like interview guest tokens.';

COMMENT ON COLUMN public.items.archived_at IS 'Soft-archive timestamp. Null = active in public catalog.';

COMMENT ON COLUMN public.items.content_version IS 'Version attached to learning evidence when authored content changes.';

COMMENT ON COLUMN public.items.curriculum_role IS 'Required-path role: core, practice, reference, or assessment. Generated/imported reference banks remain optional.';

COMMENT ON COLUMN public.items.embedding IS 'L2-usable embedding of title + objectives + skills for semantic lesson retrieval. Empty until embedded.';

COMMENT ON COLUMN public.items.embedding_dimensions IS 'cardinality(embedding); 0 means not embedded yet.';

COMMENT ON COLUMN public.items.embedding_model IS 'Model id that produced embedding; must be non-empty when embedding_dimensions > 0.';

COMMENT ON COLUMN public.items.embedding_skipped_at IS 'Set by the content embedding worker when the item had no embeddable text; cleared when title, summary, learning_objectives or skill_ids change.';

COMMENT ON COLUMN public.items.icon IS 'Per-placement Lucide icon override.';

COMMENT ON COLUMN public.items.learning_objectives IS 'Learner-facing measurable outcomes authored for this item.';

COMMENT ON COLUMN public.items.lesson_body IS 'Reading content (LessonBlock[] JSON) for kind=reading items.';

COMMENT ON COLUMN public.items.pass_pct IS 'Passing percentage for checkpoint items; null for non-assessments.';

COMMENT ON COLUMN public.items.published_at IS 'Null for drafts; public catalog and checkpoint reads expose published items only.';

COMMENT ON COLUMN public.items.required_for_completion IS 'Whether this item contributes to completion and default next-up.';

COMMENT ON COLUMN public.items.skill_ids IS 'Stable skills used for evidence, recommendations, and educator insights.';

COMMENT ON COLUMN public.items.svg IS 'Per-placement SVG glyph override (wins over problems.svg when set).';

COMMENT ON COLUMN public.learning_activity_days.last_at IS 'Latest event of this kind on this UTC day; with first_at it places the day on the learner''s local calendar. Null on pre-358 rows.';

COMMENT ON COLUMN public.memory_house_tours.visited_locus_ids IS 'Ordered unique locus ids normalized by the authenticated API.';

COMMENT ON COLUMN public.memory_room_annotations.asset_key IS 'The immutable, content-hashed published catalog key of the exact plate these coordinates were read off (e.g. memory-scenes/problems/arrays/two-sum-sorted.e850552aaeba.webp). Part of the unique key on purpose: a dot means "this thing is HERE in THIS picture", so a republished painting — which gets a new hash, hence a new key — must start with no placements rather than inherit coordinates measured against the old one. Stale dots are worse than no dots, because a dot in the wrong place still looks authoritative.';

COMMENT ON COLUMN public.memory_room_annotations.item_id IS 'Opaque frontend catalog item id, matching memory_room_specs.item_id and memory_room_overrides.item_id. Deliberately NOT a foreign key: rooms exist for catalog items that have no spec row yet, and losing an operator''s placements to a seed-side delete would destroy unrecoverable work.';

COMMENT ON COLUMN public.memory_room_annotations.note IS 'Internal operator note about this plate. Withheld from the public mirror, exactly like memory_room_overrides.status_note.';

COMMENT ON COLUMN public.memory_room_annotations.placements IS 'Array of {factId, x, y}: the spec fact each dot names, and its position as a percentage across (x) and down (y) the plate, 0-100. Percentages rather than pixels so one placement survives every rendition size.';

COMMENT ON COLUMN public.memory_room_annotations.plate_aligned IS 'True once an operator has confirmed this plate was rendered from the current spec — every cue in the panel is actually in the picture. Requires at least one placement (see memory_room_annotations_aligned_needs_placements_check).';

COMMENT ON COLUMN public.memory_room_annotations.room_id IS 'Room slug within that item, same shape as memory_room_overrides.room_id: `problem` for its own painting, a scene id for a shared hall, `problem-<name>` for an extra painting of its own.';

COMMENT ON COLUMN public.memory_room_annotations.spec_grammar IS 'Grammar generation of the spec whose fact ids these placements name. A placement naming a fact a later grammar renamed is dropped on read rather than silently re-pointed.';

COMMENT ON COLUMN public.memory_room_annotations.version IS 'Optimistic-concurrency counter bumped on every admin write; callers must echo it back as expectedVersion, with 0 meaning "no row yet".';

COMMENT ON COLUMN public.memory_room_choices.chosen_at IS 'Client pick time, used for last-write-wins merge across devices.';

COMMENT ON COLUMN public.memory_room_choices.item_id IS 'Opaque frontend catalog item id (problem or pattern lesson).';

COMMENT ON COLUMN public.memory_room_choices.room_id IS 'Room slug within that item: `problem` for its own painting, a scene id for a shared hall, `problem-<name>` for an extra painting of its own.';

COMMENT ON COLUMN public.memory_room_overrides.hidden IS 'Derived from publish_status (see memory_room_overrides_hidden_matches_status_check): true for every state except published. Read by the public mirror and learner clients; never written directly.';

COMMENT ON COLUMN public.memory_room_overrides.is_default IS 'At most one true row per item_id (see memory_room_overrides_one_default_per_item); the room shown first / used as the item cover.';

COMMENT ON COLUMN public.memory_room_overrides.item_id IS 'Opaque frontend catalog item id (problem or pattern lesson), matching memory_room_choices.item_id.';

COMMENT ON COLUMN public.memory_room_overrides.publish_status IS 'Publication lifecycle for this (item_id, room_id): published (live), in_review (at the review desk), or unpublished (pulled back). A room with no row here is published.';

COMMENT ON COLUMN public.memory_room_overrides.room_id IS 'Room slug within that item: `problem` for its own painting, a scene id for a shared hall, `problem-<name>` for an extra painting of its own.';

COMMENT ON COLUMN public.memory_room_overrides.sort_order IS 'Display rank among an item''s rooms, ascending. Null falls back to the client''s default derivation order.';

COMMENT ON COLUMN public.memory_room_overrides.status_changed_at IS 'When publish_status last changed. Unlike updated_at, a reorder or default-pin does not move it.';

COMMENT ON COLUMN public.memory_room_overrides.status_note IS 'Optional operator note carried with the current status — what a reviewer should look at, or why the room was pulled. Distinct from the admin_audit_log reason, which records one transition.';

COMMENT ON COLUMN public.memory_room_overrides.version IS 'Optimistic-concurrency counter bumped on every admin write; callers must echo it back as expectedVersion.';

COMMENT ON COLUMN public.memory_room_recall_attempts.grades IS 'Per-prompt verdicts in probe order: "got", "missed", or null for revealed but not graded.';

COMMENT ON COLUMN public.memory_room_similar.relation IS 'Which signal contributed most to the match: pattern, technique, family, echo, or curriculum.';

COMMENT ON COLUMN public.memory_room_similar.score IS 'Raw kinship score. Ordering only — it is not a percentage and is not comparable across sources.';

COMMENT ON COLUMN public.memory_room_similar.source_item_id IS 'The room whose neighbour list this edge belongs to.';

COMMENT ON COLUMN public.memory_room_similar.target_item_id IS 'The neighbouring room. Edges are directed — the generator scores each direction separately and they are not always symmetric.';

COMMENT ON COLUMN public.memory_room_specs.anchor_beacon IS 'Beacon id when the technique is carried by an archetype rather than an owner. Null when anchor_owner is set.';

COMMENT ON COLUMN public.memory_room_specs.anchor_owner IS 'Owner id (badger | gigabyte | buffer | mr-null) when the technique is bound to a non-human owner. Null when an archetype beacon carries it instead; a room has exactly one of the two.';

COMMENT ON COLUMN public.memory_room_specs.cast_ids IS 'Every human in frame, most prominent first.';

COMMENT ON COLUMN public.memory_room_specs.climb IS 'Worst-case time of the reference solution exactly as authored (free text; ~130 distinct values across the catalog). Group by climb_key, never by this.';

COMMENT ON COLUMN public.memory_room_specs.climb_key IS 'The authored complexity bucketed into one of the seven climb pictures the framed staircase can draw (grammar §7a): O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ), O(n!).';

COMMENT ON COLUMN public.memory_room_specs.has_null IS 'True when Mr. Null is staged in the doorway — invalidity is part of the idea in this room.';

COMMENT ON COLUMN public.memory_room_specs.has_trap IS 'True when the room boards up a canonical wrong turn (grammar §8b). The prose is in `trap`.';

COMMENT ON COLUMN public.memory_room_specs.intensity IS 'How hard the register is played — quiet, medium, theatrical.';

COMMENT ON COLUMN public.memory_room_specs.item_id IS 'Opaque frontend catalog item id (problem or pattern lesson), matching memory_room_overrides.item_id and memory_room_choices.item_id.';

COMMENT ON COLUMN public.memory_room_specs.kit IS 'Scene kit — the anchor id rooms are grouped and rendered by.';

COMMENT ON COLUMN public.memory_room_specs.modifier_names IS 'Normalised modifier cue names (sorting, visited or seen, running total, …). Normalised because the authored spelling drifted and free text cannot be faceted.';

COMMENT ON COLUMN public.memory_room_specs.oddity IS 'The one impossible, anchor-entangled detail that makes the room memorable (grammar §8).';

COMMENT ON COLUMN public.memory_room_specs.performers IS 'Cast humans performing the anchor move — two entries for a co-anchor pair.';

COMMENT ON COLUMN public.memory_room_specs.probe IS 'The four recall questions a room must answer (grammar §15), as {room, who, impossible, means}.';

COMMENT ON COLUMN public.memory_room_specs.prop_ids IS 'Implementation-prop ids in play, from the asset lexicon. Used by the compare view''s set difference.';

COMMENT ON COLUMN public.memory_room_specs.register IS 'Emotional register the room runs in (grammar §8a): hushed wonder, quiet suspense, steady craft, comic chaos, or warm triumph. Not constrained here — the grammar''s vocabulary is versioned by spec_grammar and this table follows it rather than pinning it.';

COMMENT ON COLUMN public.memory_room_specs.rug_color IS 'Difficulty tint of the rug (grammar §7): green Easy, amber Medium, red Hard. Read off catalog difficulty, never authored.';

COMMENT ON COLUMN public.memory_room_specs.rug_stripes IS 'Stripe count matching rug_color: 1 Easy, 2 Medium, 3 Hard.';

COMMENT ON COLUMN public.memory_room_specs.setting IS 'Setting id — the invariant-carrying structure staged as furniture (grammar §5). Also the lazy shard the client loads this room''s full sentence from.';

COMMENT ON COLUMN public.memory_room_specs.source_digest IS 'Digest of the asset-workstation inputs the seed was generated from. Identical across every row of one seed run; a mismatch against the frontend''s MEMORY_ROOM_SPEC_SOURCE_DIGEST means the database is a generation behind the client.';

COMMENT ON COLUMN public.memory_room_specs.spec_grammar IS 'Grammar generation these specs are authored against (v2.0 at time of writing). A plate rendered against an older generation is a legacy plate, not a wrong one.';

COMMENT ON COLUMN public.memory_room_specs.trap IS 'The canonical wrong turn staged as a boarded door, or null when the room has none. Mirrors has_trap.';

COMMENT ON COLUMN public.memory_room_specs.turn IS 'The five-word turn — the solution''s insight in one breath (grammar §8).';

COMMENT ON COLUMN public.memory_room_specs.witness_id IS 'The beacon-free human carrying the room''s reaction (grammar §3.4 rule 6), when the room has one.';

COMMENT ON COLUMN public.memory_room_study_notes.item_id IS 'Opaque frontend catalog item id (problem or pattern lesson).';

COMMENT ON COLUMN public.memory_room_study_notes.updated_at IS 'Client write time, used for last-write-wins merge across devices.';

COMMENT ON COLUMN public.memory_scene_display.is_default IS 'At most one true row per problem_id (see memory_scene_display_one_default_per_problem); the scene shown first.';

COMMENT ON COLUMN public.memory_scene_display.sort_order IS 'Display rank among a problem''s active scenes, ascending. Null falls back to the existing embedded-order-then-admin-created rank.';

COMMENT ON COLUMN public.memory_scene_display.topic_id IS 'Denormalized from the Scene Book for audit/debug convenience; not used for lookups.';

COMMENT ON COLUMN public.memory_scene_display.version IS 'Optimistic-concurrency counter bumped on every admin write; callers must echo it back as expectedVersion (0 = no row yet for this scene).';

COMMENT ON COLUMN public.memory_scene_images.data IS 'The image bytes exactly as uploaded (the console converts to WebP before sending). Never read by list queries.';

COMMENT ON COLUMN public.memory_scene_images.original_name IS 'The uploaded file name, for the admin picker label only. Never shown to learners.';

COMMENT ON COLUMN public.memory_scene_preferences.is_default IS 'True when the learner pinned this scene as their opening default for the problem.';

COMMENT ON COLUMN public.memory_scene_preferences.problem_id IS 'Scene Book problem id or catalog item id.';

COMMENT ON COLUMN public.memory_scene_preferences.reaction IS 'Learner recall reaction slug (locks-in, over-the-top, hard-to-picture, or empty).';

COMMENT ON COLUMN public.memory_scene_preferences.scene_id IS 'Scene sample slug or front-scene for the problem front illustration.';

COMMENT ON COLUMN public.pattern_cards.edited_by_admin_at IS 'Set when an admin creates or edits the card. The enrichment seed does not overwrite a card where this is set.';

COMMENT ON COLUMN public.plan_templates.archived_at IS 'Retirement timestamp. Drafts have both archived_at and published_at null.';

COMMENT ON COLUMN public.plan_templates.is_free_set IS 'Marks the one template whose items are practiceable without Pro; see the freeAccess site_config row.';

COMMENT ON COLUMN public.plan_templates.version IS 'Monotonic compare-and-swap revision for aggregate admin writes.';

COMMENT ON COLUMN public.problem_memory_cards.personal_updated_at IS 'Client edit time used for last-write-wins merge of the personal section.';

COMMENT ON COLUMN public.problem_memory_cards.problem_id IS 'Opaque frontend catalog problem id; intentionally has no content-table foreign key.';

COMMENT ON COLUMN public.problem_memory_cards.scene_updated_at IS 'Client edit time used for last-write-wins merge of the scene section.';

COMMENT ON COLUMN public.problem_progress.run_passed IS 'True only after an independent solution passes every canonical testcase.';

COMMENT ON COLUMN public.problem_progress.run_passed_at IS 'Client event time used to merge versioned run evidence across devices.';

COMMENT ON COLUMN public.problem_progress.run_passed_version IS 'Content version whose canonical test suite produced run_passed evidence.';

COMMENT ON COLUMN public.problem_stats.runtime_ladder_ms IS '101-point ascending quantile ladder over accepted runtimes; index i is the i-th percentile. Empty when no accepted submission reported a runtime.';

COMMENT ON COLUMN public.problem_submissions.ingested_at IS 'Server-stamped insert time. created_at is client-supplied; only this column is safe as an aggregation watermark.';

COMMENT ON COLUMN public.problem_verifications.note IS 'Internal reviewer note; shown to staff only, never in the public mirror.';

COMMENT ON COLUMN public.problems.archived_at IS 'Soft-archive timestamp. Null = active; set = hidden from public catalog.';

COMMENT ON COLUMN public.problems.gist IS 'Mobile intro one-liner ask (from gists.ts). Falls back to summary/shape templates when null.';

COMMENT ON COLUMN public.problems.icon IS 'Lucide icon name fallback when svg is null.';

COMMENT ON COLUMN public.problems.plugin_id IS 'Frontend TSX simulator plugin id (lazy-loaded). Defaults to problems.id when null.';

COMMENT ON COLUMN public.problems.svg IS 'Inline SVG path markup (48x48 viewBox inner content) for the problem glyph.';

COMMENT ON COLUMN public.tech_skills.cheat_sheet IS 'JSON array of {term, meaning} quick-reference rows.';

COMMENT ON COLUMN public.tech_skills.docs_url IS 'Official documentation URL when known.';

COMMENT ON COLUMN public.tech_skills.interview_angles IS 'JSON array of {prompt, notes?} interview talking points.';

COMMENT ON COLUMN public.tech_skills.kind IS 'Extensible entity kind: language|framework|library|tool|platform|cloud|database|concept|skill.';

COMMENT ON COLUMN public.tech_skills.lexicon_name IS 'Canonical linear-job SKILL_LEXICON display name (e.g. "Kubernetes") — the join key for resume/skill lookups. Null when the entry is not in the lexicon.';

COMMENT ON COLUMN public.tech_skills.pitfalls IS 'JSON array of {title, detail?} common mistakes.';

COMMENT ON COLUMN public.tech_skills.production_checklist IS 'JSON string array of production readiness verification items.';

COMMENT ON COLUMN public.tech_skills.review_points IS 'jsonb array of {point, detail?} — interview "points to remember".';

COMMENT ON COLUMN public.tech_skills.usage_examples IS 'jsonb array of {title, lang?, code?, note?} — concrete usage examples.';

COMMENT ON COLUMN public.tech_skills.when_not IS 'JSON string array of anti-fits / when to avoid this skill.';

COMMENT ON COLUMN public.tech_skills.when_to_use IS 'JSON string array of right-fit situations for this skill.';

COMMENT ON TABLE public.browse_categories IS 'Learner-facing browse categories (the 22 topics). Title/icon/order live here.';

COMMENT ON TABLE public.browse_category_sources IS 'Maps a browse category to one or more catalog courses (optionally filtered by topic ids).';

COMMENT ON TABLE public.browse_track_categories IS 'Ordered membership of categories within a track.';

COMMENT ON TABLE public.browse_tracks IS 'Learner-facing browse tracks (Data Structures, Algorithms, Design, Interview Prep).';

COMMENT ON TABLE public.content_reactions IS 'One recall reaction per learner per scene, animation, or game. Memory room votes live on orbit_reactions (migration 320).';

COMMENT ON TABLE public.courses IS 'Learning courses mirrored from the frontend catalog.';

COMMENT ON TABLE public.credential_anchors IS 'Stage 4: Merkle roots of credential hashes published to an L2 for trustless existence proofs.';

COMMENT ON TABLE public.credential_evidence IS 'Frozen, canonicalized evidence bundles; evidence_hash is SHA-256 over the RFC 8785 JCS byte form.';

COMMENT ON TABLE public.credentials IS 'Ed25519-signed proof-of-mastery credentials; jws is the self-contained, offline-verifiable artifact.';

COMMENT ON TABLE public.daily_challenge_attempts IS 'Server-issued single-use tickets binding a daily-challenge submission to one profile, one date, and one grading pass.';

COMMENT ON TABLE public.item_aliases IS 'Retired catalog item id -> the item it merged into (migration 375). Learner rows live under canonical_id; the API and Learn resolve retired ids at their edge.';

COMMENT ON TABLE public.learner_memory_language_progress IS 'Private cross-device Memory Language quiz completion, unioned by content version.';

COMMENT ON TABLE public.learning_activity_days IS 'One row per profile, UTC day, and kind of learning activity (onboarding room, recall, sandbox run). Aggregate-only telemetry for activation, streaks, and lifecycle mail; never served per item.';

COMMENT ON TABLE public.learning_ai_audit IS 'Privacy-safe AI request metadata. Prompts, responses, source code, notes, and reflections are never stored.';

COMMENT ON TABLE public.learning_ai_daily_usage IS 'Persisted per-profile cloud AI usage so process restarts and replicas share one quota.';

COMMENT ON TABLE public.learning_ai_hint_progress IS 'Highest Socratic hint delivered per learner and item; clients cannot skip the hint ladder.';

COMMENT ON TABLE public.learning_ai_saved_replies IS 'Account-owned successful Coach answer text. Current item access and grounding hash are rechecked before display; account deletion cascades and learners can clear saved answers.';

COMMENT ON TABLE public.learning_ai_shared_replies IS 'Reusable successful static guidance from server-funded AI only. No learner context, prompts, or credential values are stored.';

COMMENT ON TABLE public.learning_coaching_notes IS 'Educator-private coaching notes. The API never returns them to learners or other educators.';

COMMENT ON TABLE public.learning_coaching_shares IS 'Learner-controlled evidence scopes for one educator. Empty scopes are an explicit revocation.';

COMMENT ON TABLE public.learning_daily_challenges IS 'One Learn catalog item per UTC day, identical for every learner. Picked server-side from the free (non-paywalled) pool.';

COMMENT ON TABLE public.learning_daily_completions IS 'Per-learner completion of a daily challenge. challenge_date is always the server UTC date, never a client-supplied one.';

COMMENT ON TABLE public.learning_drip_preferences IS 'Unsubscribe state for the Learn onboarding mail: the bearer token linked from each mail and, once used, the opt-out time.';

COMMENT ON TABLE public.learning_email_preference_changes IS 'Preference transitions for aggregate opt-in and unsubscribe reporting; deleted with the profile and retained for 180 days.';

COMMENT ON TABLE public.learning_guest_import_replays IS 'Cross-replica guest-import idempotency. Unique (profile_id, idempotency_key).';

COMMENT ON TABLE public.learning_lifecycle_mail IS 'Latch for lifecycle mail that is not a calendar step: one win-back per quiet episode, one allowance-spent note per UTC day.';

COMMENT ON TABLE public.learning_memory_decay_telemetry IS 'Tracks FSRS stability and exponential cognitive decay per memory room to proactively schedule retention rescues.';

COMMENT ON TABLE public.learning_onboarding_drip IS 'Scheduled Learn onboarding mails for a new free account. One row per profile; sent columns make the worker idempotent.';

COMMENT ON TABLE public.learning_reminder_digests IS 'One row per learner per local day. The primary key is the multi-instance idempotency guard: the scheduler inserts on conflict do nothing and only the winning instance enqueues an email.';

COMMENT ON TABLE public.learning_reminder_preferences IS 'Opt-in (never opt-out-by-default) review reminder settings: cadence, IANA timezone, quiet hours, and the unsubscribe token used by the no-session unsubscribe route.';

COMMENT ON TABLE public.learning_winback_offer IS 'Latch for the post-cancellation win-back mail. One send per profile, ever.';

COMMENT ON TABLE public.learning_xp_events IS 'Idempotency ledger for Learn XP: at most one award per (profile, UTC day, source). Rolled into profiles.xp on insert.';

COMMENT ON TABLE public.learning_year_offer IS 'Latch for the weekly→year hunt mail. One send per profile.';

COMMENT ON TABLE public.memory_house_tours IS 'Private Algorithms House route state, with exactly one row per learner profile.';

COMMENT ON TABLE public.memory_room_annotations IS 'Audited operator placements of decode dots on Memory Room plates — the one part of a room decode that cannot be derived, because someone has to look at the painting. Written only through PUT /api/admin/memory-rooms/{itemId}/{roomId}/annotations; unlike memory_room_specs it is never touched by a seed.';

COMMENT ON TABLE public.memory_room_assets IS 'Derived inventory of every published problem painting. Seeded from the client catalog; each row binds one source image and immutable asset key to a problem.';

COMMENT ON TABLE public.memory_room_choices IS 'Owner-private per-problem memory room picks. Item ids are opaque frontend catalog ids with no content-table foreign key.';

COMMENT ON TABLE public.memory_room_drill_scores IS 'Owner-private drill results (dots, pairs, blitz). Immutable observations keyed by finish time (score_at, epoch ms); the reserved item id __house__ carries whole-house sweeps.';

COMMENT ON TABLE public.memory_room_overrides IS 'Audited admin overlay over the client-derived Memory Room gallery: publication lifecycle (published / in_review / unpublished), order, and default pin per (item_id, room_id). Carries no content of its own.';

COMMENT ON TABLE public.memory_room_recall_attempts IS 'Owner-private recall log: one row per rebuilt-from-memory attempt, keyed by the client session start (attempt_at, epoch ms). A session amends its own row; a withdrawn attempt stays as a tombstone.';

COMMENT ON TABLE public.memory_room_similar IS 'Related-problem graph between Memory Rooms. DERIVED CONTENT, seeded alongside memory_room_specs — never hand-edited. Both endpoints are foreign keys into memory_room_specs so an edge can never point at a room that does not exist: the generator''s raw output contains dangling targets, and a dangling edge renders as a link to nowhere.';

COMMENT ON TABLE public.memory_room_specs IS 'Queryable digest of the authored Memory Room sentence per problem. DERIVED CONTENT: seeded from linear-learn''s generated specs by db/memory_room_seed.sql and overwritten on every seed run — never hand-edit. Exists so the admin console can filter, group and report across all rooms without shipping the 200 KB spec bundle to the browser.';

COMMENT ON TABLE public.memory_room_study_notes IS 'Owner-private personal mnemonic per memory room. Last write wins on updated_at; a cleared note stays as a tombstone (deleted_at set, empty body) so another device cannot resurrect it.';

COMMENT ON TABLE public.memory_scene_display IS 'Audited admin display overlay over the embedded Scene Book: sort order and default pin per (problem_id, scene_id). Content lives in memory_scene_overrides; hide/show lives in memory_scene_retirements.';

COMMENT ON TABLE public.memory_scene_images IS 'Admin-uploaded Scene Book artwork, content-addressed by sha256 and served publicly at /api/learn/scene-images/<sha256>.<ext>. Immutable; referenced from memory_scene_overrides.art_src.';

COMMENT ON TABLE public.memory_scene_overrides IS 'Audited admin metadata overlays and scene associations. art_src must reference an image already exported in the embedded Scene Book asset catalog.';

COMMENT ON TABLE public.memory_scene_preferences IS 'Per-learner Scene Book reactions and pinned default scenes, with community reaction aggregation for scene ordering.';

COMMENT ON TABLE public.memory_scene_retirements IS 'Reversible admin tombstones over the embedded Scene Book. Learner APIs omit retired samples; source exports remain immutable.';

COMMENT ON TABLE public.pattern_cards IS 'Reusable algorithm pattern cards keyed by tag id (bfs, dfs, two-pointers, …).';

COMMENT ON TABLE public.plan_templates IS 'Curated starter prep plans; published_at null hides a template without deleting it.';

COMMENT ON TABLE public.prep_plan_items IS 'Ordered problem items within a prep plan; item_id is an opaque frontend catalog id.';

COMMENT ON TABLE public.prep_plans IS 'Named interview prep plan owned by one profile; ordered item list stored in prep_plan_items.';

COMMENT ON TABLE public.problem_memory_cards IS 'Owner-private problem memory cards. Personal prose and scene JSON are never exposed through public content or educator sharing APIs.';

COMMENT ON TABLE public.problem_stats IS 'Precomputed per-(problem, language) submission statistics. language = '''' is the all-languages rollup. Refreshed incrementally; never computed on a read.';

COMMENT ON TABLE public.problem_stats_refresh IS 'One row. watermark is the highest problem_submissions.ingested_at already folded into public.problem_stats.';

COMMENT ON TABLE public.problem_submissions IS 'Durable per-learner graded-run history including source. Owner-scoped; learner-reported, so never authoritative for run_passed or credentials.';

COMMENT ON TABLE public.problem_verifications IS 'Staff review mark per learner catalog problem. verified = false keeps the last review on record.';

COMMENT ON TABLE public.profile_achievements IS 'Unlocked badges. Learn-scoped rows are granted only by the server-side recompute in internal/learning/rewards_api.go, never from a client-supplied id list.';

COMMENT ON TABLE public.run_token_mints IS 'Run tokens minted per profile per UTC day; enforces CODE_RUN_DAILY_PER_USER_MAX and, summed, CODE_RUN_DAILY_GLOBAL_MAX.';

COMMENT ON TABLE public.study_group_passes IS 'Multi-user study group referral cohort. Reaching 3 members unlocks 14 days of Pro for the group.';

COMMENT ON TABLE public.tech_skill_categories IS 'Extensible categories for tech skills (backend, frontend, devops, data, cloud, …). New categories are data rows, not enum changes.';

COMMENT ON TABLE public.tech_skill_category_map IS 'Many-to-many map of skills to categories (a skill can be e.g. both language and frontend).';

COMMENT ON TABLE public.tech_skill_relations IS 'Directed related-tech graph: depends_on|related|alternative|prerequisite|pairs_with.';

COMMENT ON TABLE public.tech_skills IS 'Tech Skills Knowledge Base entries (languages, frameworks, tools, platforms, concepts). One row per technology/skill.';

COMMENT ON TABLE public.typealong_progress IS 'Best client type-along progress per curriculum item for learner UX; not authoritative credential evidence.';

