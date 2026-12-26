-- Modular Migration (video): Schema, Tables, Constraints, Indexes, Functions, Triggers, RLS.

CREATE SCHEMA IF NOT EXISTS video;

SET LOCAL search_path TO video, public;


-- === TABLES ===

CREATE TABLE video.member_video_creatives_documents (
    owner_profile_id uuid NOT NULL,
    kind text NOT NULL,
    document_id text NOT NULL,
    document jsonb NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_video_creatives_documents_document_id_check CHECK (((char_length(document_id) >= 1) AND (char_length(document_id) <= 80))),
    CONSTRAINT member_video_creatives_documents_kind_check CHECK ((kind = ANY (ARRAY['article'::text, 'resource'::text]))),
    CONSTRAINT member_video_creatives_documents_revision_check CHECK ((revision > 0))
);

CREATE TABLE video.member_youtube_scripts (
    owner_profile_id uuid NOT NULL,
    script_id text NOT NULL,
    document jsonb NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_youtube_scripts_revision_check CHECK ((revision > 0)),
    CONSTRAINT member_youtube_scripts_script_id_check CHECK (((char_length(script_id) >= 1) AND (char_length(script_id) <= 80)))
);

CREATE TABLE video.studio_script_tombstones (
    id text NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE video.voice_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_key text NOT NULL,
    profile_id uuid NOT NULL,
    mode text NOT NULL,
    text text,
    source_audio_path text,
    output_path text,
    output_mime text,
    status text DEFAULT 'queued'::text NOT NULL,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    cleanup_pending boolean DEFAULT false NOT NULL,
    CONSTRAINT voice_jobs_input_check CHECK ((((mode = 'text'::text) AND (text IS NOT NULL) AND (length(btrim(text)) > 0) AND (source_audio_path IS NULL)) OR ((mode = 'audio'::text) AND (text IS NOT NULL) AND (length(btrim(text)) > 0) AND (source_audio_path IS NOT NULL)))),
    CONSTRAINT voice_jobs_mode_check CHECK ((mode = ANY (ARRAY['text'::text, 'audio'::text]))),
    CONSTRAINT voice_jobs_owner_key_check CHECK (((length(owner_key) >= 1) AND (length(owner_key) <= 200))),
    CONSTRAINT voice_jobs_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'running'::text, 'succeeded'::text, 'failed'::text]))),
    CONSTRAINT voice_jobs_text_check CHECK (((text IS NULL) OR (length(text) <= 5000)))
);

CREATE TABLE video.voice_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_key text NOT NULL,
    name text DEFAULT 'My voice'::text NOT NULL,
    sample_path text NOT NULL,
    artifact_path text,
    duration_ms integer,
    sample_mime text,
    status text DEFAULT 'pending'::text NOT NULL,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    consent_version text,
    consent_at timestamp with time zone,
    CONSTRAINT voice_profiles_consent_pair_check CHECK (((consent_version IS NULL) = (consent_at IS NULL))),
    CONSTRAINT voice_profiles_consent_version_check CHECK (((consent_version IS NULL) OR ((length(consent_version) >= 1) AND (length(consent_version) <= 40)))),
    CONSTRAINT voice_profiles_duration_ms_check CHECK (((duration_ms IS NULL) OR (duration_ms >= 0))),
    CONSTRAINT voice_profiles_name_check CHECK (((length(name) >= 1) AND (length(name) <= 120))),
    CONSTRAINT voice_profiles_owner_key_check CHECK (((length(owner_key) >= 1) AND (length(owner_key) <= 200))),
    CONSTRAINT voice_profiles_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'ready'::text, 'failed'::text])))
);

CREATE TABLE video.youtube_script_bookmarks (
    id text NOT NULL,
    script_id text NOT NULL,
    version_id text DEFAULT ''::text NOT NULL,
    line_index integer DEFAULT 0 NOT NULL,
    block_id text DEFAULT ''::text NOT NULL,
    chapter_title text DEFAULT ''::text NOT NULL,
    timestamp_label text DEFAULT '00:00'::text NOT NULL,
    excerpt text DEFAULT ''::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    color text DEFAULT 'amber'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT youtube_script_bookmarks_line_index_check CHECK ((line_index >= 0))
);

CREATE TABLE video.youtube_script_tags (
    id text NOT NULL,
    script_id text NOT NULL,
    tag text NOT NULL,
    color text DEFAULT 'emerald'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE video.youtube_script_versions (
    id text NOT NULL,
    script_id text NOT NULL,
    version_number integer NOT NULL,
    version_label text DEFAULT 'v1'::text NOT NULL,
    stage text DEFAULT 'merged'::text NOT NULL,
    source_script_id text DEFAULT ''::text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    duration_label text DEFAULT '10:00'::text NOT NULL,
    est_seconds integer DEFAULT 600 NOT NULL,
    spoken_words integer DEFAULT 0 NOT NULL,
    transcript text DEFAULT ''::text NOT NULL,
    blocks_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    chapters_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT youtube_script_versions_est_seconds_check CHECK ((est_seconds >= 0)),
    CONSTRAINT youtube_script_versions_spoken_words_check CHECK ((spoken_words >= 0)),
    CONSTRAINT youtube_script_versions_stage_check CHECK ((stage = ANY (ARRAY['raw'::text, 'problem'::text, 'method'::text, 'merged'::text, 'flagship'::text, 'edited'::text, 'final'::text]))),
    CONSTRAINT youtube_script_versions_version_number_check CHECK ((version_number >= 1))
);

CREATE TABLE video.youtube_scripts (
    id text NOT NULL,
    title text NOT NULL,
    category_id text DEFAULT 'merged'::text NOT NULL,
    series text DEFAULT ''::text NOT NULL,
    pattern text DEFAULT 'General'::text NOT NULL,
    difficulty text DEFAULT 'Medium'::text NOT NULL,
    leetcode_number integer,
    production_status text DEFAULT 'ready'::text NOT NULL,
    active_version_id text DEFAULT ''::text NOT NULL,
    active_version_number integer DEFAULT 1 NOT NULL,
    is_bookmarked boolean DEFAULT false NOT NULL,
    is_pinned boolean DEFAULT false NOT NULL,
    is_featured boolean DEFAULT false NOT NULL,
    key_concept text DEFAULT ''::text NOT NULL,
    thumbnail_idea text DEFAULT ''::text NOT NULL,
    youtube_desc text DEFAULT ''::text NOT NULL,
    visual_cues_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    slides_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    review_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    metadata_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT youtube_scripts_active_version_number_check CHECK ((active_version_number >= 1)),
    CONSTRAINT youtube_scripts_production_status_check CHECK ((production_status = ANY (ARRAY['draft'::text, 'review'::text, 'ready'::text, 'recorded'::text, 'published'::text])))
);

CREATE TABLE video.youtube_studio_preferences (
    profile_id text NOT NULL,
    ai_provider text DEFAULT 'openai'::text NOT NULL,
    ai_model text DEFAULT 'gpt-4o'::text NOT NULL,
    ai_api_key text DEFAULT ''::text NOT NULL,
    teleprompter_settings_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ai_spend_day date,
    ai_spend_cents numeric(14,6) DEFAULT 0 NOT NULL,
    ai_spend_calls integer DEFAULT 0 NOT NULL,
    CONSTRAINT youtube_studio_preferences_ai_spend_calls_check CHECK ((ai_spend_calls >= 0)),
    CONSTRAINT youtube_studio_preferences_ai_spend_cents_check CHECK ((ai_spend_cents >= (0)::numeric))
);



-- === PKS ===

ALTER TABLE ONLY video.member_video_creatives_documents
    ADD CONSTRAINT member_video_creatives_documents_pkey PRIMARY KEY (owner_profile_id, kind, document_id);

ALTER TABLE ONLY video.member_youtube_scripts
    ADD CONSTRAINT member_youtube_scripts_pkey PRIMARY KEY (owner_profile_id, script_id);

ALTER TABLE ONLY video.studio_script_tombstones
    ADD CONSTRAINT studio_script_tombstones_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.voice_jobs
    ADD CONSTRAINT voice_jobs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.voice_profiles
    ADD CONSTRAINT voice_profiles_id_owner_key_key UNIQUE (id, owner_key);

ALTER TABLE ONLY video.voice_profiles
    ADD CONSTRAINT voice_profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.youtube_script_bookmarks
    ADD CONSTRAINT youtube_script_bookmarks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.youtube_script_tags
    ADD CONSTRAINT youtube_script_tags_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.youtube_script_tags
    ADD CONSTRAINT youtube_script_tags_script_id_tag_key UNIQUE (script_id, tag);

ALTER TABLE ONLY video.youtube_script_versions
    ADD CONSTRAINT youtube_script_versions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.youtube_script_versions
    ADD CONSTRAINT youtube_script_versions_script_id_version_number_key UNIQUE (script_id, version_number);

ALTER TABLE ONLY video.youtube_scripts
    ADD CONSTRAINT youtube_scripts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY video.youtube_studio_preferences
    ADD CONSTRAINT youtube_studio_preferences_pkey PRIMARY KEY (profile_id);



-- === INDEXES ===

CREATE INDEX idx_youtube_script_bookmarks_script_line ON video.youtube_script_bookmarks USING btree (script_id, line_index, created_at DESC);

CREATE INDEX idx_youtube_script_tags_tag ON video.youtube_script_tags USING btree (tag, script_id);

CREATE INDEX idx_youtube_script_versions_script_num ON video.youtube_script_versions USING btree (script_id, version_number DESC);

CREATE INDEX idx_youtube_scripts_bookmarked_pinned ON video.youtube_scripts USING btree (is_bookmarked, is_pinned, updated_at DESC);

CREATE INDEX idx_youtube_scripts_category_status ON video.youtube_scripts USING btree (category_id, production_status, updated_at DESC);

CREATE INDEX voice_jobs_owner_created_idx ON video.voice_jobs USING btree (owner_key, created_at DESC);

CREATE INDEX voice_jobs_profile_created_idx ON video.voice_jobs USING btree (profile_id, created_at DESC);

CREATE INDEX voice_jobs_profile_owner_idx ON video.voice_jobs USING btree (profile_id, owner_key);

CREATE INDEX voice_profiles_owner_created_idx ON video.voice_profiles USING btree (owner_key, created_at DESC);



-- === FKS ===

ALTER TABLE ONLY video.voice_jobs
    ADD CONSTRAINT voice_jobs_profile_owner_fkey FOREIGN KEY (profile_id, owner_key) REFERENCES video.voice_profiles(id, owner_key) ON DELETE CASCADE;

ALTER TABLE ONLY video.youtube_script_bookmarks
    ADD CONSTRAINT youtube_script_bookmarks_script_id_fkey FOREIGN KEY (script_id) REFERENCES video.youtube_scripts(id) ON DELETE CASCADE;

ALTER TABLE ONLY video.youtube_script_tags
    ADD CONSTRAINT youtube_script_tags_script_id_fkey FOREIGN KEY (script_id) REFERENCES video.youtube_scripts(id) ON DELETE CASCADE;

ALTER TABLE ONLY video.youtube_script_versions
    ADD CONSTRAINT youtube_script_versions_script_id_fkey FOREIGN KEY (script_id) REFERENCES video.youtube_scripts(id) ON DELETE CASCADE;



-- === EXTRA V2 OBJECTS ===


-- Linear Video Studio catalog & asset hub (migrated from linear-video videos.sqlite, multi-user ready)
CREATE TABLE video.videos (
    key text NOT NULL,
    user_id uuid,
    kind text NOT NULL,
    id text NOT NULL,
    parent_key text,
    title text DEFAULT ''::text NOT NULL,
    problem_id text,
    status text NOT NULL,
    status_label text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone,
    updated_at timestamp with time zone,
    approved_at timestamp with time zone,
    published_at timestamp with time zone,
    youtube_id text,
    youtube_privacy text,
    duration_sec double precision,
    archived boolean DEFAULT false NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    hash text NOT NULL,
    first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    removed_at timestamp with time zone,
    CONSTRAINT videos_pkey PRIMARY KEY (key)
);
CREATE INDEX videos_kind_created_idx ON video.videos USING btree (kind, created_at);
CREATE INDEX videos_parent_idx ON video.videos USING btree (parent_key) WHERE (parent_key IS NOT NULL);
CREATE INDEX videos_problem_idx ON video.videos USING btree (problem_id) WHERE (problem_id IS NOT NULL);
CREATE INDEX videos_user_id_idx ON video.videos USING btree (user_id) WHERE (user_id IS NOT NULL);

CREATE TABLE video.video_events (
    id bigint GENERATED BY DEFAULT AS IDENTITY NOT NULL,
    video_key text NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    type text NOT NULL,
    from_value text,
    to_value text,
    CONSTRAINT video_events_pkey PRIMARY KEY (id),
    CONSTRAINT video_events_video_key_fkey FOREIGN KEY (video_key) REFERENCES video.videos(key) ON DELETE CASCADE
);
CREATE INDEX video_events_video_idx ON video.video_events USING btree (video_key, at);
CREATE INDEX video_events_at_idx ON video.video_events USING btree (at);

CREATE TABLE video.meta (
    key text NOT NULL,
    value text NOT NULL,
    CONSTRAINT video_meta_pkey PRIMARY KEY (key)
);

CREATE TABLE video.assets (
    asset_key text NOT NULL,
    user_id uuid,
    source text NOT NULL,
    path text NOT NULL,
    repository_path text DEFAULT ''::text NOT NULL,
    name text NOT NULL,
    kind text NOT NULL,
    folder text DEFAULT ''::text NOT NULL,
    project text DEFAULT ''::text NOT NULL,
    role text DEFAULT ''::text NOT NULL,
    size bigint DEFAULT 0 NOT NULL,
    modified_at timestamp with time zone NOT NULL,
    url text NOT NULL,
    content_hash text,
    rating integer DEFAULT 0 NOT NULL,
    favorite boolean DEFAULT false NOT NULL,
    color_label text DEFAULT ''::text NOT NULL,
    asset_status text DEFAULT 'active'::text NOT NULL,
    custom_title text DEFAULT ''::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    alt_text text DEFAULT ''::text NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    removed_at timestamp with time zone,
    CONSTRAINT assets_pkey PRIMARY KEY (asset_key)
);
CREATE INDEX assets_source_kind_idx ON video.assets USING btree (source, kind);
CREATE INDEX assets_hash_idx ON video.assets USING btree (content_hash) WHERE (content_hash IS NOT NULL);
CREATE INDEX assets_live_idx ON video.assets USING btree (asset_key, size, modified_at, content_hash) WHERE (removed_at IS NULL);
CREATE INDEX assets_user_id_idx ON video.assets USING btree (user_id) WHERE (user_id IS NOT NULL);

CREATE TABLE video.asset_tags (
    asset_key text NOT NULL,
    tag text NOT NULL,
    color text DEFAULT 'emerald'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT asset_tags_pkey PRIMARY KEY (asset_key, tag),
    CONSTRAINT asset_tags_asset_key_fkey FOREIGN KEY (asset_key) REFERENCES video.assets(asset_key) ON DELETE CASCADE
);
CREATE INDEX asset_tags_tag_idx ON video.asset_tags USING btree (tag);

CREATE TABLE video.asset_collections (
    id text NOT NULL,
    user_id uuid,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    color text DEFAULT 'emerald'::text NOT NULL,
    icon text DEFAULT 'folder'::text NOT NULL,
    smart_query text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT asset_collections_pkey PRIMARY KEY (id)
);

CREATE TABLE video.asset_collection_items (
    collection_id text NOT NULL,
    asset_key text NOT NULL,
    position integer DEFAULT 0 NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT asset_collection_items_pkey PRIMARY KEY (collection_id, asset_key),
    CONSTRAINT asset_collection_items_collection_id_fkey FOREIGN KEY (collection_id) REFERENCES video.asset_collections(id) ON DELETE CASCADE,
    CONSTRAINT asset_collection_items_asset_key_fkey FOREIGN KEY (asset_key) REFERENCES video.assets(asset_key) ON DELETE CASCADE
);
CREATE INDEX asset_collection_items_asset_idx ON video.asset_collection_items USING btree (asset_key);

CREATE TABLE video.asset_usages (
    id bigint GENERATED BY DEFAULT AS IDENTITY NOT NULL,
    asset_key text NOT NULL,
    entity_key text NOT NULL,
    entity_kind text NOT NULL,
    relation text NOT NULL,
    step text,
    piece_id text DEFAULT ''::text NOT NULL,
    label text DEFAULT ''::text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT asset_usages_pkey PRIMARY KEY (id),
    CONSTRAINT asset_usages_unique UNIQUE (asset_key, entity_key, relation, piece_id),
    CONSTRAINT asset_usages_asset_key_fkey FOREIGN KEY (asset_key) REFERENCES video.assets(asset_key) ON DELETE CASCADE
);
CREATE INDEX asset_usages_entity_idx ON video.asset_usages USING btree (entity_key);
CREATE INDEX asset_usages_asset_idx ON video.asset_usages USING btree (asset_key);

CREATE TABLE video.episode_pieces (
    piece_key text NOT NULL,
    user_id uuid,
    episode_id text NOT NULL,
    problem_id text NOT NULL,
    slot_id text NOT NULL,
    slot_index integer DEFAULT 0 NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    section text DEFAULT ''::text NOT NULL,
    pinned_version text,
    included boolean DEFAULT true NOT NULL,
    stage_plan text,
    stage_voice text,
    stage_record text,
    needs text,
    passed boolean DEFAULT false NOT NULL,
    duration_sec double precision,
    version_count integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone,
    CONSTRAINT episode_pieces_pkey PRIMARY KEY (piece_key)
);
CREATE INDEX episode_pieces_problem_idx ON video.episode_pieces USING btree (problem_id);

CREATE TABLE video.piece_versions (
    version_key text NOT NULL,
    user_id uuid,
    episode_id text NOT NULL,
    problem_id text NOT NULL,
    slot_id text NOT NULL,
    version text NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    origin_kind text,
    narration text DEFAULT ''::text NOT NULL,
    word_count integer DEFAULT 0 NOT NULL,
    cue_count integer DEFAULT 0 NOT NULL,
    duration_sec double precision,
    passed boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone,
    CONSTRAINT piece_versions_pkey PRIMARY KEY (version_key)
);
CREATE INDEX piece_versions_problem_idx ON video.piece_versions USING btree (problem_id, slot_id);

CREATE TABLE video.recipes (
    recipe_key text NOT NULL,
    user_id uuid,
    episode_id text NOT NULL,
    problem_id text NOT NULL,
    recipe_id text NOT NULL,
    label text NOT NULL,
    format text DEFAULT 'landscape'::text NOT NULL,
    piece_count integer DEFAULT 0 NOT NULL,
    duration_sec double precision,
    latest_job_id text,
    updated_at timestamp with time zone,
    CONSTRAINT recipes_pkey PRIMARY KEY (recipe_key)
);

CREATE TABLE video.voice_takes (
    take_key text NOT NULL,
    user_id uuid,
    source text NOT NULL,
    target text NOT NULL,
    line_id text NOT NULL,
    take_id text NOT NULL,
    is_live boolean DEFAULT false NOT NULL,
    is_ai boolean DEFAULT false NOT NULL,
    duration_sec double precision,
    lufs double precision,
    peak_db double precision,
    theme_id text,
    note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone,
    CONSTRAINT voice_takes_pkey PRIMARY KEY (take_key)
);
CREATE INDEX voice_takes_target_idx ON video.voice_takes USING btree (target, line_id);

CREATE TABLE video.release_reviews (
    review_id text NOT NULL,
    user_id uuid,
    episode_id text NOT NULL,
    problem_id text,
    job_id text,
    passed boolean DEFAULT false NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    finding_count integer DEFAULT 0 NOT NULL,
    dismissed_count integer DEFAULT 0 NOT NULL,
    model text,
    created_at timestamp with time zone,
    CONSTRAINT release_reviews_pkey PRIMARY KEY (review_id)
);

CREATE TABLE video.thumbnail_designs (
    design_key text NOT NULL,
    user_id uuid,
    kind text NOT NULL,
    id text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    category text DEFAULT ''::text NOT NULL,
    problem_id text,
    job_id text,
    layer_count integer DEFAULT 0 NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone,
    CONSTRAINT thumbnail_designs_pkey PRIMARY KEY (design_key)
);

CREATE TABLE video.focus_notes_catalog (
    doc_key text NOT NULL,
    user_id uuid,
    highlight_count integer DEFAULT 0 NOT NULL,
    strike_count integer DEFAULT 0 NOT NULL,
    note_count integer DEFAULT 0 NOT NULL,
    preview_text text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone,
    CONSTRAINT focus_notes_catalog_pkey PRIMARY KEY (doc_key)
);

CREATE TABLE video.studio_documents (
    doc_key text NOT NULL,
    user_id uuid,
    kind text NOT NULL,
    id text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    status text DEFAULT ''::text NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone,
    CONSTRAINT studio_documents_pkey PRIMARY KEY (doc_key)
);

CREATE TABLE video.studio_prefs (
    pref_key text NOT NULL,
    user_id uuid,
    category text DEFAULT 'general'::text NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT studio_prefs_pkey PRIMARY KEY (pref_key)
);
