-- Modular Migration (identity): Schema, Tables, Constraints, Indexes, Functions, Triggers, RLS.

CREATE SCHEMA IF NOT EXISTS identity;

SET LOCAL search_path TO identity, public;


-- === SEQS ===

CREATE SEQUENCE identity.terms_acceptances_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;



-- === TABLES ===

CREATE TABLE identity.auth_identities (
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

CREATE TABLE identity.auth_native_exchange_codes (
    code_hash bytea NOT NULL,
    profile_id uuid NOT NULL,
    client_id text NOT NULL,
    code_challenge bytea NOT NULL,
    session_epoch integer NOT NULL,
    account_created boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sign_in_method text,
    CONSTRAINT auth_native_exchange_codes_client_id_check CHECK ((client_id = 'linearbits-mobile'::text)),
    CONSTRAINT auth_native_exchange_codes_code_challenge_check CHECK ((octet_length(code_challenge) = 32)),
    CONSTRAINT auth_native_exchange_codes_code_hash_check CHECK ((octet_length(code_hash) = 32)),
    CONSTRAINT auth_native_exchange_codes_session_epoch_check CHECK ((session_epoch >= 0))
);

CREATE TABLE identity.auth_oauth_states (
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

CREATE TABLE identity.auth_otp_challenges (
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

CREATE TABLE identity.auth_siwe_challenges (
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

CREATE TABLE identity.email_activation_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    email text NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE identity.password_reset_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_agent text DEFAULT ''::text NOT NULL
);

CREATE TABLE identity.profile_ai_feature_routes (
    profile_id uuid NOT NULL,
    feature text NOT NULL,
    provider text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_ai_feature_routes_feature_check CHECK ((feature = ANY (ARRAY['resume'::text, 'writing'::text, 'apply'::text]))),
    CONSTRAINT profile_ai_feature_routes_provider_check CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text, 'gemini'::text, 'deepseek'::text, 'xai'::text, 'mistral'::text, 'groq'::text, 'openrouter'::text, 'ollama'::text, 'lmstudio'::text, 'custom'::text])))
);

CREATE TABLE identity.profile_ai_integrations (
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    api_key_enc bytea NOT NULL,
    secret_hint text DEFAULT ''::text NOT NULL,
    model text NOT NULL,
    active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    base_url text DEFAULT ''::text NOT NULL,
    label text DEFAULT ''::text NOT NULL,
    has_api_key boolean DEFAULT true NOT NULL,
    CONSTRAINT profile_ai_integrations_base_url_len_check CHECK ((length(base_url) <= 500)),
    CONSTRAINT profile_ai_integrations_label_len_check CHECK ((length(label) <= 80)),
    CONSTRAINT profile_ai_integrations_provider_check CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text, 'gemini'::text, 'deepseek'::text, 'xai'::text, 'mistral'::text, 'groq'::text, 'openrouter'::text, 'ollama'::text, 'lmstudio'::text, 'custom'::text])))
);

CREATE TABLE identity.profile_ai_usage_events (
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

CREATE TABLE identity.profile_storage_integrations (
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

CREATE TABLE identity.profile_storage_oauth_states (
    state_hash bytea NOT NULL,
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    verifier_enc bytea NOT NULL,
    activate boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_storage_oauth_states_provider_check CHECK ((provider = ANY (ARRAY['google_drive'::text, 'onedrive'::text, 'dropbox'::text])))
);

CREATE TABLE identity.profile_storage_operations (
    profile_id uuid NOT NULL,
    provider text NOT NULL,
    lease_token text NOT NULL,
    operation_kind text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_storage_operations_operation_kind_check CHECK ((operation_kind = ANY (ARRAY['refresh'::text, 'replace'::text, 'delete'::text]))),
    CONSTRAINT profile_storage_operations_provider_check CHECK ((provider = ANY (ARRAY['google_drive'::text, 'onedrive'::text, 'dropbox'::text, 's3'::text])))
);

CREATE TABLE identity.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_token text,
    display_name text DEFAULT ('Guest-'::text || upper(substr(md5((random())::text), 1, 4))) NOT NULL,
    avatar_seed text DEFAULT md5((random())::text) NOT NULL,
    avatar_url text,
    is_anonymous boolean DEFAULT true NOT NULL,
    is_test boolean DEFAULT false NOT NULL,
    email text,
    email_verified_at timestamp with time zone,
    username text,
    password_hash text,
    openai_api_key_enc bytea,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    session_epoch integer DEFAULT 0 NOT NULL,
    account_status text DEFAULT 'active'::text NOT NULL,
    suspended_at timestamp with time zone,
    suspension_reason text,
    suspended_by_user_id uuid,
    registered_at timestamp with time zone,
    terms_accepted_at timestamp with time zone,
    terms_version text,
    developer_mode boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_account_status_check CHECK ((account_status = ANY (ARRAY['active'::text, 'suspended'::text]))),
    CONSTRAINT users_username_format_check CHECK (((username IS NULL) OR (username ~ '^[a-z0-9][a-z0-9_.-]{2,29}$'::text)))
);

CREATE TABLE identity.sessions (
    token text NOT NULL,
    data bytea NOT NULL,
    expiry timestamp with time zone NOT NULL
);

CREATE TABLE identity.terms_acceptances (
    id bigint NOT NULL,
    profile_id uuid NOT NULL,
    version text NOT NULL,
    accepted_at timestamp with time zone DEFAULT now() NOT NULL,
    surface text DEFAULT ''::text NOT NULL,
    CONSTRAINT terms_acceptances_surface_check CHECK ((surface = ANY (ARRAY[''::text, 'signup'::text, 'profile'::text, 'onboarding'::text, 'checkout'::text])))
);

CREATE TABLE identity.user_files (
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



-- === SEQ_OWN ===

ALTER SEQUENCE identity.terms_acceptances_id_seq OWNED BY identity.terms_acceptances.id;



-- === DEFAULTS ===

ALTER TABLE ONLY identity.terms_acceptances ALTER COLUMN id SET DEFAULT nextval('identity.terms_acceptances_id_seq'::regclass);



-- === PKS ===

ALTER TABLE ONLY identity.auth_identities
    ADD CONSTRAINT auth_identities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.auth_identities
    ADD CONSTRAINT auth_identities_provider_provider_subject_key UNIQUE (provider, provider_subject);

ALTER TABLE ONLY identity.auth_native_exchange_codes
    ADD CONSTRAINT auth_native_exchange_codes_pkey PRIMARY KEY (code_hash);

ALTER TABLE ONLY identity.auth_oauth_states
    ADD CONSTRAINT auth_oauth_states_pkey PRIMARY KEY (state_hash);

ALTER TABLE ONLY identity.auth_otp_challenges
    ADD CONSTRAINT auth_otp_challenges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.auth_otp_challenges
    ADD CONSTRAINT auth_otp_challenges_provider_challenge_id_key UNIQUE (provider_challenge_id);

ALTER TABLE ONLY identity.auth_siwe_challenges
    ADD CONSTRAINT auth_siwe_challenges_nonce_hash_key UNIQUE (nonce_hash);

ALTER TABLE ONLY identity.auth_siwe_challenges
    ADD CONSTRAINT auth_siwe_challenges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.email_activation_tokens
    ADD CONSTRAINT email_activation_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.profile_ai_feature_routes
    ADD CONSTRAINT profile_ai_feature_routes_pkey PRIMARY KEY (profile_id, feature);

ALTER TABLE ONLY identity.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_pkey PRIMARY KEY (profile_id, provider);

ALTER TABLE ONLY identity.profile_ai_usage_events
    ADD CONSTRAINT profile_ai_usage_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.profile_storage_integrations
    ADD CONSTRAINT profile_storage_integrations_pkey PRIMARY KEY (profile_id, provider);

ALTER TABLE ONLY identity.profile_storage_oauth_states
    ADD CONSTRAINT profile_storage_oauth_states_pkey PRIMARY KEY (state_hash);

ALTER TABLE ONLY identity.profile_storage_operations
    ADD CONSTRAINT profile_storage_operations_pkey PRIMARY KEY (profile_id, provider);

ALTER TABLE ONLY identity.users
    ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE ONLY identity.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.users
    ADD CONSTRAINT users_session_token_key UNIQUE (session_token);

ALTER TABLE ONLY identity.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token);

ALTER TABLE ONLY identity.terms_acceptances
    ADD CONSTRAINT terms_acceptances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.user_files
    ADD CONSTRAINT user_files_pkey PRIMARY KEY (id);

ALTER TABLE ONLY identity.user_files
    ADD CONSTRAINT user_files_storage_key_key UNIQUE (storage_key);



-- === INDEXES ===

CREATE INDEX auth_identities_profile_idx ON identity.auth_identities USING btree (profile_id);

CREATE INDEX auth_native_exchange_codes_profile_id_idx ON identity.auth_native_exchange_codes USING btree (profile_id);

CREATE INDEX auth_native_exchange_expiry_idx ON identity.auth_native_exchange_codes USING btree (expires_at);

CREATE INDEX auth_oauth_states_expiry_idx ON identity.auth_oauth_states USING btree (expires_at);

CREATE INDEX auth_oauth_states_profile_id_idx ON identity.auth_oauth_states USING btree (profile_id) WHERE (profile_id IS NOT NULL);

CREATE INDEX auth_otp_challenges_binding_created_idx ON identity.auth_otp_challenges USING btree (session_binding_hash, created_at DESC);

CREATE INDEX auth_otp_challenges_consumed_idx ON identity.auth_otp_challenges USING btree (consumed_at) WHERE (consumed_at IS NOT NULL);

CREATE INDEX auth_otp_challenges_expiry_idx ON identity.auth_otp_challenges USING btree (expires_at) WHERE (consumed_at IS NULL);

CREATE INDEX auth_otp_challenges_phone_created_idx ON identity.auth_otp_challenges USING btree (phone_e164, created_at DESC);

CREATE INDEX auth_otp_challenges_profile_id_idx ON identity.auth_otp_challenges USING btree (profile_id) WHERE (profile_id IS NOT NULL);

CREATE INDEX auth_siwe_challenges_binding_created_idx ON identity.auth_siwe_challenges USING btree (session_binding_hash, created_at DESC);

CREATE INDEX auth_siwe_challenges_expiry_idx ON identity.auth_siwe_challenges USING btree (expires_at) WHERE (consumed_at IS NULL);

CREATE INDEX auth_siwe_challenges_profile_id_idx ON identity.auth_siwe_challenges USING btree (profile_id) WHERE (profile_id IS NOT NULL);

CREATE INDEX email_activation_tokens_created_at_idx ON identity.email_activation_tokens USING btree (created_at);

CREATE UNIQUE INDEX email_activation_tokens_hash_uidx ON identity.email_activation_tokens USING btree (token_hash);

CREATE INDEX email_activation_tokens_profile_idx ON identity.email_activation_tokens USING btree (profile_id, created_at DESC);

CREATE INDEX password_reset_tokens_created_at_idx ON identity.password_reset_tokens USING btree (created_at);

CREATE UNIQUE INDEX password_reset_tokens_hash_uidx ON identity.password_reset_tokens USING btree (token_hash);

CREATE INDEX password_reset_tokens_profile_idx ON identity.password_reset_tokens USING btree (profile_id, created_at DESC);

CREATE UNIQUE INDEX profile_ai_integrations_one_active ON identity.profile_ai_integrations USING btree (profile_id) WHERE active;

CREATE INDEX profile_ai_usage_events_created ON identity.profile_ai_usage_events USING btree (created_at DESC);

CREATE INDEX profile_ai_usage_events_profile_created ON identity.profile_ai_usage_events USING btree (profile_id, created_at DESC);

CREATE INDEX profile_ai_usage_events_provider_created ON identity.profile_ai_usage_events USING btree (provider, created_at DESC);

CREATE UNIQUE INDEX profile_storage_integrations_one_active ON identity.profile_storage_integrations USING btree (profile_id) WHERE active;

CREATE INDEX profile_storage_oauth_states_expiry_idx ON identity.profile_storage_oauth_states USING btree (expires_at);

CREATE INDEX profile_storage_oauth_states_profile_id_idx ON identity.profile_storage_oauth_states USING btree (profile_id);

CREATE INDEX profile_storage_operations_expiry_idx ON identity.profile_storage_operations USING btree (expires_at);

CREATE INDEX users_abandoned_guest_created_idx ON identity.users USING btree (created_at) WHERE (is_anonymous AND (account_status = 'active'::text) AND (email IS NULL) AND (password_hash IS NULL) AND (username IS NULL) AND (registered_at IS NULL) AND (NOT is_test));

CREATE INDEX users_account_status_created_idx ON identity.users USING btree (account_status, created_at DESC) WHERE (is_anonymous = false);

CREATE INDEX users_admin_list_idx ON identity.users USING btree (created_at DESC);

CREATE UNIQUE INDEX users_email_ci_idx ON identity.users USING btree (lower(email)) WHERE (email IS NOT NULL);

CREATE INDEX users_is_test_idx ON identity.users USING btree (id) WHERE is_test;

CREATE INDEX users_registered_at_idx ON identity.users USING btree (registered_at DESC) WHERE ((NOT is_anonymous) AND (NOT is_test));

CREATE INDEX users_suspended_by_user_id_idx ON identity.users USING btree (suspended_by_user_id) WHERE (suspended_by_user_id IS NOT NULL);

CREATE UNIQUE INDEX users_username_ci_idx ON identity.users USING btree (lower(username)) WHERE (username IS NOT NULL);

CREATE INDEX sessions_expiry_idx ON identity.sessions USING btree (expiry);

CREATE INDEX terms_acceptances_profile_idx ON identity.terms_acceptances USING btree (profile_id, accepted_at DESC);

CREATE INDEX user_files_owner_idx ON identity.user_files USING btree (owner_profile_id, created_at DESC);



-- === FKS ===

ALTER TABLE ONLY identity.auth_identities
    ADD CONSTRAINT auth_identities_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.auth_native_exchange_codes
    ADD CONSTRAINT auth_native_exchange_codes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.auth_oauth_states
    ADD CONSTRAINT auth_oauth_states_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.auth_otp_challenges
    ADD CONSTRAINT auth_otp_challenges_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.auth_siwe_challenges
    ADD CONSTRAINT auth_siwe_challenges_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.email_activation_tokens
    ADD CONSTRAINT email_activation_tokens_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.profile_ai_feature_routes
    ADD CONSTRAINT profile_ai_feature_routes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.profile_ai_usage_events
    ADD CONSTRAINT profile_ai_usage_events_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.profile_storage_integrations
    ADD CONSTRAINT profile_storage_integrations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.profile_storage_oauth_states
    ADD CONSTRAINT profile_storage_oauth_states_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.profile_storage_operations
    ADD CONSTRAINT profile_storage_operations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.users
    ADD CONSTRAINT profiles_suspended_by_user_id_fkey FOREIGN KEY (suspended_by_user_id) REFERENCES identity.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY identity.terms_acceptances
    ADD CONSTRAINT terms_acceptances_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY identity.user_files
    ADD CONSTRAINT user_files_owner_profile_id_fkey FOREIGN KEY (owner_profile_id) REFERENCES identity.users(id) ON DELETE CASCADE;



-- === FUNCS ===

SET LOCAL check_function_bodies = false;

CREATE FUNCTION identity.set_user_registered_at() RETURNS trigger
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

CREATE FUNCTION identity.sync_legacy_openai_integration() RETURNS trigger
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
    delete from identity.profile_ai_integrations
    where profile_id = new.id and provider = 'openai';
  else
    insert into identity.profile_ai_integrations (
      profile_id, provider, api_key_enc, model, active
    ) values (
      new.id,
      'openai',
      new.openai_api_key_enc,
      '',
      not exists (
        select 1 from identity.profile_ai_integrations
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

SET LOCAL check_function_bodies = true;



-- === TRIGGERS ===

CREATE TRIGGER profiles_registered_at_trigger BEFORE INSERT OR UPDATE OF is_anonymous ON identity.users FOR EACH ROW EXECUTE FUNCTION identity.set_user_registered_at();

CREATE TRIGGER profiles_sync_legacy_openai_integration AFTER UPDATE OF openai_api_key_enc ON identity.users FOR EACH ROW EXECUTE FUNCTION identity.sync_legacy_openai_integration();

CREATE TRIGGER profiles_touch BEFORE UPDATE ON identity.users FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();



-- === EXTRA V2 OBJECTS ===


CREATE TABLE identity.platform_owner_policy (
    singleton boolean DEFAULT true NOT NULL,
    owner_email text NOT NULL,
    owner_domain text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT platform_owner_policy_pkey PRIMARY KEY (singleton),
    CONSTRAINT platform_owner_policy_singleton CHECK (singleton)
);

CREATE TABLE identity.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL,
    granted_modules jsonb DEFAULT '{}'::jsonb NOT NULL,
    granted_at timestamp with time zone DEFAULT now() NOT NULL,
    granted_by_user_id uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_roles_pkey PRIMARY KEY (id),
    CONSTRAINT user_roles_user_id_key UNIQUE (user_id),
    CONSTRAINT user_roles_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'support'::text, 'editor'::text, 'video'::text]))),
    CONSTRAINT user_roles_granted_modules_object CHECK ((jsonb_typeof(granted_modules) = 'object'::text)),
    CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES identity.users(id) ON DELETE CASCADE,
    CONSTRAINT user_roles_granted_by_user_id_fkey FOREIGN KEY (granted_by_user_id) REFERENCES identity.users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX user_roles_one_platform_owner_idx
    ON identity.user_roles USING btree ((1)) WHERE (role = 'owner'::text);

CREATE INDEX user_roles_granted_by_user_id_idx
    ON identity.user_roles USING btree (granted_by_user_id) WHERE (granted_by_user_id IS NOT NULL);

CREATE INDEX users_email_verified_at_idx
    ON identity.users USING btree (email_verified_at) WHERE (email_verified_at IS NOT NULL);

CREATE FUNCTION identity.enforce_platform_owner_role() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'identity', 'pg_temp'
    AS $$
DECLARE
    expected_email text;
    actual_email text;
    is_anon boolean;
    acct_status text;
    verified_at timestamptz;
BEGIN
    IF NEW.role = 'owner' THEN
        SELECT owner_email INTO expected_email FROM identity.platform_owner_policy WHERE singleton = true;
        IF expected_email IS NULL THEN
            RAISE EXCEPTION 'platform owner policy is not configured';
        END IF;
        SELECT lower(email), is_anonymous, account_status, email_verified_at
          INTO actual_email, is_anon, acct_status, verified_at
          FROM identity.users WHERE id = NEW.user_id;
        IF actual_email IS DISTINCT FROM expected_email OR is_anon OR acct_status <> 'active' OR verified_at IS NULL THEN
            RAISE EXCEPTION 'platform owner role requires active verified non-anonymous account matching PLATFORM_ADMIN_EMAIL';
        END IF;
        NEW.granted_modules := '{}'::jsonb;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION identity.enforce_platform_owner_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'identity', 'pg_temp'
    AS $$
DECLARE
    expected_email text;
BEGIN
    IF EXISTS (SELECT 1 FROM identity.user_roles WHERE user_id = NEW.id AND role = 'owner') THEN
        SELECT owner_email INTO expected_email FROM identity.platform_owner_policy WHERE singleton = true;
        IF lower(COALESCE(NEW.email, '')) IS DISTINCT FROM expected_email OR NEW.is_anonymous OR NEW.account_status <> 'active' OR NEW.email_verified_at IS NULL THEN
            RAISE EXCEPTION 'cannot alter email, anonymity, activation, or suspension of platform owner directly';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_identity_user_roles_owner
    BEFORE INSERT OR UPDATE ON identity.user_roles
    FOR EACH ROW EXECUTE FUNCTION identity.enforce_platform_owner_role();

CREATE TRIGGER trg_identity_users_owner
    BEFORE UPDATE OF email, is_anonymous, account_status, email_verified_at ON identity.users
    FOR EACH ROW EXECUTE FUNCTION identity.enforce_platform_owner_user();

CREATE TRIGGER trg_identity_user_roles_touch
    BEFORE UPDATE ON identity.user_roles
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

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

  INSERT INTO identity.platform_owner_policy (singleton, owner_email, owner_domain, updated_at)
  VALUES (true, owner_email, owner_domain, now())
  ON CONFLICT (singleton) DO UPDATE
    SET owner_email = EXCLUDED.owner_email,
        owner_domain = EXCLUDED.owner_domain,
        updated_at = now();
END $$;
