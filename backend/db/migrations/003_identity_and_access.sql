-- Migration 003: Unified Identity, Auth, Storage, AI, Voice, CMS/Site, and Admin Platform Operations.
-- Connects public.profiles <-> kernel.tenants (Personal Tenant auto-provisioning) <-> kernel.users.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE public.admin_platform_report_deliveries (
    id bigint NOT NULL,
    run_id bigint NOT NULL,
    recipient text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    lease_token text DEFAULT ''::text NOT NULL,
    lease_expires_at timestamp with time zone,
    provider_id text DEFAULT ''::text NOT NULL,
    last_error text DEFAULT ''::text NOT NULL,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT admin_platform_report_deliveries_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT admin_platform_report_deliveries_last_error_check CHECK ((length(last_error) <= 2000)),
    CONSTRAINT admin_platform_report_deliveries_lease_token_check CHECK ((length(lease_token) <= 160)),
    CONSTRAINT admin_platform_report_deliveries_provider_id_check CHECK ((length(provider_id) <= 300)),
    CONSTRAINT admin_platform_report_deliveries_recipient_check CHECK (((length(btrim(recipient)) >= 3) AND (length(btrim(recipient)) <= 254))),
    CONSTRAINT admin_platform_report_deliveries_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sending'::text, 'sent'::text, 'failed'::text])))
);

CREATE TABLE public.admin_platform_report_runs (
    id bigint NOT NULL,
    kind text NOT NULL,
    scheduled_date date,
    report_period_start timestamp with time zone NOT NULL,
    report_period_end timestamp with time zone NOT NULL,
    report_timezone text DEFAULT 'UTC'::text NOT NULL,
    status text DEFAULT 'queued'::text NOT NULL,
    request_key text,
    requested_by uuid,
    recipient_count integer DEFAULT 0 NOT NULL,
    delivered_count integer DEFAULT 0 NOT NULL,
    metrics jsonb,
    last_error text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    CONSTRAINT admin_platform_report_delivered_check CHECK ((delivered_count <= recipient_count)),
    CONSTRAINT admin_platform_report_period_check CHECK ((report_period_end > report_period_start)),
    CONSTRAINT admin_platform_report_runs_delivered_count_check CHECK ((delivered_count >= 0)),
    CONSTRAINT admin_platform_report_runs_kind_check CHECK ((kind = ANY (ARRAY['scheduled'::text, 'manual'::text]))),
    CONSTRAINT admin_platform_report_runs_last_error_check CHECK ((length(last_error) <= 2000)),
    CONSTRAINT admin_platform_report_runs_recipient_count_check CHECK ((recipient_count >= 0)),
    CONSTRAINT admin_platform_report_runs_report_timezone_check CHECK (((length(btrim(report_timezone)) >= 1) AND (length(btrim(report_timezone)) <= 100))),
    CONSTRAINT admin_platform_report_runs_request_key_check CHECK (((request_key IS NULL) OR (length(request_key) <= 160))),
    CONSTRAINT admin_platform_report_runs_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'sending'::text, 'retrying'::text, 'sent'::text, 'partial'::text, 'failed'::text])))
);

CREATE TABLE public.admin_platform_report_settings (
    singleton boolean DEFAULT true NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    send_time time without time zone DEFAULT '08:00:00'::time without time zone NOT NULL,
    timezone text DEFAULT 'UTC'::text NOT NULL,
    recipients text[] DEFAULT ARRAY[]::text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT admin_platform_report_recipients_check CHECK (((cardinality(recipients) <= 20) AND ((NOT enabled) OR (cardinality(recipients) >= 1)))),
    CONSTRAINT admin_platform_report_settings_singleton_check CHECK (singleton),
    CONSTRAINT admin_platform_report_settings_timezone_check CHECK (((length(btrim(timezone)) >= 1) AND (length(btrim(timezone)) <= 100)))
);

CREATE TABLE public.admin_product_update_campaigns (
    id uuid NOT NULL,
    subject text NOT NULL,
    body text NOT NULL,
    created_by uuid,
    status text DEFAULT 'queued'::text NOT NULL,
    cursor_profile_id uuid,
    attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    lease_token uuid,
    lease_until timestamp with time zone,
    last_error text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT admin_product_update_campaigns_attempts_check CHECK (((attempts >= 0) AND (attempts <= 5))),
    CONSTRAINT admin_product_update_campaigns_body_check CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 8000))),
    CONSTRAINT admin_product_update_campaigns_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'preparing'::text, 'prepared'::text, 'failed'::text]))),
    CONSTRAINT admin_product_update_campaigns_subject_check CHECK (((length(btrim(subject)) >= 1) AND (length(btrim(subject)) <= 240)))
);

CREATE TABLE public.ai_account_spend_days (
    profile_id uuid NOT NULL,
    spend_date date NOT NULL,
    cost_cents numeric(18,6) NOT NULL,
    CONSTRAINT ai_account_spend_days_cost_cents_check CHECK ((cost_cents >= (0)::numeric))
);

CREATE TABLE public.ai_usage_ledger (
    id bigint NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    provider text DEFAULT 'openai'::text NOT NULL,
    model text NOT NULL,
    kind text NOT NULL,
    prompt_tokens integer DEFAULT 0 NOT NULL,
    completion_tokens integer DEFAULT 0 NOT NULL,
    cost_cents numeric(14,6) DEFAULT 0 NOT NULL,
    source text DEFAULT ''::text NOT NULL,
    usage_status text DEFAULT 'recorded'::text NOT NULL,
    CONSTRAINT ai_usage_ledger_completion_tokens_check CHECK ((completion_tokens >= 0)),
    CONSTRAINT ai_usage_ledger_cost_cents_check CHECK ((cost_cents >= (0)::numeric)),
    CONSTRAINT ai_usage_ledger_kind_check CHECK ((kind = ANY (ARRAY['chat'::text, 'embedding'::text]))),
    CONSTRAINT ai_usage_ledger_prompt_tokens_check CHECK ((prompt_tokens >= 0)),
    CONSTRAINT ai_usage_ledger_usage_status_check CHECK ((usage_status = ANY (ARRAY['reserved'::text, 'recorded'::text, 'uncertain'::text])))
);

CREATE TABLE public.analytics_alert_rules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    rule_key text NOT NULL,
    title text NOT NULL,
    metric_key text NOT NULL,
    comparator text NOT NULL,
    threshold numeric(12,4) NOT NULL,
    window_hours integer DEFAULT 24 NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    severity text DEFAULT 'warn'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT analytics_alert_rules_comparator_check CHECK ((comparator = ANY (ARRAY['lt'::text, 'gt'::text, 'lte'::text, 'gte'::text]))),
    CONSTRAINT analytics_alert_rules_metric_key_check CHECK (((length(metric_key) >= 1) AND (length(metric_key) <= 80))),
    CONSTRAINT analytics_alert_rules_rule_key_check CHECK (((length(rule_key) >= 1) AND (length(rule_key) <= 80))),
    CONSTRAINT analytics_alert_rules_severity_check CHECK ((severity = ANY (ARRAY['info'::text, 'warn'::text, 'critical'::text]))),
    CONSTRAINT analytics_alert_rules_title_check CHECK (((length(title) >= 1) AND (length(title) <= 140))),
    CONSTRAINT analytics_alert_rules_window_hours_check CHECK (((window_hours >= 1) AND (window_hours <= 720)))
);

CREATE TABLE public.analytics_integration_configs (
    provider text NOT NULL,
    display_name text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    public_identifier text DEFAULT ''::text NOT NULL,
    sample_rate numeric(5,4) DEFAULT 1.0000 NOT NULL,
    consent_required boolean DEFAULT true NOT NULL,
    debug_mode boolean DEFAULT false NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT analytics_integration_configs_display_name_check CHECK (((length(display_name) >= 1) AND (length(display_name) <= 120))),
    CONSTRAINT analytics_integration_configs_notes_check CHECK ((length(notes) <= 500)),
    CONSTRAINT analytics_integration_configs_provider_check CHECK ((provider = ANY (ARRAY['gtm'::text, 'ga4'::text, 'posthog'::text, 'first_party_engagement'::text, 'structured_logging'::text]))),
    CONSTRAINT analytics_integration_configs_public_identifier_check CHECK ((length(public_identifier) <= 120)),
    CONSTRAINT analytics_integration_configs_sample_rate_check CHECK (((sample_rate >= (0)::numeric) AND (sample_rate <= (1)::numeric)))
);

CREATE TABLE public.analytics_telemetry_logs (
    id bigint NOT NULL,
    category text NOT NULL,
    event_name text NOT NULL,
    outcome text DEFAULT 'ok'::text NOT NULL,
    plan_id text DEFAULT ''::text NOT NULL,
    feature_key text DEFAULT ''::text NOT NULL,
    meter_key text DEFAULT ''::text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT analytics_telemetry_logs_category_check CHECK ((category = ANY (ARRAY['billing'::text, 'entitlement'::text, 'analytics'::text, 'quota'::text]))),
    CONSTRAINT analytics_telemetry_logs_event_name_check CHECK (((length(event_name) >= 1) AND (length(event_name) <= 80))),
    CONSTRAINT analytics_telemetry_logs_feature_key_check CHECK ((length(feature_key) <= 80)),
    CONSTRAINT analytics_telemetry_logs_metadata_check CHECK ((octet_length((metadata)::text) <= 4096)),
    CONSTRAINT analytics_telemetry_logs_meter_key_check CHECK ((length(meter_key) <= 80)),
    CONSTRAINT analytics_telemetry_logs_outcome_check CHECK ((outcome = ANY (ARRAY['ok'::text, 'denied'::text, 'failure'::text]))),
    CONSTRAINT analytics_telemetry_logs_plan_id_check CHECK ((length(plan_id) <= 40))
);

CREATE TABLE public.auth_identities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    provider_subject text NOT NULL,
    email text,
    phone_e164 text,
    email_verified boolean DEFAULT false NOT NULL,
    phone_verified boolean DEFAULT false NOT NULL,
    claims jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_identities_email_length_check CHECK (((email IS NULL) OR (length(email) <= 254))),
    CONSTRAINT auth_identities_provider_check CHECK ((provider = ANY (ARRAY['google'::text, 'phone'::text, 'wallet'::text, 'github'::text]))),
    CONSTRAINT auth_identities_provider_data_check CHECK ((((provider = 'google'::text) AND (phone_e164 IS NULL) AND (NOT phone_verified) AND ((email IS NULL) OR email_verified)) OR ((provider = 'github'::text) AND (phone_e164 IS NULL) AND (NOT phone_verified) AND ((email IS NULL) OR email_verified)) OR ((provider = 'phone'::text) AND (email IS NULL) AND (NOT email_verified) AND phone_verified AND (phone_e164 = provider_subject) AND (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'::text)) OR ((provider = 'wallet'::text) AND (email IS NULL) AND (NOT email_verified) AND (phone_e164 IS NULL) AND (NOT phone_verified) AND (provider_subject ~ '^0x[0-9a-f]{40}$'::text)))),
    CONSTRAINT auth_identities_subject_check CHECK (((length(provider_subject) >= 1) AND (length(provider_subject) <= 255)))
);

CREATE TABLE public.auth_native_exchange_codes (
    code_hash bytea NOT NULL,
    profile_id uuid NOT NULL,
    client_id text NOT NULL,
    code_challenge bytea NOT NULL,
    session_epoch integer NOT NULL,
    account_created boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_native_exchange_codes_client_id_check CHECK ((client_id = 'linearbits-mobile'::text)),
    CONSTRAINT auth_native_exchange_codes_code_challenge_check CHECK ((octet_length(code_challenge) = 32)),
    CONSTRAINT auth_native_exchange_codes_code_hash_check CHECK ((octet_length(code_hash) = 32)),
    CONSTRAINT auth_native_exchange_codes_session_epoch_check CHECK ((session_epoch >= 0))
);

CREATE TABLE public.auth_oauth_states (
    state_hash bytea NOT NULL,
    provider text NOT NULL,
    profile_id uuid,
    nonce_hash bytea NOT NULL,
    session_binding_hash bytea NOT NULL,
    pkce_verifier_enc bytea NOT NULL,
    return_origin text NOT NULL,
    return_to text DEFAULT '/'::text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    native_client_id text,
    native_state text,
    native_code_challenge bytea,
    CONSTRAINT auth_oauth_native_request_check CHECK ((((native_client_id IS NULL) AND (native_state IS NULL) AND (native_code_challenge IS NULL)) OR ((native_client_id = 'linearbits-mobile'::text) AND (native_state ~ '^[A-Za-z0-9_-]{43,128}$'::text) AND (octet_length(native_code_challenge) = 32) AND (native_client_id IS NOT NULL) AND (native_state IS NOT NULL) AND (native_code_challenge IS NOT NULL)))),
    CONSTRAINT auth_oauth_states_hash_check CHECK (((octet_length(state_hash) = 32) AND (octet_length(nonce_hash) = 32) AND (octet_length(session_binding_hash) = 32))),
    CONSTRAINT auth_oauth_states_provider_check CHECK ((provider = ANY (ARRAY['google'::text, 'github'::text]))),
    CONSTRAINT auth_oauth_states_verifier_check CHECK (((octet_length(pkce_verifier_enc) >= 60) AND (octet_length(pkce_verifier_enc) <= 256)))
);

CREATE TABLE public.auth_otp_challenges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid,
    phone_e164 text NOT NULL,
    channel text NOT NULL,
    provider_challenge_id text NOT NULL,
    session_binding_hash bytea NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_otp_attempts_check CHECK (((attempts >= 0) AND (attempts <= 10))),
    CONSTRAINT auth_otp_binding_check CHECK ((octet_length(session_binding_hash) = 32)),
    CONSTRAINT auth_otp_channel_check CHECK ((channel = ANY (ARRAY['sms'::text, 'whatsapp'::text]))),
    CONSTRAINT auth_otp_phone_check CHECK ((phone_e164 ~ '^\+[1-9][0-9]{7,14}$'::text))
);

CREATE TABLE public.auth_siwe_challenges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid,
    nonce_hash bytea NOT NULL,
    session_binding_hash bytea NOT NULL,
    domain text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_siwe_attempts_check CHECK (((attempts >= 0) AND (attempts <= 10))),
    CONSTRAINT auth_siwe_binding_check CHECK ((octet_length(session_binding_hash) = 32)),
    CONSTRAINT auth_siwe_domain_len_check CHECK (((length(domain) >= 1) AND (length(domain) <= 253))),
    CONSTRAINT auth_siwe_nonce_hash_check CHECK ((octet_length(nonce_hash) = 32))
);

CREATE TABLE public.client_error_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid,
    fingerprint text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    stack text DEFAULT ''::text NOT NULL,
    where_at text DEFAULT ''::text NOT NULL,
    url text DEFAULT ''::text NOT NULL,
    release_id text DEFAULT ''::text NOT NULL,
    app text DEFAULT 'learn'::text NOT NULL,
    tags jsonb DEFAULT '{}'::jsonb NOT NULL,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    user_agent text DEFAULT ''::text NOT NULL,
    client_ip text DEFAULT ''::text NOT NULL,
    occurred_at timestamp with time zone,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_error_reports_app_check CHECK (((length(app) >= 1) AND (length(app) <= 40))),
    CONSTRAINT client_error_reports_client_ip_check CHECK ((length(client_ip) <= 64)),
    CONSTRAINT client_error_reports_extra_check CHECK (((jsonb_typeof(extra) = 'object'::text) AND (octet_length((extra)::text) <= 8192))),
    CONSTRAINT client_error_reports_fingerprint_check CHECK (((length(fingerprint) >= 1) AND (length(fingerprint) <= 64))),
    CONSTRAINT client_error_reports_message_check CHECK ((length(message) <= 300)),
    CONSTRAINT client_error_reports_name_check CHECK ((length(name) <= 120)),
    CONSTRAINT client_error_reports_release_id_check CHECK ((length(release_id) <= 60)),
    CONSTRAINT client_error_reports_stack_check CHECK ((length(stack) <= 4000)),
    CONSTRAINT client_error_reports_tags_check CHECK (((jsonb_typeof(tags) = 'object'::text) AND (octet_length((tags)::text) <= 2048))),
    CONSTRAINT client_error_reports_url_check CHECK ((length(url) <= 500)),
    CONSTRAINT client_error_reports_user_agent_check CHECK ((length(user_agent) <= 512)),
    CONSTRAINT client_error_reports_where_at_check CHECK ((length(where_at) <= 80))
);

CREATE TABLE public.client_error_triage (
    fingerprint text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_error_triage_status_check CHECK ((status = ANY (ARRAY['open'::text, 'resolved'::text, 'muted'::text])))
);

CREATE TABLE public.comp_invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    plan_id text DEFAULT 'pro'::text NOT NULL,
    duration text NOT NULL,
    token_hash text,
    note text DEFAULT ''::text NOT NULL,
    granted_by_profile_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    redeemed_at timestamp with time zone,
    redeemed_by_profile_id uuid,
    granted_until timestamp with time zone,
    revoked_at timestamp with time zone,
    revoked_by_profile_id uuid,
    operation_ref text,
    source text DEFAULT 'admin'::text NOT NULL,
    referrer_profile_id uuid,
    referrer_rewarded_at timestamp with time zone,
    referral_claim boolean DEFAULT false NOT NULL,
    granted_from timestamp with time zone,
    CONSTRAINT comp_invitations_duration_check CHECK ((duration = ANY (ARRAY['week'::text, 'two_week'::text, 'month'::text, 'year'::text]))),
    CONSTRAINT comp_invitations_referral_claim_source_check CHECK (((NOT referral_claim) OR (source = 'referral'::text))),
    CONSTRAINT comp_invitations_source_check CHECK ((source = ANY (ARRAY['admin'::text, 'referral'::text])))
);

CREATE TABLE public.company_contact_leads (
    id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    topic text DEFAULT 'general'::text NOT NULL,
    message text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.email_activation_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    email text NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.error_source_maps (
    release_id text NOT NULL,
    asset text NOT NULL,
    source_map jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT error_source_maps_asset_check CHECK (((length(asset) >= 1) AND (length(asset) <= 180))),
    CONSTRAINT error_source_maps_release_id_check CHECK (((length(release_id) >= 1) AND (length(release_id) <= 60))),
    CONSTRAINT error_source_maps_source_map_check CHECK ((octet_length((source_map)::text) <= 10000000))
);

CREATE TABLE public.feature_flag_overrides (
    key text NOT NULL,
    enabled boolean NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    reason text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    reset_to_default boolean DEFAULT false NOT NULL,
    CONSTRAINT feature_flag_overrides_key_shape CHECK ((key ~ '^[a-z][a-z0-9_]{1,63}$'::text)),
    CONSTRAINT feature_flag_overrides_reason_check CHECK (((char_length(reason) >= 3) AND (char_length(reason) <= 500))),
    CONSTRAINT feature_flag_overrides_version_check CHECK ((version > 0))
);

CREATE TABLE public.friends (
    profile_id uuid NOT NULL,
    friend_profile_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT friends_check CHECK ((profile_id <> friend_profile_id)),
    CONSTRAINT friends_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'recent'::text])))
);

CREATE TABLE public.mail_send_days (
    day date NOT NULL,
    count integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mail_send_days_count_check CHECK ((count >= 0))
);

CREATE TABLE public.member_video_creatives_documents (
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

CREATE TABLE public.member_youtube_scripts (
    owner_profile_id uuid NOT NULL,
    script_id text NOT NULL,
    document jsonb NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_youtube_scripts_revision_check CHECK ((revision > 0)),
    CONSTRAINT member_youtube_scripts_script_id_check CHECK (((char_length(script_id) >= 1) AND (char_length(script_id) <= 80)))
);

CREATE TABLE public.ops_alert_events (
    key text NOT NULL,
    last_fired_at timestamp with time zone DEFAULT now() NOT NULL,
    last_message text DEFAULT ''::text NOT NULL,
    fire_count integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    acknowledged_at timestamp with time zone,
    acknowledged_by uuid
);

CREATE TABLE public.pages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    summary text,
    content jsonb DEFAULT '{"root": [], "version": 1}'::jsonb NOT NULL,
    published boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.password_reset_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_agent text DEFAULT ''::text NOT NULL
);

CREATE TABLE public.platform_ai_settings (
    id boolean DEFAULT true NOT NULL,
    platform_fallback_enabled boolean DEFAULT false NOT NULL,
    disabled_providers text[] DEFAULT '{}'::text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT platform_ai_settings_id_check CHECK (id)
);

CREATE TABLE public.product_engagement_events (
    id uuid NOT NULL,
    profile_id uuid NOT NULL,
    session_id uuid NOT NULL,
    name text NOT NULL,
    section text DEFAULT ''::text NOT NULL,
    feature text DEFAULT ''::text NOT NULL,
    action text DEFAULT ''::text NOT NULL,
    outcome text DEFAULT ''::text NOT NULL,
    problem_id text DEFAULT ''::text NOT NULL,
    room_id text DEFAULT ''::text NOT NULL,
    plan_id text DEFAULT ''::text NOT NULL,
    pattern text DEFAULT ''::text NOT NULL,
    content_id text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    plan_id_at_event text DEFAULT ''::text NOT NULL,
    CONSTRAINT product_engagement_events_action_check CHECK ((length(action) <= 48)),
    CONSTRAINT product_engagement_events_content_id_check CHECK ((length(content_id) <= 160)),
    CONSTRAINT product_engagement_events_feature_check CHECK ((length(feature) <= 48)),
    CONSTRAINT product_engagement_events_name_check CHECK (((length(name) >= 1) AND (length(name) <= 48))),
    CONSTRAINT product_engagement_events_outcome_check CHECK ((length(outcome) <= 32)),
    CONSTRAINT product_engagement_events_pattern_check CHECK ((length(pattern) <= 80)),
    CONSTRAINT product_engagement_events_plan_id_check CHECK ((length(plan_id) <= 160)),
    CONSTRAINT product_engagement_events_problem_id_check CHECK ((length(problem_id) <= 160)),
    CONSTRAINT product_engagement_events_room_id_check CHECK ((length(room_id) <= 160)),
    CONSTRAINT product_engagement_events_section_check CHECK ((length(section) <= 48))
);

CREATE TABLE public.profile_ai_feature_routes (
    profile_id uuid NOT NULL,
    feature text NOT NULL,
    provider text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_ai_feature_routes_feature_check CHECK ((feature = ANY (ARRAY['resume'::text, 'writing'::text, 'apply'::text]))),
    CONSTRAINT profile_ai_feature_routes_provider_check CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text, 'gemini'::text, 'xai'::text, 'mistral'::text, 'groq'::text, 'openrouter'::text])))
);

CREATE TABLE public.profile_ai_integrations (
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    api_key_enc bytea NOT NULL,
    secret_hint text DEFAULT ''::text NOT NULL,
    model text NOT NULL,
    active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_ai_integrations_provider_check CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text, 'gemini'::text, 'xai'::text, 'mistral'::text, 'groq'::text, 'openrouter'::text])))
);

CREATE TABLE public.profile_ai_usage_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    feature text DEFAULT ''::text NOT NULL,
    provider text DEFAULT ''::text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'ok'::text NOT NULL,
    prompt_tokens integer DEFAULT 0 NOT NULL,
    completion_tokens integer DEFAULT 0 NOT NULL,
    latency_ms integer DEFAULT 0 NOT NULL,
    error_message text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_ai_usage_events_status_check CHECK ((status = ANY (ARRAY['ok'::text, 'error'::text, 'rejected'::text])))
);

CREATE TABLE public.profile_storage_integrations (
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    auth_kind text NOT NULL,
    credentials_enc bytea NOT NULL,
    secret_hint text DEFAULT ''::text NOT NULL,
    account_label text DEFAULT ''::text NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    scopes text[] DEFAULT '{}'::text[] NOT NULL,
    token_expires_at timestamp with time zone,
    active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_storage_integrations_auth_kind_check CHECK ((auth_kind = ANY (ARRAY['oauth'::text, 's3'::text]))),
    CONSTRAINT profile_storage_integrations_config_check CHECK ((jsonb_typeof(config) = 'object'::text)),
    CONSTRAINT profile_storage_integrations_provider_check CHECK ((provider = ANY (ARRAY['google_drive'::text, 'onedrive'::text, 'dropbox'::text, 's3'::text])))
);

CREATE TABLE public.profile_storage_oauth_states (
    state_hash bytea NOT NULL,
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    verifier_enc bytea NOT NULL,
    activate boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_storage_oauth_states_provider_check CHECK ((provider = ANY (ARRAY['google_drive'::text, 'onedrive'::text, 'dropbox'::text])))
);

CREATE TABLE public.profile_storage_operations (
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    lease_token text NOT NULL,
    operation_kind text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_storage_operations_operation_kind_check CHECK ((operation_kind = ANY (ARRAY['refresh'::text, 'replace'::text, 'delete'::text]))),
    CONSTRAINT profile_storage_operations_provider_check CHECK ((provider = ANY (ARRAY['google_drive'::text, 'onedrive'::text, 'dropbox'::text, 's3'::text])))
);

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_token text,
    display_name text DEFAULT ('Guest-'::text || upper(substr(md5((random())::text), 1, 4))) NOT NULL,
    avatar_seed text DEFAULT md5((random())::text) NOT NULL,
    is_anonymous boolean DEFAULT true NOT NULL,
    xp integer DEFAULT 0 NOT NULL,
    level integer GENERATED ALWAYS AS ((1 + (floor(sqrt(((xp)::numeric / 100.0))))::integer)) STORED,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    personal_room_code text,
    email text,
    password_hash text,
    is_admin boolean DEFAULT false NOT NULL,
    openai_api_key_enc bytea,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    plan_id text DEFAULT 'free'::text NOT NULL,
    subscription_status text DEFAULT 'none'::text NOT NULL,
    stripe_customer_id text,
    stripe_subscription_id text,
    current_period_end timestamp with time zone,
    admin_role text,
    session_epoch integer DEFAULT 0 NOT NULL,
    username text,
    stripe_subscription_event_at timestamp with time zone,
    account_status text DEFAULT 'active'::text NOT NULL,
    suspended_at timestamp with time zone,
    suspension_reason text,
    suspended_by_profile_id uuid,
    billing_price_book text DEFAULT 'standard'::text NOT NULL,
    is_test boolean DEFAULT false NOT NULL,
    admin_modules jsonb DEFAULT '{}'::jsonb NOT NULL,
    email_verified_at timestamp with time zone,
    billing_interval text,
    registered_at timestamp with time zone,
    access_revoked_through timestamp with time zone,
    stripe_subscription_event_marks jsonb DEFAULT '{}'::jsonb NOT NULL,
    terms_accepted_at timestamp with time zone,
    terms_version text,
    stripe_reconcile_retry_at timestamp with time zone,
    stripe_reconcile_failures integer DEFAULT 0 NOT NULL,
    subscription_cancel_at_period_end boolean DEFAULT false NOT NULL,
    subscription_cancel_at timestamp with time zone,
    past_due_since timestamp with time zone,
    CONSTRAINT profiles_account_status_check CHECK ((account_status = ANY (ARRAY['active'::text, 'suspended'::text]))),
    CONSTRAINT profiles_admin_modules_object CHECK ((jsonb_typeof(admin_modules) = 'object'::text)),
    CONSTRAINT profiles_billing_interval_check CHECK (((billing_interval IS NULL) OR (billing_interval = ANY (ARRAY['week'::text, 'month'::text, 'year'::text])))),
    CONSTRAINT profiles_billing_price_book_check CHECK ((billing_price_book = ANY (ARRAY['standard'::text, 'access'::text]))),
    CONSTRAINT profiles_username_format_check CHECK (((username IS NULL) OR (username ~ '^[a-z0-9][a-z0-9_.-]{2,29}$'::text))),
    CONSTRAINT profiles_xp_check CHECK ((xp >= 0)),
    personal_tenant_id uuid DEFAULT kernel.system_tenant_id() NOT NULL
);

CREATE TABLE public.referral_codes (
    profile_id uuid NOT NULL,
    code text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    disabled_at timestamp with time zone,
    disabled_reason text,
    CONSTRAINT referral_codes_code_check CHECK ((code ~ '^[A-Z0-9]{8}$'::text))
);

CREATE TABLE public.referral_milestone_awards (
    profile_id uuid NOT NULL,
    referrals integer NOT NULL,
    reward text NOT NULL,
    comp_invitation_id uuid,
    awarded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT referral_milestone_awards_referrals_check CHECK (((referrals >= 1) AND (referrals <= 1000))),
    CONSTRAINT referral_milestone_awards_reward_check CHECK ((reward = ANY (ARRAY['week'::text, 'two_week'::text, 'month'::text, 'year'::text])))
);

CREATE TABLE public.referral_program (
    id boolean DEFAULT true NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    referee_reward text DEFAULT 'week'::text NOT NULL,
    referrer_reward text DEFAULT 'week'::text NOT NULL,
    reward_cap integer DEFAULT 10 NOT NULL,
    reward_window_days integer DEFAULT 90 NOT NULL,
    milestones jsonb DEFAULT '[{"reward": "two_week", "referrals": 3}, {"reward": "month", "referrals": 10}]'::jsonb NOT NULL,
    share_message text DEFAULT 'I''m learning algorithms on LinearBits — here''s a free week of Pro.'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by_profile_id uuid,
    CONSTRAINT referral_program_id_check CHECK (id),
    CONSTRAINT referral_program_milestones_check CHECK ((jsonb_typeof(milestones) = 'array'::text)),
    CONSTRAINT referral_program_referee_reward_check CHECK ((referee_reward = ANY (ARRAY['week'::text, 'two_week'::text, 'month'::text, 'year'::text]))),
    CONSTRAINT referral_program_referrer_reward_check CHECK ((referrer_reward = ANY (ARRAY['week'::text, 'two_week'::text, 'month'::text, 'year'::text]))),
    CONSTRAINT referral_program_reward_cap_check CHECK (((reward_cap >= 0) AND (reward_cap <= 1000))),
    CONSTRAINT referral_program_reward_window_days_check CHECK (((reward_window_days >= 1) AND (reward_window_days <= 3650))),
    CONSTRAINT referral_program_share_message_check CHECK ((char_length(share_message) <= 280))
);

CREATE TABLE public.referral_visits (
    id bigint NOT NULL,
    code text NOT NULL,
    visitor_hash text NOT NULL,
    landing_path text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT referral_visits_code_check CHECK ((code ~ '^[A-Z0-9]{8}$'::text)),
    CONSTRAINT referral_visits_landing_path_check CHECK ((char_length(landing_path) <= 200)),
    CONSTRAINT referral_visits_visitor_hash_check CHECK ((char_length(visitor_hash) = 64))
);

CREATE TABLE public.sessions (
    token text NOT NULL,
    data bytea NOT NULL,
    expiry timestamp with time zone NOT NULL
);

CREATE TABLE public.site_config (
    key text NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.studio_script_tombstones (
    id text NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.terms_acceptances (
    id bigint NOT NULL,
    profile_id uuid NOT NULL,
    version text NOT NULL,
    accepted_at timestamp with time zone DEFAULT now() NOT NULL,
    surface text DEFAULT ''::text NOT NULL,
    CONSTRAINT terms_acceptances_surface_check CHECK ((surface = ANY (ARRAY[''::text, 'signup'::text, 'profile'::text, 'onboarding'::text, 'checkout'::text])))
);

CREATE TABLE public.user_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_profile_id uuid NOT NULL,
    purpose text NOT NULL,
    storage_key text NOT NULL,
    file_name text DEFAULT ''::text NOT NULL,
    content_type text DEFAULT ''::text NOT NULL,
    size_bytes bigint DEFAULT 0 NOT NULL,
    sha256 text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_files_purpose_check CHECK ((purpose = 'resume_original'::text))
);

CREATE TABLE public.voice_jobs (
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

CREATE TABLE public.voice_profiles (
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

CREATE TABLE public.youtube_script_bookmarks (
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

CREATE TABLE public.youtube_script_tags (
    id text NOT NULL,
    script_id text NOT NULL,
    tag text NOT NULL,
    color text DEFAULT 'emerald'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.youtube_script_versions (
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

CREATE TABLE public.youtube_scripts (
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

CREATE TABLE public.youtube_studio_preferences (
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

CREATE TABLE public.youtube_studio_resource_meta (
    singleton boolean DEFAULT true NOT NULL,
    seeded_at timestamp with time zone,
    CONSTRAINT youtube_studio_resource_meta_singleton_check CHECK (singleton)
);

CREATE TABLE public.youtube_studio_resources (
    id text NOT NULL,
    name text NOT NULL,
    url text NOT NULL,
    lane text NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    license_note text DEFAULT ''::text NOT NULL,
    source_url text DEFAULT ''::text NOT NULL,
    source_forge text DEFAULT ''::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    CONSTRAINT youtube_studio_resources_lane_check CHECK ((lane = ANY (ARRAY['ideas'::text, 'script'::text, 'record'::text, 'edit'::text, 'images'::text, 'footage'::text, 'sound'::text, 'post'::text]))),
    CONSTRAINT youtube_studio_resources_source_forge_check CHECK ((source_forge = ANY (ARRAY[''::text, 'github'::text, 'gitlab'::text, 'other'::text])))
);

CREATE SEQUENCE public.admin_platform_report_deliveries_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE public.admin_platform_report_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE public.ai_usage_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE public.analytics_telemetry_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE public.referral_visits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE public.terms_acceptances_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.admin_platform_report_deliveries_id_seq OWNED BY public.admin_platform_report_deliveries.id;

ALTER SEQUENCE public.admin_platform_report_runs_id_seq OWNED BY public.admin_platform_report_runs.id;

ALTER SEQUENCE public.ai_usage_ledger_id_seq OWNED BY public.ai_usage_ledger.id;

ALTER SEQUENCE public.analytics_telemetry_logs_id_seq OWNED BY public.analytics_telemetry_logs.id;

ALTER SEQUENCE public.referral_visits_id_seq OWNED BY public.referral_visits.id;

ALTER SEQUENCE public.terms_acceptances_id_seq OWNED BY public.terms_acceptances.id;

ALTER TABLE ONLY public.admin_platform_report_deliveries ALTER COLUMN id SET DEFAULT nextval('public.admin_platform_report_deliveries_id_seq'::regclass);

ALTER TABLE ONLY public.admin_platform_report_runs ALTER COLUMN id SET DEFAULT nextval('public.admin_platform_report_runs_id_seq'::regclass);

ALTER TABLE ONLY public.ai_usage_ledger ALTER COLUMN id SET DEFAULT nextval('public.ai_usage_ledger_id_seq'::regclass);

ALTER TABLE ONLY public.analytics_telemetry_logs ALTER COLUMN id SET DEFAULT nextval('public.analytics_telemetry_logs_id_seq'::regclass);

ALTER TABLE ONLY public.referral_visits ALTER COLUMN id SET DEFAULT nextval('public.referral_visits_id_seq'::regclass);

ALTER TABLE ONLY public.terms_acceptances ALTER COLUMN id SET DEFAULT nextval('public.terms_acceptances_id_seq'::regclass);

ALTER TABLE ONLY public.admin_platform_report_deliveries
    ADD CONSTRAINT admin_platform_report_deliveries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.admin_platform_report_deliveries
    ADD CONSTRAINT admin_platform_report_deliveries_run_id_recipient_key UNIQUE (run_id, recipient);

ALTER TABLE ONLY public.admin_platform_report_runs
    ADD CONSTRAINT admin_platform_report_runs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.admin_platform_report_settings
    ADD CONSTRAINT admin_platform_report_settings_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY public.admin_product_update_campaigns
    ADD CONSTRAINT admin_product_update_campaigns_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ai_account_spend_days
    ADD CONSTRAINT ai_account_spend_days_pkey PRIMARY KEY (profile_id, spend_date);

ALTER TABLE ONLY public.ai_usage_ledger
    ADD CONSTRAINT ai_usage_ledger_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.analytics_alert_rules
    ADD CONSTRAINT analytics_alert_rules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.analytics_alert_rules
    ADD CONSTRAINT analytics_alert_rules_rule_key_key UNIQUE (rule_key);

ALTER TABLE ONLY public.analytics_integration_configs
    ADD CONSTRAINT analytics_integration_configs_pkey PRIMARY KEY (provider);

ALTER TABLE ONLY public.analytics_telemetry_logs
    ADD CONSTRAINT analytics_telemetry_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.auth_identities
    ADD CONSTRAINT auth_identities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.auth_identities
    ADD CONSTRAINT auth_identities_provider_provider_subject_key UNIQUE (provider, provider_subject);

ALTER TABLE ONLY public.auth_native_exchange_codes
    ADD CONSTRAINT auth_native_exchange_codes_pkey PRIMARY KEY (code_hash);

ALTER TABLE ONLY public.auth_oauth_states
    ADD CONSTRAINT auth_oauth_states_pkey PRIMARY KEY (state_hash);

ALTER TABLE ONLY public.auth_otp_challenges
    ADD CONSTRAINT auth_otp_challenges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.auth_otp_challenges
    ADD CONSTRAINT auth_otp_challenges_provider_challenge_id_key UNIQUE (provider_challenge_id);

ALTER TABLE ONLY public.auth_siwe_challenges
    ADD CONSTRAINT auth_siwe_challenges_nonce_hash_key UNIQUE (nonce_hash);

ALTER TABLE ONLY public.auth_siwe_challenges
    ADD CONSTRAINT auth_siwe_challenges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_error_reports
    ADD CONSTRAINT client_error_reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_error_triage
    ADD CONSTRAINT client_error_triage_pkey PRIMARY KEY (fingerprint);

ALTER TABLE ONLY public.comp_invitations
    ADD CONSTRAINT comp_invitations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.company_contact_leads
    ADD CONSTRAINT company_contact_leads_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.email_activation_tokens
    ADD CONSTRAINT email_activation_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.error_source_maps
    ADD CONSTRAINT error_source_maps_pkey PRIMARY KEY (release_id, asset);

ALTER TABLE ONLY public.feature_flag_overrides
    ADD CONSTRAINT feature_flag_overrides_pkey PRIMARY KEY (key);

ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_pkey PRIMARY KEY (profile_id, friend_profile_id);

ALTER TABLE ONLY public.mail_send_days
    ADD CONSTRAINT mail_send_days_pkey PRIMARY KEY (day);

ALTER TABLE ONLY public.member_video_creatives_documents
    ADD CONSTRAINT member_video_creatives_documents_pkey PRIMARY KEY (owner_profile_id, kind, document_id);

ALTER TABLE ONLY public.member_youtube_scripts
    ADD CONSTRAINT member_youtube_scripts_pkey PRIMARY KEY (owner_profile_id, script_id);

ALTER TABLE ONLY public.ops_alert_events
    ADD CONSTRAINT ops_alert_events_pkey PRIMARY KEY (key);

ALTER TABLE ONLY public.pages
    ADD CONSTRAINT pages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pages
    ADD CONSTRAINT pages_slug_key UNIQUE (slug);

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.platform_ai_settings
    ADD CONSTRAINT platform_ai_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.product_engagement_events
    ADD CONSTRAINT product_engagement_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profile_ai_feature_routes
    ADD CONSTRAINT profile_ai_feature_routes_pkey PRIMARY KEY (profile_id, feature);

ALTER TABLE ONLY public.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_pkey PRIMARY KEY (profile_id, provider);

ALTER TABLE ONLY public.profile_ai_usage_events
    ADD CONSTRAINT profile_ai_usage_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profile_storage_integrations
    ADD CONSTRAINT profile_storage_integrations_pkey PRIMARY KEY (profile_id, provider);

ALTER TABLE ONLY public.profile_storage_oauth_states
    ADD CONSTRAINT profile_storage_oauth_states_pkey PRIMARY KEY (state_hash);

ALTER TABLE ONLY public.profile_storage_operations
    ADD CONSTRAINT profile_storage_operations_pkey PRIMARY KEY (profile_id, provider);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_email_key UNIQUE (email);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_personal_room_code_key UNIQUE (personal_room_code);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_session_token_key UNIQUE (session_token);

ALTER TABLE ONLY public.referral_codes
    ADD CONSTRAINT referral_codes_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.referral_milestone_awards
    ADD CONSTRAINT referral_milestone_awards_pkey PRIMARY KEY (profile_id, referrals);

ALTER TABLE ONLY public.referral_program
    ADD CONSTRAINT referral_program_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.referral_visits
    ADD CONSTRAINT referral_visits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token);

ALTER TABLE ONLY public.site_config
    ADD CONSTRAINT site_config_pkey PRIMARY KEY (key);

ALTER TABLE ONLY public.studio_script_tombstones
    ADD CONSTRAINT studio_script_tombstones_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.terms_acceptances
    ADD CONSTRAINT terms_acceptances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_files
    ADD CONSTRAINT user_files_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_files
    ADD CONSTRAINT user_files_storage_key_key UNIQUE (storage_key);

ALTER TABLE ONLY public.voice_jobs
    ADD CONSTRAINT voice_jobs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.voice_profiles
    ADD CONSTRAINT voice_profiles_id_owner_key_key UNIQUE (id, owner_key);

ALTER TABLE ONLY public.voice_profiles
    ADD CONSTRAINT voice_profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.youtube_script_bookmarks
    ADD CONSTRAINT youtube_script_bookmarks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.youtube_script_tags
    ADD CONSTRAINT youtube_script_tags_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.youtube_script_tags
    ADD CONSTRAINT youtube_script_tags_script_id_tag_key UNIQUE (script_id, tag);

ALTER TABLE ONLY public.youtube_script_versions
    ADD CONSTRAINT youtube_script_versions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.youtube_script_versions
    ADD CONSTRAINT youtube_script_versions_script_id_version_number_key UNIQUE (script_id, version_number);

ALTER TABLE ONLY public.youtube_scripts
    ADD CONSTRAINT youtube_scripts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.youtube_studio_preferences
    ADD CONSTRAINT youtube_studio_preferences_pkey PRIMARY KEY (profile_id);

ALTER TABLE ONLY public.youtube_studio_resource_meta
    ADD CONSTRAINT youtube_studio_resource_meta_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY public.youtube_studio_resources
    ADD CONSTRAINT youtube_studio_resources_pkey PRIMARY KEY (id);

CREATE INDEX admin_platform_report_deliveries_due_idx ON public.admin_platform_report_deliveries USING btree (next_attempt_at, id) WHERE (status = ANY (ARRAY['pending'::text, 'sending'::text, 'failed'::text]));

CREATE UNIQUE INDEX admin_platform_report_request_key_uidx ON public.admin_platform_report_runs USING btree (request_key) WHERE (request_key IS NOT NULL);

CREATE INDEX admin_platform_report_runs_created_idx ON public.admin_platform_report_runs USING btree (created_at DESC);

CREATE UNIQUE INDEX admin_platform_report_scheduled_date_uidx ON public.admin_platform_report_runs USING btree (scheduled_date) WHERE (kind = 'scheduled'::text);

CREATE INDEX admin_product_update_campaigns_due_idx ON public.admin_product_update_campaigns USING btree (next_attempt_at, created_at) WHERE (status = ANY (ARRAY['queued'::text, 'preparing'::text]));

CREATE INDEX ai_usage_ledger_occurred_idx ON public.ai_usage_ledger USING btree (occurred_at DESC);

CREATE INDEX analytics_telemetry_logs_cat_outcome_created_idx ON public.analytics_telemetry_logs USING btree (category, outcome, created_at DESC);

CREATE INDEX analytics_telemetry_logs_created_cat_idx ON public.analytics_telemetry_logs USING btree (created_at DESC, category);

CREATE INDEX analytics_telemetry_logs_created_id_idx ON public.analytics_telemetry_logs USING btree (created_at, id);

CREATE INDEX analytics_telemetry_logs_event_created_idx ON public.analytics_telemetry_logs USING btree (event_name, created_at DESC);

CREATE INDEX auth_identities_profile_idx ON public.auth_identities USING btree (profile_id);

CREATE INDEX auth_native_exchange_expiry_idx ON public.auth_native_exchange_codes USING btree (expires_at);

CREATE INDEX auth_oauth_states_expiry_idx ON public.auth_oauth_states USING btree (expires_at);

CREATE INDEX auth_otp_challenges_binding_created_idx ON public.auth_otp_challenges USING btree (session_binding_hash, created_at DESC);

CREATE INDEX auth_otp_challenges_consumed_idx ON public.auth_otp_challenges USING btree (consumed_at) WHERE (consumed_at IS NOT NULL);

CREATE INDEX auth_otp_challenges_expiry_idx ON public.auth_otp_challenges USING btree (expires_at) WHERE (consumed_at IS NULL);

CREATE INDEX auth_otp_challenges_phone_created_idx ON public.auth_otp_challenges USING btree (phone_e164, created_at DESC);

CREATE INDEX auth_siwe_challenges_binding_created_idx ON public.auth_siwe_challenges USING btree (session_binding_hash, created_at DESC);

CREATE INDEX auth_siwe_challenges_expiry_idx ON public.auth_siwe_challenges USING btree (expires_at) WHERE (consumed_at IS NULL);

CREATE INDEX client_error_reports_fingerprint_idx ON public.client_error_reports USING btree (fingerprint, received_at DESC);

CREATE INDEX client_error_reports_received_idx ON public.client_error_reports USING btree (received_at DESC);

CREATE UNIQUE INDEX comp_invitations_operation_ref_uidx ON public.comp_invitations USING btree (operation_ref) WHERE (operation_ref IS NOT NULL);

CREATE UNIQUE INDEX comp_invitations_pending_email_uidx ON public.comp_invitations USING btree (lower(email)) WHERE ((redeemed_at IS NULL) AND (revoked_at IS NULL));

CREATE INDEX comp_invitations_recent_idx ON public.comp_invitations USING btree (created_at DESC);

CREATE UNIQUE INDEX comp_invitations_referral_claim_uidx ON public.comp_invitations USING btree (redeemed_by_profile_id) WHERE (referral_claim AND (redeemed_by_profile_id IS NOT NULL));

CREATE INDEX comp_invitations_referral_claimed_idx ON public.comp_invitations USING btree (redeemed_at DESC) WHERE ((source = 'referral'::text) AND (referrer_profile_id IS NOT NULL));

CREATE INDEX comp_invitations_referral_pending_idx ON public.comp_invitations USING btree (redeemed_at) WHERE ((source = 'referral'::text) AND (referrer_profile_id IS NOT NULL) AND (referrer_rewarded_at IS NULL) AND (redeemed_at IS NOT NULL) AND (revoked_at IS NULL));

CREATE INDEX comp_invitations_referral_referrer_idx ON public.comp_invitations USING btree (referrer_profile_id, redeemed_at) WHERE ((source = 'referral'::text) AND (referrer_profile_id IS NOT NULL));

CREATE INDEX comp_invitations_referrer_rewarded_idx ON public.comp_invitations USING btree (referrer_profile_id, referrer_rewarded_at DESC) WHERE ((source = 'referral'::text) AND (referrer_rewarded_at IS NOT NULL));

CREATE UNIQUE INDEX comp_invitations_token_uidx ON public.comp_invitations USING btree (token_hash) WHERE (token_hash IS NOT NULL);

CREATE INDEX company_contact_leads_created_at_idx ON public.company_contact_leads USING btree (created_at DESC);

CREATE INDEX company_contact_leads_email_idx ON public.company_contact_leads USING btree (email);

CREATE INDEX email_activation_tokens_created_at_idx ON public.email_activation_tokens USING btree (created_at);

CREATE UNIQUE INDEX email_activation_tokens_hash_uidx ON public.email_activation_tokens USING btree (token_hash);

CREATE INDEX email_activation_tokens_profile_idx ON public.email_activation_tokens USING btree (profile_id, created_at DESC);

CREATE INDEX feature_flag_overrides_updated_idx ON public.feature_flag_overrides USING btree (updated_at DESC);

CREATE INDEX friends_friend_profile_status_idx ON public.friends USING btree (friend_profile_id, status);

CREATE INDEX idx_youtube_script_bookmarks_script_line ON public.youtube_script_bookmarks USING btree (script_id, line_index, created_at DESC);

CREATE INDEX idx_youtube_script_tags_tag ON public.youtube_script_tags USING btree (tag, script_id);

CREATE INDEX idx_youtube_script_versions_script_num ON public.youtube_script_versions USING btree (script_id, version_number DESC);

CREATE INDEX idx_youtube_scripts_bookmarked_pinned ON public.youtube_scripts USING btree (is_bookmarked, is_pinned, updated_at DESC);

CREATE INDEX idx_youtube_scripts_category_status ON public.youtube_scripts USING btree (category_id, production_status, updated_at DESC);

CREATE INDEX idx_youtube_studio_resources_lane ON public.youtube_studio_resources USING btree (lane, sort_order, name);

CREATE INDEX pages_slug_idx ON public.pages USING btree (slug);

CREATE INDEX password_reset_tokens_created_at_idx ON public.password_reset_tokens USING btree (created_at);

CREATE UNIQUE INDEX password_reset_tokens_hash_uidx ON public.password_reset_tokens USING btree (token_hash);

CREATE INDEX password_reset_tokens_profile_idx ON public.password_reset_tokens USING btree (profile_id, created_at DESC);

CREATE INDEX product_engagement_events_name_time_idx ON public.product_engagement_events USING btree (name, created_at DESC);

CREATE INDEX product_engagement_events_pattern_time_idx ON public.product_engagement_events USING btree (pattern, created_at DESC) WHERE (pattern <> ''::text);

CREATE INDEX product_engagement_events_plan_time_idx ON public.product_engagement_events USING btree (plan_id, created_at DESC) WHERE (plan_id <> ''::text);

CREATE INDEX product_engagement_events_problem_time_idx ON public.product_engagement_events USING btree (problem_id, created_at DESC) WHERE (problem_id <> ''::text);

CREATE INDEX product_engagement_events_profile_time_idx ON public.product_engagement_events USING btree (profile_id, created_at DESC);

CREATE INDEX product_engagement_events_room_time_idx ON public.product_engagement_events USING btree (room_id, created_at DESC) WHERE (room_id <> ''::text);

CREATE INDEX product_engagement_events_time_idx ON public.product_engagement_events USING btree (created_at DESC, name);

CREATE INDEX profile_ai_feature_routes_profile_idx ON public.profile_ai_feature_routes USING btree (profile_id);

CREATE UNIQUE INDEX profile_ai_integrations_one_active ON public.profile_ai_integrations USING btree (profile_id) WHERE active;

CREATE INDEX profile_ai_usage_events_created ON public.profile_ai_usage_events USING btree (created_at DESC);

CREATE INDEX profile_ai_usage_events_profile_created ON public.profile_ai_usage_events USING btree (profile_id, created_at DESC);

CREATE INDEX profile_ai_usage_events_provider_created ON public.profile_ai_usage_events USING btree (provider, created_at DESC);

CREATE UNIQUE INDEX profile_storage_integrations_one_active ON public.profile_storage_integrations USING btree (profile_id) WHERE active;

CREATE INDEX profile_storage_oauth_states_expiry_idx ON public.profile_storage_oauth_states USING btree (expires_at);

CREATE INDEX profile_storage_operations_expiry_idx ON public.profile_storage_operations USING btree (expires_at);

CREATE INDEX profiles_abandoned_guest_created_idx ON public.profiles USING btree (created_at) WHERE (is_anonymous AND (account_status = 'active'::text) AND (email IS NULL) AND (password_hash IS NULL) AND (username IS NULL) AND (registered_at IS NULL) AND (stripe_customer_id IS NULL) AND (NOT is_admin) AND (NOT is_test));

CREATE INDEX profiles_account_status_created_idx ON public.profiles USING btree (account_status, created_at DESC) WHERE (is_anonymous = false);

CREATE INDEX profiles_admin_list_idx ON public.profiles USING btree (created_at DESC);

CREATE INDEX profiles_admin_role_idx ON public.profiles USING btree (admin_role) WHERE ((admin_role IS NOT NULL) AND (admin_role <> ''::text));

CREATE INDEX profiles_billing_cycle_idx ON public.profiles USING btree (plan_id, billing_interval, billing_price_book) WHERE (subscription_status = 'active'::text);

CREATE UNIQUE INDEX profiles_email_ci_idx ON public.profiles USING btree (lower(email)) WHERE (email IS NOT NULL);

CREATE INDEX profiles_email_idx ON public.profiles USING btree (email);

CREATE INDEX profiles_is_test_idx ON public.profiles USING btree (id) WHERE is_test;

CREATE INDEX profiles_leaderboard_xp_idx ON public.profiles USING btree (xp DESC) WHERE (NOT is_anonymous);

CREATE UNIQUE INDEX profiles_one_platform_owner_idx ON public.profiles USING btree ((1)) WHERE (admin_role = 'owner'::text);

CREATE INDEX profiles_plan_id_idx ON public.profiles USING btree (plan_id);

CREATE INDEX profiles_registered_at_idx ON public.profiles USING btree (registered_at DESC) WHERE ((NOT is_anonymous) AND (NOT is_test));

CREATE UNIQUE INDEX profiles_stripe_customer_id_uidx ON public.profiles USING btree (stripe_customer_id) WHERE (stripe_customer_id IS NOT NULL);

CREATE UNIQUE INDEX profiles_stripe_subscription_id_uidx ON public.profiles USING btree (stripe_subscription_id) WHERE (stripe_subscription_id IS NOT NULL);

CREATE UNIQUE INDEX profiles_username_ci_idx ON public.profiles USING btree (lower(username)) WHERE (username IS NOT NULL);

CREATE UNIQUE INDEX referral_codes_code_uidx ON public.referral_codes USING btree (code);

CREATE INDEX referral_milestone_awards_awarded_idx ON public.referral_milestone_awards USING btree (awarded_at);

CREATE INDEX referral_visits_code_created_idx ON public.referral_visits USING btree (code, created_at);

CREATE INDEX referral_visits_created_idx ON public.referral_visits USING btree (created_at);

CREATE UNIQUE INDEX referral_visits_daily_uidx ON public.referral_visits USING btree (code, visitor_hash, (((created_at AT TIME ZONE 'UTC'::text))::date));

CREATE INDEX sessions_expiry_idx ON public.sessions USING btree (expiry);

CREATE INDEX terms_acceptances_profile_idx ON public.terms_acceptances USING btree (profile_id, accepted_at DESC);

CREATE INDEX user_files_owner_idx ON public.user_files USING btree (owner_profile_id, created_at DESC);

CREATE INDEX voice_jobs_owner_created_idx ON public.voice_jobs USING btree (owner_key, created_at DESC);

CREATE INDEX voice_jobs_profile_created_idx ON public.voice_jobs USING btree (profile_id, created_at DESC);

CREATE INDEX voice_profiles_owner_created_idx ON public.voice_profiles USING btree (owner_key, created_at DESC);

ALTER TABLE ONLY public.admin_platform_report_deliveries
    ADD CONSTRAINT admin_platform_report_deliveries_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.admin_platform_report_runs(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.admin_platform_report_runs
    ADD CONSTRAINT admin_platform_report_runs_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.admin_platform_report_settings
    ADD CONSTRAINT admin_platform_report_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.admin_product_update_campaigns
    ADD CONSTRAINT admin_product_update_campaigns_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.ai_account_spend_days
    ADD CONSTRAINT ai_account_spend_days_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.analytics_integration_configs
    ADD CONSTRAINT analytics_integration_configs_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.auth_identities
    ADD CONSTRAINT auth_identities_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.auth_native_exchange_codes
    ADD CONSTRAINT auth_native_exchange_codes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.auth_oauth_states
    ADD CONSTRAINT auth_oauth_states_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.auth_otp_challenges
    ADD CONSTRAINT auth_otp_challenges_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.auth_siwe_challenges
    ADD CONSTRAINT auth_siwe_challenges_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_error_reports
    ADD CONSTRAINT client_error_reports_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_error_triage
    ADD CONSTRAINT client_error_triage_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.comp_invitations
    ADD CONSTRAINT comp_invitations_granted_by_profile_id_fkey FOREIGN KEY (granted_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.comp_invitations
    ADD CONSTRAINT comp_invitations_redeemed_by_profile_id_fkey FOREIGN KEY (redeemed_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.comp_invitations
    ADD CONSTRAINT comp_invitations_referrer_profile_id_fkey FOREIGN KEY (referrer_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.comp_invitations
    ADD CONSTRAINT comp_invitations_revoked_by_profile_id_fkey FOREIGN KEY (revoked_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.email_activation_tokens
    ADD CONSTRAINT email_activation_tokens_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.feature_flag_overrides
    ADD CONSTRAINT feature_flag_overrides_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_friend_profile_id_fkey FOREIGN KEY (friend_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_video_creatives_documents
    ADD CONSTRAINT member_video_creatives_documents_owner_profile_id_fkey FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_youtube_scripts
    ADD CONSTRAINT member_youtube_scripts_owner_profile_id_fkey FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.ops_alert_events
    ADD CONSTRAINT ops_alert_events_acknowledged_by_fkey FOREIGN KEY (acknowledged_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.product_engagement_events
    ADD CONSTRAINT product_engagement_events_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_ai_feature_routes
    ADD CONSTRAINT profile_ai_feature_routes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_ai_usage_events
    ADD CONSTRAINT profile_ai_usage_events_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_storage_integrations
    ADD CONSTRAINT profile_storage_integrations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_storage_oauth_states
    ADD CONSTRAINT profile_storage_oauth_states_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profile_storage_operations
    ADD CONSTRAINT profile_storage_operations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_suspended_by_profile_id_fkey FOREIGN KEY (suspended_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.referral_codes
    ADD CONSTRAINT referral_codes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.referral_milestone_awards
    ADD CONSTRAINT referral_milestone_awards_comp_invitation_id_fkey FOREIGN KEY (comp_invitation_id) REFERENCES public.comp_invitations(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.referral_milestone_awards
    ADD CONSTRAINT referral_milestone_awards_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.referral_program
    ADD CONSTRAINT referral_program_updated_by_profile_id_fkey FOREIGN KEY (updated_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.terms_acceptances
    ADD CONSTRAINT terms_acceptances_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_files
    ADD CONSTRAINT user_files_owner_profile_id_fkey FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.voice_jobs
    ADD CONSTRAINT voice_jobs_profile_owner_fkey FOREIGN KEY (profile_id, owner_key) REFERENCES public.voice_profiles(id, owner_key) ON DELETE CASCADE;

ALTER TABLE ONLY public.youtube_script_bookmarks
    ADD CONSTRAINT youtube_script_bookmarks_script_id_fkey FOREIGN KEY (script_id) REFERENCES public.youtube_scripts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.youtube_script_tags
    ADD CONSTRAINT youtube_script_tags_script_id_fkey FOREIGN KEY (script_id) REFERENCES public.youtube_scripts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.youtube_script_versions
    ADD CONSTRAINT youtube_script_versions_script_id_fkey FOREIGN KEY (script_id) REFERENCES public.youtube_scripts(id) ON DELETE CASCADE;

CREATE FUNCTION public.feature_flag_overrides_clear_stale_reset() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if old.reset_to_default and new.reset_to_default and new.version <> old.version then
    new.reset_to_default := false;
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.notify_feature_flag_change() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op = 'DELETE' then
    perform pg_notify('feature_flags_changed', old.key);
    return old;
  end if;
  perform pg_notify('feature_flags_changed', new.key);
  return new;
end;
$$;

CREATE FUNCTION public.profiles_bound_dunning_access() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  in_dunning boolean := lower(btrim(coalesce(new.subscription_status, ''))) in ('past_due', 'unpaid');
  was_dunning boolean := false;
begin
  if tg_op = 'UPDATE' then
    was_dunning := lower(btrim(coalesce(old.subscription_status, ''))) in ('past_due', 'unpaid');
  end if;
  if not in_dunning then
    new.past_due_since := null;
    return new;
  end if;
  -- The clock starts when dunning starts and keeps running across every
  -- webhook of the same subscription; a different subscription starts again.
  if was_dunning
     and old.past_due_since is not null
     and new.stripe_subscription_id is not distinct from old.stripe_subscription_id then
    new.past_due_since := old.past_due_since;
  else
    new.past_due_since := now();
  end if;
  if new.current_period_end is not null then
    new.current_period_end := least(new.current_period_end, new.past_due_since + interval '14 days');
  end if;
  return new;
end;
$$;

CREATE FUNCTION public.reopen_recurring_error() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  update public.client_error_triage
  set status = 'open', updated_at = clock_timestamp(), updated_by = null
  where fingerprint = new.fingerprint and status = 'resolved';
  return new;
end;
$$;

CREATE FUNCTION public.set_profile_registered_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op='INSERT' then
    if not new.is_anonymous then
      new.registered_at=coalesce(new.registered_at, now());
    end if;
  elsif old.is_anonymous and not new.is_anonymous then
    new.registered_at=coalesce(new.registered_at, now());
  end if;
  return new;
end
$$;

CREATE FUNCTION public.sync_legacy_openai_integration() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if current_setting('application_name', true) = 'linear-pad-secret-rekey' then
    return new;
  end if;
  if new.openai_api_key_enc is not distinct from old.openai_api_key_enc then
    return new;
  end if;
  if new.openai_api_key_enc is null or octet_length(new.openai_api_key_enc) = 0 then
    delete from public.profile_ai_integrations
    where profile_id = new.id and provider = 'openai';
  else
    insert into public.profile_ai_integrations (
      profile_id, provider, api_key_enc, model, active
    ) values (
      new.id,
      'openai',
      new.openai_api_key_enc,
      '',
      not exists (
        select 1 from public.profile_ai_integrations
        where profile_id = new.id and active
      )
    )
    on conflict (profile_id, provider) do update set
      api_key_enc = excluded.api_key_enc,
      secret_hint = case
        when profile_ai_integrations.api_key_enc is not distinct from excluded.api_key_enc
          then profile_ai_integrations.secret_hint
        else ''
      end,
      active = profile_ai_integrations.active or excluded.active,
      updated_at = now();
  end if;
  return new;
end;
$$;

CREATE TRIGGER reopen_recurring_error AFTER INSERT ON public.client_error_reports FOR EACH ROW EXECUTE FUNCTION public.reopen_recurring_error();

CREATE TRIGGER feature_flag_overrides_clear_stale_reset BEFORE UPDATE ON public.feature_flag_overrides FOR EACH ROW EXECUTE FUNCTION public.feature_flag_overrides_clear_stale_reset();

CREATE TRIGGER feature_flag_overrides_notify AFTER INSERT OR DELETE OR UPDATE ON public.feature_flag_overrides FOR EACH ROW EXECUTE FUNCTION public.notify_feature_flag_change();

CREATE TRIGGER profiles_bound_dunning_access BEFORE INSERT OR UPDATE OF subscription_status, current_period_end, stripe_subscription_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profiles_bound_dunning_access();

CREATE TRIGGER profiles_registered_at_trigger BEFORE INSERT OR UPDATE OF is_anonymous ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_profile_registered_at();

CREATE TRIGGER profiles_sync_legacy_openai_integration AFTER UPDATE OF openai_api_key_enc ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_openai_integration();

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

COMMENT ON COLUMN public.ai_usage_ledger.usage_status IS 'Reserved rows hold a conservative token budget before dispatch; uncertain rows retain it after an ambiguous provider outcome. Neither expires automatically. Recorded rows contain reconciled usage.';

COMMENT ON COLUMN public.client_error_triage.note IS 'Free-form operator note shown with the crash group; at most 500 characters.';

COMMENT ON COLUMN public.client_error_triage.status IS 'open: in the inbox. resolved: fixed, hidden by default. muted: known noise, hidden by default.';

COMMENT ON COLUMN public.comp_invitations.duration IS 'How long the free access lasts, not how often it bills: week | two_week | month | year.';

COMMENT ON COLUMN public.comp_invitations.granted_from IS 'Start of the access window this gift applied (granted_until is its end). Null on rows from before migration 421.';

COMMENT ON COLUMN public.comp_invitations.operation_ref IS 'Idempotency ref for the admin request that created this gift (admin-comp:<actor>:<key hash>). Null for gifts created without an Idempotency-Key.';

COMMENT ON COLUMN public.comp_invitations.referral_claim IS 'True on a referral claim (the claimant''s own row). Survives erasure of the referrer, so a claimant can claim once, ever.';

COMMENT ON COLUMN public.comp_invitations.referrer_profile_id IS 'For a referral comp, the member whose code was redeemed; rewarded once the claimant is activated.';

COMMENT ON COLUMN public.comp_invitations.referrer_rewarded_at IS 'When the referrer''s own free week was applied. NULL while the claimant has not activated.';

COMMENT ON COLUMN public.comp_invitations.source IS 'admin: granted from the console. referral: redeemed with a member''s share code.';

COMMENT ON COLUMN public.feature_flag_overrides.reset_to_default IS 'Reset tombstone: the flag resolves to its default and the row is kept only so the version keeps counting up.';

COMMENT ON COLUMN public.ops_alert_events.acknowledged_at IS 'When an operator acknowledged this alert key; NULL until someone does.';

COMMENT ON COLUMN public.ops_alert_events.acknowledged_by IS 'The operator who acknowledged it; NULL when nobody has or that account is gone.';

COMMENT ON COLUMN public.product_engagement_events.plan_id_at_event IS 'Server-authenticated account plan when consented event arrived; used for eligible-user adoption denominators.';

COMMENT ON COLUMN public.profiles.access_revoked_through IS 'End of the billing period whose charge was fully refunded. Syncs of the same subscription and plan within that period keep the profile past_due.';

COMMENT ON COLUMN public.profiles.billing_interval IS 'Billing cycle of the purchased Stripe price (week/month/year). Null means the subscription predates this column; revenue reporting counts those separately rather than assuming monthly.';

COMMENT ON COLUMN public.profiles.billing_price_book IS 'Price book persisted from the authoritative Stripe subscription price. Defaults existing subscribers to standard.';

COMMENT ON COLUMN public.profiles.email IS 'Unique login email; null for guest-only profiles.';

COMMENT ON COLUMN public.profiles.is_admin IS 'Platform admin; set via PLATFORM_ADMIN_EMAIL on server start.';

COMMENT ON COLUMN public.profiles.is_test IS 'Seeded QA account (test1@linearbits.com..test20@linearbits.com). Set by pad API bootstrap from SEED_TEST_USER_PASSWORD; not a customer.';

COMMENT ON COLUMN public.profiles.openai_api_key_enc IS 'AES-GCM encrypted OpenAI API key; never exposed in public profile reads.';

COMMENT ON COLUMN public.profiles.password_hash IS 'bcrypt hash; null for guest-only profiles.';

COMMENT ON COLUMN public.profiles.past_due_since IS 'When the plan subscription entered past_due/unpaid; current_period_end is capped at 14 days after it while that lasts. NULL otherwise.';

COMMENT ON COLUMN public.profiles.personal_room_code IS 'Stable room code for this profile; friends can always join via this code.';

COMMENT ON COLUMN public.profiles.registered_at IS 'First transition from guest to registered member; unlike profile creation, this remains accurate for adopted guest accounts.';

COMMENT ON COLUMN public.profiles.stripe_subscription_event_marks IS 'Stripe subscription id -> created time of the newest event applied for it. Per-subscription out-of-order guard.';

COMMENT ON COLUMN public.profiles.subscription_cancel_at IS 'Stripe cancel_at of the recorded plan subscription: when it is scheduled to end, if Stripe gave a date.';

COMMENT ON COLUMN public.profiles.subscription_cancel_at_period_end IS 'Stripe cancel_at_period_end of the recorded plan subscription: it ends when the current period does.';

COMMENT ON COLUMN public.profiles.terms_version IS 'The site_config.legalTerms version the member last accepted; null means never recorded.';

COMMENT ON COLUMN public.profiles.username IS 'Optional case-insensitive login name, normalized to lowercase.';

COMMENT ON COLUMN public.referral_codes.disabled_at IS 'Set by the owner console to stop new claims of this code. NULL while the code is live.';

COMMENT ON COLUMN public.referral_program.milestones IS 'Ordered [{"referrals": N, "reward": duration}] bonuses a member earns once N invitees have activated.';

COMMENT ON TABLE public.ai_usage_ledger IS 'One row per upstream AI call with the usage block the provider returned and the price-table cost at that moment.';

COMMENT ON TABLE public.auth_identities IS 'Persistent Google and verified-phone identities linked to canonical profiles.';

COMMENT ON TABLE public.auth_oauth_states IS 'Single-use hashed OAuth state with nonce hash, PKCE verifier, and safe return path.';

COMMENT ON TABLE public.auth_otp_challenges IS 'Single-use local challenge records backed by Twilio Verify.';

COMMENT ON TABLE public.auth_siwe_challenges IS 'Single-use EIP-4361 nonce challenges; the signer address is recovered from the signature, not stored here.';

COMMENT ON TABLE public.client_error_reports IS 'Browser crash beacons from contained React error boundaries. Unauthenticated-friendly, PII-scrubbed client-side, retention-swept by received_at.';

COMMENT ON TABLE public.client_error_triage IS 'Operator triage state per client_error_reports fingerprint; absent means open.';

COMMENT ON TABLE public.comp_invitations IS 'Owner-granted free subscriptions. Raw redemption token only appears in the invitation email.';

COMMENT ON TABLE public.email_activation_tokens IS 'One-time account activation capabilities; raw token only appears in the activation email.';

COMMENT ON TABLE public.mail_send_days IS 'Outbound mail sends per UTC day, across replicas; backs MAIL_DAILY_SEND_MAX and the monthly Resend cost estimate.';

COMMENT ON TABLE public.ops_alert_events IS 'Per-key debounce record for operator alerts; one row per alert key, overwritten on every firing.';

COMMENT ON TABLE public.password_reset_tokens IS 'One-time password reset capabilities; raw token only appears in the reset email URL.';

COMMENT ON TABLE public.platform_ai_settings IS 'Singleton platform configuration: fallback to platform AI key and disabled AI providers.';

COMMENT ON TABLE public.product_engagement_events IS 'Consent-gated, server-stamped engagement events for internal aggregate reporting; retained 90 days by default and deleted with the profile.';

COMMENT ON TABLE public.profile_ai_feature_routes IS 'Per-feature AI provider and model overrides. Unconfigured features use the active default provider.';

COMMENT ON TABLE public.profile_ai_integrations IS 'AES-GCM encrypted BYOK credentials and model selection; secrets are never returned by APIs.';

COMMENT ON TABLE public.profile_ai_usage_events IS 'Metadata-only telemetry for user-keyed AI executions; never stores prompt or output text.';

COMMENT ON TABLE public.profile_storage_integrations IS 'AES-GCM encrypted OAuth and S3 credentials; APIs return status and masked hints only.';

COMMENT ON TABLE public.profile_storage_oauth_states IS 'Single-use, hashed OAuth state with encrypted PKCE verifier and a short expiry.';

COMMENT ON TABLE public.profile_storage_operations IS 'Short-lived cross-replica leases serializing credential refresh, reconnect, and delete.';

COMMENT ON TABLE public.profiles IS 'Player profile (guest or upgraded).';

COMMENT ON TABLE public.referral_codes IS 'One share code per member for the give-a-week-get-a-week referral loop.';

COMMENT ON TABLE public.referral_milestone_awards IS 'One row per referral milestone bonus paid; comp_invitation_id is the ledger row of the bonus.';

COMMENT ON TABLE public.referral_program IS 'Single-row terms of the referral program: rewards (comp durations), rolling cap, milestones, share copy.';

COMMENT ON TABLE public.referral_visits IS 'Deduplicated share-link visits (one per code, visitor hash and UTC day). Holds no IP or account.';


-- Wire Unified Identity Foreign Keys across Pad and Embedded ERP
ALTER TABLE ONLY public.profiles
  ADD CONSTRAINT profiles_personal_tenant_id_fkey
  FOREIGN KEY (personal_tenant_id) REFERENCES kernel.tenants(id);

CREATE INDEX IF NOT EXISTS idx_profiles_personal_tenant_id
  ON public.profiles (personal_tenant_id);

ALTER TABLE ONLY kernel.tenants
  ADD CONSTRAINT tenants_owner_profile_id_fkey
  FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tenants_owner_profile_id
  ON kernel.tenants (owner_profile_id) WHERE owner_profile_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tenants_type
  ON kernel.tenants (tenant_type) WHERE deleted_at IS NULL;

ALTER TABLE ONLY kernel.users
  ADD CONSTRAINT users_pad_profile_id_fkey
  FOREIGN KEY (pad_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Auto-provision a Personal Tenant + Personal Company for every registered (non-anonymous) profile.
-- Anonymous guest profiles default to kernel.system_tenant_id() until they register.
CREATE OR REPLACE FUNCTION public.provision_personal_tenant_before() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, kernel
AS $$
DECLARE
  new_tid uuid;
  ws_name text;
  ws_code text;
  prev_bypass text;
BEGIN
  IF NEW.is_anonymous THEN
    IF NEW.personal_tenant_id IS NULL THEN
      NEW.personal_tenant_id := kernel.system_tenant_id();
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.personal_tenant_id IS NULL OR NEW.personal_tenant_id = kernel.system_tenant_id() THEN
    new_tid := gen_random_uuid();
    ws_name := COALESCE(NULLIF(btrim(NEW.display_name), ''), 'Personal Workspace');
    ws_code := 'personal-' || substr(replace(new_tid::text, '-', ''), 1, 12);
    prev_bypass := current_setting('app.bypass_rls', true);
    PERFORM set_config('app.bypass_rls', 'true', true);
    INSERT INTO kernel.tenants (id, name, code, tenant_type, is_active)
    VALUES (new_tid, ws_name, ws_code, 'personal', true)
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO kernel.companies (id, tenant_id, name, code, is_active, currency)
    VALUES (new_tid::text, new_tid, ws_name, 'PERSONAL', true, 'USD')
    ON CONFLICT (id) DO NOTHING;
    PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
    NEW.personal_tenant_id := new_tid;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.provision_personal_tenant_after() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, kernel
AS $$
DECLARE
  prev_bypass text;
BEGIN
  IF NOT NEW.is_anonymous AND NEW.personal_tenant_id <> kernel.system_tenant_id() THEN
    prev_bypass := current_setting('app.bypass_rls', true);
    PERFORM set_config('app.bypass_rls', 'true', true);
    UPDATE kernel.tenants
       SET owner_profile_id = NEW.id, updated_at = now()
     WHERE id = NEW.personal_tenant_id
       AND tenant_type = 'personal'
       AND owner_profile_id IS NULL;
    PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_profiles_provision_personal_tenant_before
  BEFORE INSERT OR UPDATE OF is_anonymous, personal_tenant_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.provision_personal_tenant_before();

CREATE TRIGGER trg_profiles_provision_personal_tenant_after
  AFTER INSERT OR UPDATE OF is_anonymous, personal_tenant_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.provision_personal_tenant_after();

-- Sync email / display_name updates from public.profiles into linked kernel.users rows.
CREATE OR REPLACE FUNCTION public.sync_profile_to_erp_users() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, kernel
AS $$
DECLARE
  prev_bypass text;
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email OR NEW.display_name IS DISTINCT FROM OLD.display_name THEN
    prev_bypass := current_setting('app.bypass_rls', true);
    PERFORM set_config('app.bypass_rls', 'true', true);
    UPDATE kernel.users
       SET full_name = COALESCE(NULLIF(btrim(NEW.display_name), ''), full_name),
           updated_at = now()
     WHERE pad_profile_id = NEW.id
       AND deleted_at IS NULL;
    PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_profiles_sync_erp_users
  AFTER UPDATE OF email, display_name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_to_erp_users();

-- Configurable single platform owner invariant (driven by PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_DOMAIN).
CREATE UNIQUE INDEX IF NOT EXISTS profiles_one_platform_owner_idx
  ON public.profiles ((1)) WHERE (admin_role = 'owner'::text);

DO $$
DECLARE
  owner_domain text := nullif(ltrim(lower(btrim(current_setting('linearbits.platform_admin_domain', true))), '@'), '');
  owner_email text := nullif(lower(btrim(current_setting('linearbits.platform_admin_email', true))), '');
BEGIN
  IF owner_email IS NULL THEN
    RAISE EXCEPTION 'PLATFORM_ADMIN_EMAIL is required before initializing platform owner invariant';
  END IF;
  IF owner_domain IS NOT NULL THEN
    IF owner_domain !~ '^[a-z0-9-]+([.][a-z0-9-]+)+$'
       OR owner_email !~ '^[^@[:space:]]+@[^@[:space:]]+$'
       OR split_part(owner_email, '@', 2) <> owner_domain THEN
      RAISE EXCEPTION 'PLATFORM_ADMIN_EMAIL must match a valid PLATFORM_ADMIN_DOMAIN';
    END IF;
  ELSIF owner_email !~ '^[^@[:space:]]+@[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'PLATFORM_ADMIN_EMAIL must be a valid email address';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE admin_role = 'owner' OR is_admin = true
  ) AND (
    SELECT count(*) FROM public.profiles
    WHERE lower(email) = owner_email
      AND account_status = 'active'
      AND is_anonymous = false
      AND email_verified_at IS NOT NULL
      AND (admin_role = 'owner' OR is_admin = true)
  ) <> 1 THEN
    RAISE EXCEPTION 'The configured verified active platform owner must exist before consolidating existing owners';
  END IF;

  UPDATE public.profiles
  SET admin_role = 'owner', is_admin = true, admin_modules = '{}'::jsonb, updated_at = now()
  WHERE lower(email) = owner_email
    AND account_status = 'active'
    AND is_anonymous = false
    AND email_verified_at IS NOT NULL
    AND (admin_role = 'owner' OR is_admin = true);

  UPDATE public.profiles
  SET admin_role = CASE
        WHEN admin_role = 'owner' OR coalesce(admin_role, '') NOT IN ('admin', 'support', 'editor')
          THEN 'admin'
        ELSE admin_role
      END,
      is_admin = false,
      admin_modules = CASE WHEN admin_role = 'admin' THEN admin_modules ELSE '{}'::jsonb END,
      updated_at = now()
  WHERE coalesce(lower(email), '') <> owner_email
    AND (admin_role = 'owner' OR is_admin = true);

  UPDATE public.profiles
  SET admin_modules = admin_modules - 'billing' - 'billing-catalog' - 'database',
      updated_at = now()
  WHERE admin_role = 'admin'
    AND admin_modules ?| ARRAY['billing', 'billing-catalog', 'database'];

  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_owner_email_check;
  EXECUTE format(
    'ALTER TABLE public.profiles ADD CONSTRAINT profiles_owner_email_check CHECK (admin_role IS DISTINCT FROM ''owner'' OR coalesce(lower(email), '''') = %L)',
    owner_email
  );
END $$;
