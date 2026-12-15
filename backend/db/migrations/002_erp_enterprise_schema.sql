-- Migration 002: Embedded Linear ERP Enterprise Schema (8 canonical suite schemas).
-- All ERP suite tables live directly in kernel, commerce, supply, finance, people, crm_ops, analytics, automation.
-- Includes System + Personal + Organization multi-tenancy on kernel.tenants and deterministic SYSTEM tenant/company seed.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

-- ERP Suite Tables, Constraints, Indexes, Foreign Keys, Functions, Triggers, and RLS Policies
CREATE TABLE kernel.approval_chains (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    record_type text NOT NULL,
    min_amount numeric(18,4),
    max_amount numeric(18,4),
    is_active boolean DEFAULT true NOT NULL,
    stages jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_by_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    CONSTRAINT approval_chains_amount_range_chk CHECK (((min_amount IS NULL) OR (max_amount IS NULL) OR (min_amount <= max_amount))),
    CONSTRAINT approval_chains_max_amount_check CHECK ((max_amount >= (0)::numeric)),
    CONSTRAINT approval_chains_min_amount_check CHECK ((min_amount >= (0)::numeric)),
    CONSTRAINT approval_chains_name_check CHECK ((btrim(name) <> ''::text)),
    CONSTRAINT approval_chains_record_type_check CHECK ((btrim(record_type) <> ''::text)),
    CONSTRAINT approval_chains_stages_check CHECK ((jsonb_typeof(stages) = 'array'::text))
);

ALTER TABLE ONLY kernel.approval_chains FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.approval_token_nonces (
    nonce text NOT NULL,
    tenant_id uuid,
    company_id text,
    action text DEFAULT ''::text NOT NULL,
    resource_id text DEFAULT ''::text NOT NULL,
    approver_user_id text NOT NULL,
    consumed_by text,
    consumed_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT approval_token_nonces_company_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.approval_token_nonces FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.approval_workflows (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    current_level integer DEFAULT 1 NOT NULL,
    required_approvers jsonb DEFAULT '[]'::jsonb NOT NULL,
    approvals jsonb DEFAULT '[]'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    chain jsonb,
    CONSTRAINT approval_workflows_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.approval_workflows FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.audit_logs (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    actor_id text,
    action text,
    entity_name text,
    entity_id text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    severity text,
    error_message text,
    user_email text,
    role_type text,
    resource text,
    user_name text,
    changes jsonb DEFAULT '{}'::jsonb NOT NULL,
    session_id text,
    ip_address text,
    entity_type text,
    user_id text,
    role_id text,
    resource_action text,
    request_id text,
    user_agent text,
    status text,
    permission_changes jsonb DEFAULT '{}'::jsonb NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    impersonator_id text,
    impersonator_role text,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    plugin_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.audit_logs FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.auth_tokens (
    tenant_id uuid,
    user_id text NOT NULL,
    token_type text NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_tokens_token_type_check CHECK ((token_type = ANY (ARRAY['password_reset'::text, 'email_verify'::text])))
);

ALTER TABLE ONLY kernel.auth_tokens FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.auth_totp_used_steps (
    user_id text NOT NULL,
    step bigint NOT NULL,
    tenant_id uuid,
    used_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY kernel.auth_totp_used_steps FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.code_revisions (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    resource_type text NOT NULL,
    resource_id text NOT NULL,
    revision_number integer NOT NULL,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    content_hash text DEFAULT ''::text NOT NULL,
    change_summary text,
    created_by_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    scope_level text DEFAULT 'company'::text NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    submitted_by_id text,
    submitted_at timestamp with time zone,
    approved_by_id text,
    approved_at timestamp with time zone,
    rejection_reason text,
    parent_revision_id text,
    CONSTRAINT code_revisions_scope_level_chk CHECK ((((scope_level = 'platform'::text) AND (tenant_id IS NULL) AND (company_id IS NULL)) OR ((scope_level = 'tenant'::text) AND (tenant_id IS NOT NULL) AND (company_id IS NULL)) OR ((scope_level = 'company'::text) AND (tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY kernel.code_revisions FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.companies (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    country text,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    website text,
    fiscal_year_start integer,
    code text,
    address text,
    is_active boolean DEFAULT true NOT NULL,
    logo_url text,
    city text,
    registration_number text,
    timezone text,
    tax_id text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    phone text,
    currency text NOT NULL,
    legal_name text,
    state text,
    postal_code text,
    email text,
    version bigint DEFAULT 1 NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    fx_rate_max_age_days integer DEFAULT 31 NOT NULL,
    prices_include_tax boolean DEFAULT false NOT NULL,
    CONSTRAINT companies_currency_iso4217_check CHECK ((currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT companies_fx_rate_max_age_days_check CHECK (((fx_rate_max_age_days >= 1) AND (fx_rate_max_age_days <= 366)))
);

ALTER TABLE ONLY kernel.companies FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.company_api_keys (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    key_hash text NOT NULL,
    key_prefix text NOT NULL,
    last_used_at timestamp with time zone,
    created_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    scopes text[] DEFAULT '{}'::text[] NOT NULL,
    expires_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.company_api_keys FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.company_invitations (
    id text NOT NULL,
    email text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid NOT NULL,
    role text DEFAULT 'member'::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    invited_by text NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    accepted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.company_invitations FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.company_settings (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    key text NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_settings_company_id_not_blank CHECK (((company_id IS NULL) OR (btrim(company_id) <> ''::text))),
    CONSTRAINT company_settings_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.company_settings FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.document_locks (
    tenant_id uuid NOT NULL,
    document_type text NOT NULL,
    document_id text NOT NULL,
    locked_by text NOT NULL,
    locked_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT document_locks_expiry_check CHECK ((expires_at > locked_at))
);

ALTER TABLE ONLY kernel.document_locks FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.document_sequences (
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    series text NOT NULL,
    next_value bigint DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT document_sequences_next_value_check CHECK ((next_value >= 1)),
    CONSTRAINT document_sequences_series_check CHECK ((btrim(series) <> ''::text))
);

ALTER TABLE ONLY kernel.document_sequences FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.entity_revisions (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    entity_name text NOT NULL,
    entity_id text NOT NULL,
    previous_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    new_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    changed_fields jsonb DEFAULT '[]'::jsonb NOT NULL,
    edit_reason text,
    edited_by text,
    is_rollback boolean DEFAULT false,
    rollback_from_id text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.entity_revisions FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.event_outbox (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    event_type text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    entity_id text DEFAULT ''::text NOT NULL,
    payload_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    delivered_at timestamp with time zone,
    schema_version integer DEFAULT 1 NOT NULL,
    dedup_key text,
    attempts integer DEFAULT 0 NOT NULL,
    claimed_until timestamp with time zone,
    CONSTRAINT event_outbox_company_id_not_blank CHECK ((btrim(company_id) <> ''::text))
);

ALTER TABLE ONLY kernel.event_outbox FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.event_outbox_dead (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    event_type text NOT NULL,
    tenant_id uuid NOT NULL,
    payload_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    failed_at timestamp with time zone DEFAULT now() NOT NULL,
    failure_reason text,
    acknowledged_at timestamp with time zone,
    company_id text,
    entity_id text,
    schema_version integer DEFAULT 1 NOT NULL,
    delivered_subscribers text[] DEFAULT '{}'::text[] NOT NULL,
    dedup_key text
);

ALTER TABLE ONLY kernel.event_outbox_dead FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.event_outbox_deliveries (
    outbox_id uuid NOT NULL,
    subscriber text NOT NULL,
    tenant_id uuid NOT NULL,
    delivered_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT event_outbox_deliveries_subscriber_check CHECK ((btrim(subscriber) <> ''::text))
);

ALTER TABLE ONLY kernel.event_outbox_deliveries FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.idempotency_records (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    request_key text,
    response_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    expires_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    sale_id text,
    key text,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.idempotency_records FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.modules (
    id text NOT NULL,
    code text,
    name text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    description text,
    icon text,
    category text,
    version text,
    pages jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    is_core boolean DEFAULT false NOT NULL,
    display_order integer,
    is_system boolean DEFAULT false
);

CREATE TABLE kernel.notifications (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    title text,
    message text,
    status text,
    read_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    type text,
    is_read boolean DEFAULT false NOT NULL,
    priority text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    actor_id text,
    actor_name text,
    actor_picture text,
    entity_type text,
    entity_id text,
    entity_name text,
    action_url text,
    version bigint DEFAULT 1 NOT NULL,
    auth_user_id text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT notifications_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.notifications FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.permissions (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT permissions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.permissions FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.platform_announcements (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    title text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    severity text DEFAULT 'info'::text NOT NULL,
    action_url text,
    tenant_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT platform_announcements_action_url_check CHECK (((action_url IS NULL) OR (length(action_url) <= 500))),
    CONSTRAINT platform_announcements_check CHECK (((ends_at IS NULL) OR (ends_at > starts_at))),
    CONSTRAINT platform_announcements_message_check CHECK ((length(message) <= 2000)),
    CONSTRAINT platform_announcements_severity_check CHECK ((severity = ANY (ARRAY['info'::text, 'warning'::text, 'critical'::text]))),
    CONSTRAINT platform_announcements_title_check CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 200)))
);

CREATE TABLE kernel.platform_demo_requests (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    company text DEFAULT ''::text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    source text DEFAULT 'public_site'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    handled_at timestamp with time zone,
    handled_by text,
    CONSTRAINT platform_demo_requests_company_check CHECK ((length(company) <= 200)),
    CONSTRAINT platform_demo_requests_email_check CHECK (((length(btrim(email)) >= 3) AND (length(btrim(email)) <= 254))),
    CONSTRAINT platform_demo_requests_message_check CHECK ((length(message) <= 4000)),
    CONSTRAINT platform_demo_requests_name_check CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 120)))
);

CREATE TABLE kernel.platform_feature_flag_bundles (
    id text DEFAULT 'platform'::text NOT NULL,
    published_revision_id text,
    draft_status text DEFAULT 'published'::text NOT NULL,
    draft_content jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE kernel.platform_plans (
    code text NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    currency text DEFAULT 'usd'::text NOT NULL,
    price_monthly_cents bigint DEFAULT 0 NOT NULL,
    price_yearly_cents bigint DEFAULT 0 NOT NULL,
    stripe_price_monthly text,
    stripe_price_yearly text,
    included_modules jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT platform_plans_code_check CHECK ((code ~ '^[a-z][a-z0-9_-]{1,39}$'::text)),
    CONSTRAINT platform_plans_currency_check CHECK ((currency ~ '^[a-z]{3}$'::text)),
    CONSTRAINT platform_plans_included_modules_check CHECK ((jsonb_typeof(included_modules) = 'array'::text)),
    CONSTRAINT platform_plans_name_check CHECK ((btrim(name) <> ''::text)),
    CONSTRAINT platform_plans_price_monthly_cents_check CHECK ((price_monthly_cents >= 0)),
    CONSTRAINT platform_plans_price_yearly_cents_check CHECK ((price_yearly_cents >= 0))
);

CREATE TABLE kernel.role_permissions (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    role_id text NOT NULL,
    resource text NOT NULL,
    action text NOT NULL,
    granted boolean DEFAULT true NOT NULL,
    tenant_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY kernel.role_permissions FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.role_templates (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    permissions jsonb DEFAULT '[]'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    template_code text,
    description text,
    category text,
    base_role_type text,
    is_system_template boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    usage_count integer DEFAULT 0 NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.role_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.roles (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    permissions jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    color text,
    base_role_type text,
    role_code text,
    description text,
    restrictions jsonb DEFAULT '{}'::jsonb NOT NULL,
    priority integer,
    field_permissions jsonb DEFAULT '{}'::jsonb NOT NULL,
    page_access jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_system_role boolean DEFAULT false NOT NULL,
    role_name text,
    module_access jsonb DEFAULT '{}'::jsonb NOT NULL,
    incompatible_roles text[] DEFAULT '{}'::text[] NOT NULL,
    parent_role_id text,
    template_id text,
    data_scope text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.roles FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.stripe_customers (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    stripe_customer_id text NOT NULL,
    stripe_email text,
    name text,
    currency text DEFAULT 'usd'::text NOT NULL,
    balance bigint DEFAULT 0 NOT NULL,
    delinquent boolean DEFAULT false NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    stripe_event_created_at timestamp with time zone,
    default_payment_method_id text
);

ALTER TABLE ONLY kernel.stripe_customers FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.stripe_invoices (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    stripe_customer_id text NOT NULL,
    stripe_invoice_id text NOT NULL,
    stripe_subscription_id text,
    status text DEFAULT 'draft'::text NOT NULL,
    currency text DEFAULT 'usd'::text NOT NULL,
    amount_due bigint DEFAULT 0 NOT NULL,
    amount_paid bigint DEFAULT 0 NOT NULL,
    amount_remaining bigint DEFAULT 0 NOT NULL,
    subtotal bigint DEFAULT 0 NOT NULL,
    tax bigint DEFAULT 0 NOT NULL,
    total bigint DEFAULT 0 NOT NULL,
    hosted_invoice_url text,
    invoice_pdf text,
    period_start timestamp with time zone,
    period_end timestamp with time zone,
    due_date timestamp with time zone,
    paid_at timestamp with time zone,
    attempt_count integer DEFAULT 0 NOT NULL,
    next_payment_attempt timestamp with time zone,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    stripe_event_created_at timestamp with time zone
);

ALTER TABLE ONLY kernel.stripe_invoices FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.stripe_payment_methods (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    stripe_customer_id text NOT NULL,
    stripe_payment_method_id text NOT NULL,
    type text DEFAULT 'card'::text NOT NULL,
    card_brand text,
    card_last4 text,
    card_exp_month integer,
    card_exp_year integer,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    stripe_event_created_at timestamp with time zone
);

ALTER TABLE ONLY kernel.stripe_payment_methods FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.stripe_subscriptions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    stripe_customer_id text NOT NULL,
    stripe_subscription_id text NOT NULL,
    stripe_price_id text NOT NULL,
    plan_code text,
    status text DEFAULT 'incomplete'::text NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    cancel_at_period_end boolean DEFAULT false NOT NULL,
    current_period_start timestamp with time zone,
    current_period_end timestamp with time zone,
    canceled_at timestamp with time zone,
    ended_at timestamp with time zone,
    trial_start timestamp with time zone,
    trial_end timestamp with time zone,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    stripe_event_created_at timestamp with time zone,
    items jsonb DEFAULT '[]'::jsonb NOT NULL
);

ALTER TABLE ONLY kernel.stripe_subscriptions FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.system_settings (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    setting_key text,
    setting_value jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    category text,
    data_type text,
    description text,
    is_public boolean DEFAULT false NOT NULL,
    is_encrypted boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT system_settings_active_category_chk CHECK (((deleted_at IS NOT NULL) OR ((category IS NOT NULL) AND (btrim(category) <> ''::text)))),
    CONSTRAINT system_settings_active_key_chk CHECK (((deleted_at IS NOT NULL) OR ((setting_key IS NOT NULL) AND (btrim(setting_key) <> ''::text))))
);

ALTER TABLE ONLY kernel.system_settings FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.tenant_erp_security (
    tenant_id uuid NOT NULL,
    allowed_cidrs jsonb DEFAULT '[]'::jsonb NOT NULL,
    enforce_on_web boolean DEFAULT false NOT NULL,
    enforce_on_api boolean DEFAULT false NOT NULL,
    updated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY kernel.tenant_erp_security FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.tenant_modules (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    module_id text,
    enabled boolean DEFAULT true,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    module_code text,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    amount_paid numeric(14,4),
    expiry_date timestamp with time zone,
    last_payment_date timestamp with time zone,
    activated_date timestamp with time zone,
    auto_renew boolean DEFAULT false NOT NULL,
    trial_ends_at timestamp with time zone,
    subscription_type text,
    next_billing_date timestamp with time zone,
    status text,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.tenant_modules FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.tenant_plugin_settings (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    plugin_id text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    published_revision_id text,
    draft_status text DEFAULT 'published'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY kernel.tenant_plugin_settings FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.tenant_settings (
    tenant_id uuid NOT NULL,
    approval_gate_enabled boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY kernel.tenant_settings FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.tenants (
    id uuid NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    code text,
    is_active boolean DEFAULT true NOT NULL,
    logo_url text,
    subscription_status text,
    industry text,
    subscription_plan text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    is_system boolean DEFAULT false,
    host text,
    mfa_enforcement text DEFAULT 'off'::text NOT NULL,
    oidc_enabled boolean DEFAULT false NOT NULL,
    oidc_provider_label text,
    oidc_issuer text,
    oidc_client_id text,
    oidc_client_secret_enc text,
    oidc_domain_allowlist jsonb DEFAULT '[]'::jsonb NOT NULL,
    archived_at timestamp with time zone,
    oidc_trust_provider_email boolean DEFAULT false NOT NULL,
    tenant_type text DEFAULT 'organization'::text NOT NULL,
    owner_profile_id uuid,
    CONSTRAINT tenants_tenant_type_check CHECK ((tenant_type = ANY (ARRAY['system'::text, 'personal'::text, 'organization'::text])))
);

CREATE TABLE kernel.user_preferences (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    user_id text NOT NULL,
    theme_preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
    layout_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    table_columns jsonb DEFAULT '{}'::jsonb NOT NULL,
    page_visits jsonb DEFAULT '{}'::jsonb NOT NULL,
    view_preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
    app_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    notification_preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
    current_session jsonb DEFAULT '{}'::jsonb NOT NULL,
    pos_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    deleted_at timestamp with time zone,
    security_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    profile_settings jsonb DEFAULT '{}'::jsonb NOT NULL
);

ALTER TABLE ONLY kernel.user_preferences FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.user_roles (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    role_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    assigned_date timestamp with time zone,
    approval_note text,
    role_type text,
    valid_from timestamp with time zone,
    is_default boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone,
    permissions jsonb DEFAULT '{}'::jsonb NOT NULL,
    assigned_by text,
    status text,
    version bigint DEFAULT 1 NOT NULL,
    auth_user_id text,
    is_system boolean DEFAULT false,
    base_role_type text,
    role_name text,
    CONSTRAINT chk_user_roles_active_effective_status CHECK ((((COALESCE(is_active, true) = false) OR (status IS NULL) OR (TRIM(BOTH FROM status) = ''::text) OR (lower(TRIM(BOTH FROM status)) = 'active'::text)) AND ((COALESCE(is_default, false) = false) OR (COALESCE(is_active, true) = true)))),
    CONSTRAINT chk_user_roles_active_requires_auth_user CHECK (((COALESCE(is_active, true) = false) OR ((auth_user_id IS NOT NULL) AND (auth_user_id <> ''::text)))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.user_roles FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.user_sessions (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    user_id text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    status text DEFAULT 'active'::text NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    os text,
    login_date timestamp with time zone,
    device_type text,
    ip_address text,
    session_token text,
    logout_date timestamp with time zone,
    last_activity timestamp with time zone,
    browser text,
    location text,
    user_agent text,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT user_sessions_employee_scope_required CHECK (((user_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY kernel.user_sessions FORCE ROW LEVEL SECURITY;

CREATE TABLE kernel.users (
    id text NOT NULL,
    tenant_id uuid,
    email text NOT NULL,
    password_hash text,
    status text DEFAULT 'active'::text NOT NULL,
    employee_id text,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    full_name text,
    mobile text,
    "position" text,
    department_name text,
    hire_date date,
    avatar_url text,
    badge_id text,
    barcode text,
    employee_number text,
    address text,
    city text,
    state text,
    zip_code text,
    country text,
    emergency_contact_name text,
    emergency_contact_phone text,
    emergency_contact_relation text,
    bio text,
    social_links jsonb,
    skills jsonb,
    manager_id text,
    default_tenant_id uuid,
    default_company_id text,
    invitation_token text,
    invitation_expires timestamp with time zone,
    current_session jsonb,
    theme_preferences jsonb,
    layout_settings jsonb,
    onboarding_completed boolean,
    onboarding_goal text,
    onboarding_completed_at timestamp with time zone,
    onboarding_skipped boolean,
    onboarding_checklist_dismissed boolean,
    first_time_experience_dismissed boolean,
    page_visits jsonb,
    table_columns jsonb,
    pos_config jsonb,
    app_id text,
    is_verified boolean,
    is_service boolean,
    collaborator_role text,
    password_reset_token text,
    password_reset_expires timestamp with time zone,
    password_last_changed timestamp with time zone,
    must_change_password boolean,
    view_preferences jsonb,
    app_settings jsonb,
    email_preferences jsonb,
    version bigint DEFAULT 1 NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    customer_id text,
    pos_pin_hash text,
    pos_role_tier text,
    pos_pin_set_at timestamp with time zone,
    developer_mode boolean DEFAULT false NOT NULL,
    last_login timestamp with time zone,
    oidc_issuer text,
    oidc_subject text,
    linearbits_member boolean DEFAULT false NOT NULL,
    pad_profile_id uuid,
    is_platform_operator boolean DEFAULT false NOT NULL,
    CONSTRAINT users_customer_tenant_required_chk CHECK (((customer_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT users_default_company_tenant_chk CHECK (((default_company_id IS NULL) OR (default_tenant_id IS NOT NULL))),
    CONSTRAINT users_employee_tenant_required_chk CHECK (((employee_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY kernel.users FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.b2b_contracts (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    contract_number text,
    customer_id text,
    tier_id text,
    start_date date,
    end_date date,
    contract_value numeric(14,4) DEFAULT 0,
    currency text,
    activated_at timestamp with time zone,
    terminated_at timestamp with time zone,
    termination_reason text,
    CONSTRAINT b2b_contracts_currency_iso4217_check CHECK ((currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT b2b_contracts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT b2b_contracts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'terminated'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.b2b_contracts FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.b2b_tiers (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    tier_code text,
    discount_percent numeric(8,2) DEFAULT 0,
    min_order_amount numeric(14,4) DEFAULT 0,
    currency text,
    CONSTRAINT b2b_tiers_currency_iso4217_check CHECK ((currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT b2b_tiers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.b2b_tiers FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.brands (
    id text NOT NULL,
    company_id text,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    tenant_id uuid,
    code text,
    description text,
    logo_url text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT brands_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.brands FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.cash_movements (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    session_id text,
    register_id text,
    reason_id text,
    amount numeric(14,4),
    movement_type text NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    reason text,
    cashier_id text,
    notes text,
    reference_id text,
    cashier_name text,
    reference_type text,
    "timestamp" timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    idempotency_key text,
    CONSTRAINT cash_movements_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT cash_movements_pos_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND ((session_id IS NULL) OR (register_id IS NOT NULL)))),
    CONSTRAINT cash_movements_type_check CHECK ((movement_type = ANY (ARRAY['cash_in'::text, 'drop'::text, 'pay_in'::text, 'refund'::text, 'expense'::text, 'tip_payout'::text, 'overage'::text, 'shortage'::text]))),
    CONSTRAINT cash_return_reference_id_chk CHECK (((reference_type IS DISTINCT FROM 'return'::text) OR (NULLIF(btrim(reference_id), ''::text) IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.cash_movements FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.cash_transaction_reasons (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    code text,
    name text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    reason_type text,
    label text,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    CONSTRAINT chk_cash_reason_company_requires_tenant CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.cash_transaction_reasons FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.cashier_ledgers (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    cashier_id text,
    session_id text,
    balance numeric(14,4),
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    transaction_id text,
    transaction_date timestamp with time zone,
    amount numeric(14,4),
    notes text,
    balance_after numeric(14,4),
    cashier_name text,
    transaction_type text,
    reference_number text,
    reference_type text,
    balance_before numeric(14,4),
    register_id text,
    customer_name text,
    customer_id text,
    payment_method text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    source_reconciliation_note text,
    sale_id text GENERATED ALWAYS AS (
CASE
    WHEN (transaction_type = 'sale'::text) THEN NULLIF(btrim(transaction_id), ''::text)
    ELSE NULL::text
END) STORED,
    CONSTRAINT cashier_ledgers_customer_owner_chk CHECK (((customer_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT cashier_ledgers_pos_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (register_id IS NOT NULL))),
    CONSTRAINT cashier_ledgers_sale_source_chk CHECK (((transaction_type IS DISTINCT FROM 'sale'::text) OR (sale_id IS NOT NULL) OR (NULLIF(btrim(source_reconciliation_note), ''::text) IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.cashier_ledgers FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.cashier_sessions (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    register_id text,
    cashier_id text,
    status text DEFAULT 'open'::text NOT NULL,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    session_number text,
    total_cash numeric(14,4),
    register_name text,
    notes text,
    total_card numeric(14,4),
    cashier_name text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    expected_balance numeric(14,4),
    variance numeric(14,4),
    closing_balance numeric(14,4),
    total_transactions integer DEFAULT 0 NOT NULL,
    opening_balance numeric(14,4),
    total_sales numeric(14,4),
    total_refunds numeric(14,4),
    version bigint DEFAULT 1 NOT NULL,
    last_heartbeat timestamp with time zone,
    close_reason text,
    closed_by text,
    closed_by_name text,
    cash_in numeric(14,4),
    cash_out numeric(14,4),
    total_mobile numeric(14,4),
    total_other numeric(14,4),
    device_id text,
    denomination_breakdown jsonb,
    CONSTRAINT cashier_sessions_close_contract_chk CHECK (((opening_balance IS NOT NULL) AND (opening_balance >= (0)::numeric) AND ((closing_balance IS NULL) OR (closing_balance >= (0)::numeric)) AND ((closing_balance IS NOT NULL) OR (variance IS NULL)) AND (((status = 'open'::text) AND (closed_at IS NULL) AND (closing_balance IS NULL)) OR ((status = ANY (ARRAY['closed'::text, 'force_closed'::text])) AND (closed_at IS NOT NULL) AND (closed_at >= opened_at))))),
    CONSTRAINT cashier_sessions_counted_variance_chk CHECK (((closing_balance IS NULL) OR (expected_balance IS NULL) OR ((variance IS NOT NULL) AND (variance = (closing_balance - expected_balance))))),
    CONSTRAINT cashier_sessions_pos_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (register_id IS NOT NULL))),
    CONSTRAINT cashier_sessions_variance_expected_chk CHECK (((variance IS NULL) OR (expected_balance IS NOT NULL))),
    CONSTRAINT chk_cashier_sessions_status CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'force_closed'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.cashier_sessions FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.categories (
    id text NOT NULL,
    company_id text,
    parent_id text,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    tenant_id uuid,
    code text,
    description text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT categories_company_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.categories FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.coupon_redemptions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    coupon_id text NOT NULL,
    sale_id text NOT NULL,
    customer_id text,
    discount_amount numeric(19,4) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    released boolean DEFAULT false NOT NULL,
    released_at timestamp with time zone,
    CONSTRAINT coupon_redemptions_discount_amount_check CHECK ((discount_amount >= (0)::numeric))
);

ALTER TABLE ONLY commerce.coupon_redemptions FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.coupons (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    code text,
    name text,
    discount_type text,
    discount_value numeric(14,4),
    min_order_amount numeric(14,4),
    max_uses integer,
    current_uses integer DEFAULT 0,
    status text DEFAULT 'active'::text,
    valid_from timestamp with time zone,
    valid_to timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT coupons_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.coupons FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.end_of_day_snapshots (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    register_id text,
    session_id text,
    snapshot_date date,
    total_sales numeric(14,4),
    total_refunds numeric(14,4),
    total_cash numeric(14,4),
    total_card numeric(14,4),
    status text DEFAULT 'completed'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT end_of_day_snapshots_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT end_of_day_snapshots_session_register_chk CHECK (((session_id IS NULL) OR (register_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.end_of_day_snapshots FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.gift_card_pins (
    gift_card_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    pin_hash text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    failed_attempts integer DEFAULT 0 NOT NULL,
    first_failed_at timestamp with time zone,
    locked_until timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT gift_card_pins_failed_attempts_chk CHECK ((failed_attempts >= 0)),
    CONSTRAINT gift_card_pins_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT gift_card_pins_pin_hash_check CHECK ((btrim(pin_hash) <> ''::text))
);

ALTER TABLE ONLY commerce.gift_card_pins FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.gift_card_transactions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    gift_card_id text NOT NULL,
    transaction_type text NOT NULL,
    amount numeric(14,4) NOT NULL,
    balance_after numeric(14,4) NOT NULL,
    reference_type text,
    reference_id text,
    sale_id text,
    description text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT gift_card_transactions_contract_chk CHECK (((balance_after >= (0)::numeric) AND (((transaction_type = 'ISSUE'::text) AND (amount >= (0)::numeric)) OR ((transaction_type = ANY (ARRAY['LOAD'::text, 'REFUND'::text])) AND (amount > (0)::numeric)) OR ((transaction_type = ANY (ARRAY['REDEEM'::text, 'VOID'::text])) AND (amount < (0)::numeric))) AND (((reference_type IS NULL) AND (reference_id IS NULL)) OR ((btrim(reference_type) <> ''::text) AND (btrim(reference_id) <> ''::text))))),
    CONSTRAINT gift_card_transactions_owner_card_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (gift_card_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.gift_card_transactions FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.gift_cards (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    customer_id text,
    card_number text NOT NULL,
    balance numeric(14,4) NOT NULL,
    status text NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    initial_balance numeric(14,4) NOT NULL,
    issued_date timestamp with time zone NOT NULL,
    expiry_date timestamp with time zone,
    issued_by text,
    template_id text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    notes text,
    customer_name text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    currency text NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT gift_cards_contract_chk CHECK (((btrim(card_number) <> ''::text) AND (btrim(currency) <> ''::text) AND (initial_balance >= (0)::numeric) AND (balance >= (0)::numeric) AND (status = ANY (ARRAY['ACTIVE'::text, 'EXHAUSTED'::text, 'CANCELLED'::text, 'EXPIRED'::text])) AND ((expiry_date IS NULL) OR (expiry_date > issued_date)))),
    CONSTRAINT gift_cards_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.gift_cards FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.loyalty_accounts (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    customer_id text NOT NULL,
    total_points numeric(14,4) DEFAULT 0 NOT NULL,
    tier text,
    total_earned numeric(14,4) DEFAULT 0 NOT NULL,
    total_redeemed numeric(14,4) DEFAULT 0 NOT NULL,
    tier_id text,
    joined_at timestamp with time zone,
    CONSTRAINT loyalty_accounts_balance_contract_chk CHECK (((NULLIF(btrim(customer_id), ''::text) IS NOT NULL) AND (status = ANY (ARRAY['active'::text, 'inactive'::text, 'suspended'::text])) AND (total_points IS NOT NULL) AND (total_points >= (0)::numeric) AND (total_earned IS NOT NULL) AND (total_earned >= (0)::numeric) AND (total_redeemed IS NOT NULL) AND (total_redeemed >= (0)::numeric))),
    CONSTRAINT loyalty_accounts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.loyalty_accounts FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.loyalty_ledgers (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    account_id text,
    customer_id text NOT NULL,
    transaction_type text NOT NULL,
    points numeric(14,4) NOT NULL,
    balance_after numeric(14,4) NOT NULL,
    reference_type text NOT NULL,
    reference_id text NOT NULL,
    notes text,
    transaction_id text,
    awarded_at timestamp with time zone,
    CONSTRAINT loyalty_ledgers_entry_contract_chk CHECK (((NULLIF(btrim(customer_id), ''::text) IS NOT NULL) AND ((account_id IS NULL) OR (NULLIF(btrim(account_id), ''::text) IS NOT NULL)) AND ((transaction_type = 'VOID'::text) OR (account_id IS NOT NULL)) AND (NULLIF(btrim(reference_type), ''::text) IS NOT NULL) AND (NULLIF(btrim(reference_id), ''::text) IS NOT NULL) AND (points IS NOT NULL) AND (balance_after IS NOT NULL) AND (balance_after >= (0)::numeric) AND (((transaction_type = 'EARN'::text) AND (points > (0)::numeric)) OR ((transaction_type = 'REDEEM'::text) AND (points < (0)::numeric)) OR ((transaction_type = 'RETURN'::text) AND (points <= (0)::numeric)) OR ((transaction_type = 'RETURN_RESTORE'::text) AND (points > (0)::numeric)) OR ((transaction_type = 'VOID'::text) AND ((account_id IS NOT NULL) OR (points = (0)::numeric)))))),
    CONSTRAINT loyalty_ledgers_owner_customer_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (customer_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.loyalty_ledgers FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.loyalty_programs (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text NOT NULL,
    points_per_unit numeric(14,4),
    redemption_rate numeric(14,4),
    status text DEFAULT 'active'::text NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT loyalty_programs_catalog_contract_chk CHECK (((NULLIF(btrim(name), ''::text) IS NOT NULL) AND (status = ANY (ARRAY['draft'::text, 'active'::text, 'inactive'::text])) AND (is_active IS NOT NULL) AND (is_active = (status = 'active'::text)) AND ((points_per_unit IS NULL) OR (points_per_unit >= (0)::numeric)) AND ((redemption_rate IS NULL) OR (redemption_rate >= (0)::numeric)))),
    CONSTRAINT loyalty_programs_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT loyalty_programs_tenant_scope_chk CHECK ((tenant_id IS NOT NULL))
);

ALTER TABLE ONLY commerce.loyalty_programs FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.loyalty_rewards (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    name text NOT NULL,
    description text,
    points_cost numeric(14,4) DEFAULT 0 NOT NULL,
    status text DEFAULT 'available'::text NOT NULL,
    redeemed_at timestamp with time zone,
    expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    CONSTRAINT loyalty_rewards_name_check CHECK ((btrim(name) <> ''::text)),
    CONSTRAINT loyalty_rewards_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT loyalty_rewards_points_cost_check CHECK ((points_cost >= (0)::numeric)),
    CONSTRAINT loyalty_rewards_redemption_time_chk CHECK ((((status = 'redeemed'::text) = (redeemed_at IS NOT NULL)) AND ((redeemed_at IS NULL) OR (expires_at IS NULL) OR (redeemed_at < expires_at)))),
    CONSTRAINT loyalty_rewards_status_check CHECK ((status = ANY (ARRAY['available'::text, 'redeemed'::text, 'expired'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY commerce.loyalty_rewards FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.migration_000093_coupon_discount_type_backup (
    coupon_id text NOT NULL,
    original_discount_type text NOT NULL
);

CREATE TABLE commerce.migration_000094_promotion_rows_backup (
    id text NOT NULL,
    promotion_type text,
    applies_to text,
    status text,
    buy_quantity numeric(19,4),
    get_quantity numeric(19,4),
    min_order_amount numeric(19,4)
);

CREATE TABLE commerce.migration_000094_promotion_schema_state (
    singleton boolean DEFAULT true NOT NULL,
    had_buy_quantity boolean NOT NULL,
    had_get_quantity boolean NOT NULL,
    had_tiers boolean NOT NULL,
    CONSTRAINT migration_000094_promotion_schema_state_singleton_check CHECK (singleton)
);

CREATE TABLE commerce.migration_000097_pricing_graph_backup (
    id text NOT NULL,
    graph_data jsonb NOT NULL,
    updated_at timestamp with time zone
);

CREATE TABLE commerce.noor_product_thumbnail_backups (
    product_id text NOT NULL,
    company_id text NOT NULL,
    image_url text,
    images text[] NOT NULL,
    thumbnail_url text NOT NULL
);

CREATE TABLE commerce.packages (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    status text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    units_per_package integer,
    description text,
    barcode text,
    dimensions jsonb DEFAULT '{}'::jsonb NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT packages_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.packages FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.parked_orders (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    register_id text,
    session_id text,
    cashier_id text,
    name text DEFAULT 'Parked order'::text NOT NULL,
    status text DEFAULT 'parked'::text NOT NULL,
    parked_at timestamp with time zone DEFAULT now() NOT NULL,
    retrieved_at timestamp with time zone,
    expires_at timestamp with time zone,
    customer jsonb DEFAULT 'null'::jsonb NOT NULL,
    cart jsonb DEFAULT '[]'::jsonb NOT NULL,
    cart_discount jsonb DEFAULT 'null'::jsonb NOT NULL,
    loyalty_redemption jsonb DEFAULT 'null'::jsonb NOT NULL,
    total numeric(18,2) DEFAULT 0 NOT NULL,
    notes text,
    conflict_status text DEFAULT 'none'::text NOT NULL,
    recalled_by_register_id text,
    recalled_by_cashier_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT parked_orders_session_register_chk CHECK (((session_id IS NULL) OR (register_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.parked_orders FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.pos_audit_log (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    event_type text NOT NULL,
    device_id text,
    register_id text,
    company_id text,
    actor text,
    client_ip text,
    meta jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pos_audit_log_reference_owner_chk CHECK ((((device_id IS NULL) AND (register_id IS NULL)) OR (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.pos_audit_log FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.pos_currency_relabel_000342 (
    table_name text NOT NULL,
    row_id text NOT NULL,
    tenant_id uuid,
    old_currency text,
    new_currency text NOT NULL,
    relabelled_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pos_currency_relabel_000342_table_name_check CHECK ((table_name = ANY (ARRAY['sales'::text, 'invoices'::text])))
);

ALTER TABLE ONLY commerce.pos_currency_relabel_000342 FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.pos_devices (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    register_id text NOT NULL,
    site_id text,
    label text,
    status text DEFAULT 'active'::text NOT NULL,
    bound_by text,
    bound_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    fingerprint_hash text,
    CONSTRAINT pos_devices_owner_scope_chk CHECK ((company_id IS NOT NULL))
);

ALTER TABLE ONLY commerce.pos_devices FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.pos_tenant_security (
    tenant_id uuid NOT NULL,
    pairing_mode text DEFAULT 'any'::text NOT NULL,
    device_ttl_days integer DEFAULT 0 NOT NULL,
    allowed_cidrs jsonb DEFAULT '[]'::jsonb NOT NULL,
    fingerprint_required boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text,
    CONSTRAINT pos_tenant_security_device_ttl_days_check CHECK (((device_ttl_days >= 0) AND (device_ttl_days <= 3650))),
    CONSTRAINT pos_tenant_security_pairing_mode_check CHECK ((pairing_mode = ANY (ARRAY['any'::text, 'code_only'::text, 'admin_only'::text])))
);

ALTER TABLE ONLY commerce.pos_tenant_security FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.pos_terminal_configs (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    register_id text,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    config_name text,
    payment_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    cart_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    keyboard_shortcuts jsonb DEFAULT '{}'::jsonb NOT NULL,
    favorite_categories jsonb DEFAULT '[]'::jsonb NOT NULL,
    display_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    barcode_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    favorite_products jsonb DEFAULT '[]'::jsonb NOT NULL,
    notification_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    last_used_register_id text,
    default_customer_id text,
    quick_actions jsonb DEFAULT '[]'::jsonb NOT NULL,
    employee_id text,
    idle_timeout_minutes integer,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT pos_terminal_configs_default_customer_owner_chk CHECK (((default_customer_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT pos_terminal_configs_employee_owner_chk CHECK (((employee_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT pos_terminal_configs_last_register_owner_chk CHECK (((last_used_register_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT pos_terminal_configs_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.pos_terminal_configs FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.pos_user_activity (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    user_id text NOT NULL,
    activity_type text NOT NULL,
    product_id text,
    query text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY commerce.pos_user_activity FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.price_histories (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    product_id text,
    price numeric(14,4),
    effective_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    reason text,
    old_cost_price numeric(14,4),
    changed_by text,
    old_price numeric(14,4),
    new_price numeric(14,4),
    new_margin numeric(14,4),
    old_margin numeric(14,4),
    new_cost_price numeric(14,4),
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    variant_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT price_histories_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT price_histories_variant_requires_product_chk CHECK (((variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.price_histories FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.price_lists (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    currency text,
    status text DEFAULT 'active'::text,
    effective_from timestamp with time zone,
    effective_to timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    approval_status text DEFAULT 'approved'::text,
    is_system boolean DEFAULT false,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT price_lists_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.price_lists FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.product_attributes (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    product_id text,
    name text,
    value text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    attribute_code text,
    attribute_type text,
    attribute_name text,
    "values" jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_required boolean DEFAULT false NOT NULL,
    use_in_variants boolean DEFAULT false NOT NULL,
    display_order integer,
    is_active boolean DEFAULT true NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT product_attributes_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.product_attributes FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.product_barcodes (
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    barcode text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    CONSTRAINT product_barcodes_barcode_check CHECK ((btrim(barcode) <> ''::text))
);

ALTER TABLE ONLY commerce.product_barcodes FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.product_variants (
    id text NOT NULL,
    product_id text NOT NULL,
    company_id text,
    tenant_id uuid,
    warehouse_id text,
    sku text,
    barcode text,
    name text NOT NULL,
    price numeric(19,4) DEFAULT 0,
    attributes jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    display_order integer,
    additional_packages jsonb DEFAULT '[]'::jsonb NOT NULL,
    scale_number numeric(19,4),
    tax_rate numeric(8,4),
    track_batches boolean DEFAULT false NOT NULL,
    allow_negative_stock boolean DEFAULT true NOT NULL,
    reorder_level numeric(19,4),
    is_active boolean DEFAULT true NOT NULL,
    reorder_quantity numeric(19,4),
    image_url text,
    weight numeric(19,4),
    tax_category text,
    packaging jsonb DEFAULT '{}'::jsonb NOT NULL,
    barcodes text[] DEFAULT '{}'::text[] NOT NULL,
    supplier_sku text,
    min_stock_level numeric(19,4),
    dimensions jsonb DEFAULT '{}'::jsonb NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    cost_price numeric(14,4),
    pricing_mode text,
    price_extra numeric(14,4),
    cost_pricing_mode text,
    cost_extra numeric(14,4),
    images text[] DEFAULT '{}'::text[] NOT NULL,
    track_serial_numbers boolean DEFAULT false NOT NULL,
    allow_zero_stock boolean DEFAULT true NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT product_variants_product_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.product_variants FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.products (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    category_id text,
    brand_id text,
    supplier_id text,
    name text NOT NULL,
    sku text,
    barcode text,
    price numeric(19,4) DEFAULT 0,
    attributes jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    available_in_pos boolean DEFAULT true NOT NULL,
    is_hazardous boolean DEFAULT false NOT NULL,
    tax_rate numeric(8,4),
    track_inventory boolean DEFAULT true NOT NULL,
    track_batches boolean DEFAULT false NOT NULL,
    requires_age_verification boolean DEFAULT false NOT NULL,
    track_serial_numbers boolean DEFAULT false NOT NULL,
    allow_negative_stock boolean DEFAULT true NOT NULL,
    images text[] DEFAULT '{}'::text[] NOT NULL,
    meta_title text,
    image_url text,
    country_of_origin text,
    upc text,
    weight numeric(19,4),
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    meta_description text,
    is_sellable boolean DEFAULT true NOT NULL,
    lead_time_days integer,
    short_description text,
    isbn text,
    description text,
    max_stock_level numeric(19,4),
    external_id text,
    meta_keywords text[] DEFAULT '{}'::text[] NOT NULL,
    manufacturer text,
    archived boolean DEFAULT false NOT NULL,
    ean text,
    video_url text,
    is_purchasable boolean DEFAULT true NOT NULL,
    msrp numeric(19,4),
    unit_of_measure text,
    model_number text,
    reorder_level numeric(19,4),
    is_active boolean DEFAULT true NOT NULL,
    is_fragile boolean DEFAULT false NOT NULL,
    reorder_quantity numeric(19,4),
    tax_category text,
    packaging jsonb DEFAULT '{}'::jsonb NOT NULL,
    barcodes text[] DEFAULT '{}'::text[] NOT NULL,
    product_type text,
    min_price numeric(19,4),
    warranty_months integer,
    min_stock_level numeric(19,4),
    min_age integer,
    dimensions jsonb DEFAULT '{}'::jsonb NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    cost_price numeric(14,4),
    scale_number numeric(14,4),
    default_price_list_id text,
    allow_zero_stock boolean DEFAULT true NOT NULL,
    category_ids jsonb DEFAULT '[]'::jsonb NOT NULL,
    inventory_account text DEFAULT 'inventory'::text NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT products_company_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT products_default_price_list_owner_chk CHECK (((default_price_list_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT products_inventory_account_check CHECK ((inventory_account = ANY (ARRAY['inventory'::text, 'raw_materials_inventory'::text, 'finished_goods_inventory'::text])))
);

ALTER TABLE ONLY commerce.products FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.promotions (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    status text DEFAULT 'draft'::text NOT NULL,
    starts_at timestamp with time zone,
    ends_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    promotion_type text,
    stackable boolean DEFAULT false NOT NULL,
    coupon_code text,
    max_uses_per_customer integer,
    description text,
    discount_value numeric(19,4),
    priority integer,
    applies_to text DEFAULT 'all'::text NOT NULL,
    product_ids jsonb DEFAULT '[]'::jsonb NOT NULL,
    customer_group_ids jsonb DEFAULT '[]'::jsonb NOT NULL,
    max_uses integer,
    category_ids jsonb DEFAULT '[]'::jsonb NOT NULL,
    current_uses integer DEFAULT 0 NOT NULL,
    requires_coupon_code boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    max_discount_amount numeric(19,4),
    min_order_amount numeric(19,4),
    buy_quantity numeric(19,4),
    get_quantity numeric(19,4),
    tiers jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT promotions_applies_to_check CHECK ((applies_to = ANY (ARRAY['all'::text, 'products'::text, 'categories'::text]))),
    CONSTRAINT promotions_max_discount_amount_check CHECK ((max_discount_amount >= (0)::numeric)),
    CONSTRAINT promotions_min_order_amount_check CHECK ((min_order_amount >= (0)::numeric)),
    CONSTRAINT promotions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT promotions_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'paused'::text, 'expired'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY commerce.promotions FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.quotations (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    customer_id text,
    quotation_number text,
    status text DEFAULT 'draft'::text,
    total numeric(14,4),
    valid_until timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    subtotal numeric(14,4),
    discount_amount numeric(14,4),
    tax_amount numeric(14,4),
    customer_name text,
    currency text,
    notes text,
    terms text,
    sales_order_id text,
    CONSTRAINT chk_quotations_status CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'accepted'::text, 'rejected'::text, 'expired'::text, 'converted'::text, 'cancelled'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT quotations_customer_name_present_chk CHECK (((customer_id IS NULL) OR (NULLIF(btrim(customer_name), ''::text) IS NOT NULL))),
    CONSTRAINT quotations_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.quotations FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.receipt_templates (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    template_body text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    template_type text,
    header_text text,
    footer_text text,
    show_company_logo boolean DEFAULT true NOT NULL,
    show_barcode boolean DEFAULT true NOT NULL,
    show_tax_breakdown boolean DEFAULT true NOT NULL,
    show_customer_info boolean DEFAULT true NOT NULL,
    show_cashier_name boolean DEFAULT true NOT NULL,
    paper_size text,
    font_size text,
    promotional_message text,
    custom_css text,
    is_default boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT receipt_templates_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.receipt_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.receipts (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    sale_id text,
    customer_id text,
    receipt_number text,
    issued_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    receipt_type text,
    format text,
    language text,
    customer_email text,
    customer_phone text,
    printed_at timestamp with time zone,
    printed_by text,
    emailed_at timestamp with time zone,
    sms_sent_at timestamp with time zone,
    reprint_count integer DEFAULT 0 NOT NULL,
    reprint_authorized_by text,
    reprint_reason text,
    qr_code_data text,
    custom_footer_message text,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT receipts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.receipts FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.registers (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    warehouse_id text,
    name text NOT NULL,
    code text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    is_locked boolean DEFAULT false NOT NULL,
    closed_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    device_id text,
    allow_zero_stock_sales boolean DEFAULT false NOT NULL,
    receipt_printer_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    closed_by text,
    barcode_scanner_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    opened_at timestamp with time zone,
    locked_by text,
    opened_by text,
    locked_at timestamp with time zone,
    register_number text,
    current_balance numeric(14,4),
    location text,
    opening_balance numeric(14,4),
    customer_display_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text,
    cash_drawer_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    price_list_filter_mode text DEFAULT 'pos_only'::text NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT registers_device_owner_chk CHECK (((device_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT registers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY commerce.registers FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.returns (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    sale_id text,
    customer_id text,
    status text DEFAULT 'completed'::text NOT NULL,
    total numeric(14,4),
    returned_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    cashier_id text,
    notes text,
    payment_method_refunded text,
    session_id text,
    cashier_name text,
    tax numeric(14,4),
    restocking_fee numeric(14,4),
    register_id text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    approved_by text,
    subtotal numeric(14,4),
    customer_name text,
    return_number text,
    invoice_number text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    return_date timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    voided boolean DEFAULT false,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT returns_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT returns_refund_contract_chk CHECK (((sale_id IS NOT NULL) AND (returned_at IS NOT NULL) AND (return_date IS NOT NULL) AND (subtotal IS NOT NULL) AND (subtotal >= (0)::numeric) AND (tax IS NOT NULL) AND (tax >= (0)::numeric) AND (restocking_fee IS NOT NULL) AND (restocking_fee >= (0)::numeric) AND (total IS NOT NULL) AND (total >= (0)::numeric) AND (abs((((total - subtotal) - tax) + restocking_fee)) <= 0.0001) AND (jsonb_typeof(items) = 'array'::text) AND (jsonb_array_length(items) > 0))),
    CONSTRAINT returns_session_register_chk CHECK (((session_id IS NULL) OR (register_id IS NOT NULL))),
    CONSTRAINT returns_status_check CHECK ((status = 'completed'::text))
);

ALTER TABLE ONLY commerce.returns FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.rma_items (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    rma_request_id text,
    product_id text,
    product_name text,
    sku text,
    quantity numeric(14,4) DEFAULT 1,
    unit_price numeric(14,4) DEFAULT 0,
    line_total numeric(14,4) DEFAULT 0,
    condition text,
    disposition text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT rma_items_reference_owner_chk CHECK ((((rma_request_id IS NULL) AND (product_id IS NULL)) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY commerce.rma_items FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.rma_requests (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    request_number text,
    customer_id text,
    customer_name text,
    reason text,
    priority text DEFAULT 'normal'::text,
    requested_at timestamp with time zone,
    approved_at timestamp with time zone,
    approved_by_id text,
    submitted_at timestamp with time zone,
    rejected_at timestamp with time zone,
    rejection_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT rma_requests_customer_owner_chk CHECK (((customer_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT rma_requests_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text, 'rejected'::text])))
);

ALTER TABLE ONLY commerce.rma_requests FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.sale_items (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    sale_id text NOT NULL,
    product_id text,
    product_variant_id text,
    item_name text,
    quantity numeric(19,4) DEFAULT 1 NOT NULL,
    unit_price numeric(19,4) DEFAULT 0 NOT NULL,
    discount_total numeric(19,4) DEFAULT 0 NOT NULL,
    tax_total numeric(19,4) DEFAULT 0 NOT NULL,
    line_total numeric(19,4) DEFAULT 0 NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    tenant_id uuid,
    company_id text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT sale_items_pos_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (sale_id IS NOT NULL) AND ((product_variant_id IS NULL) OR (product_id IS NOT NULL))))
);

ALTER TABLE ONLY commerce.sale_items FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.sale_promotion_claims (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    sale_id text NOT NULL,
    promotion_id text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    customer_id text,
    released boolean DEFAULT false NOT NULL,
    released_at timestamp with time zone
);

ALTER TABLE ONLY commerce.sale_promotion_claims FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.sales (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    customer_id text,
    register_id text,
    session_id text,
    cashier_id text,
    sale_number text,
    status text,
    subtotal numeric(19,4) DEFAULT 0,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    notes text,
    amount_received numeric(19,4),
    discount numeric(19,4),
    cashier_name text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    change_given numeric(19,4),
    return_status text,
    applied_promotions jsonb DEFAULT '[]'::jsonb NOT NULL,
    customer_name text,
    invoice_number text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    payment_method text,
    sale_date timestamp with time zone,
    tax numeric(14,4),
    version bigint DEFAULT 1 NOT NULL,
    currency text NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    total numeric(19,4) DEFAULT 0,
    exchange_rate numeric(18,8) DEFAULT 1.0,
    is_system boolean DEFAULT false,
    idempotency_key character varying(255),
    voided boolean DEFAULT false,
    request_hash text,
    CONSTRAINT chk_sales_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['draft'::text, 'pending'::text, 'completed'::text, 'voided'::text, 'refunded'::text, 'partially_refunded'::text, 'on_hold'::text, 'cancelled'::text])))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT sales_pos_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (register_id IS NOT NULL))),
    CONSTRAINT sales_void_state_chk CHECK (((COALESCE((status = 'voided'::text), false) = COALESCE(voided, false)) AND (COALESCE((status = 'voided'::text), false) = (voided_at IS NOT NULL))))
);

ALTER TABLE ONLY commerce.sales FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.sales_orders (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    customer_id text,
    order_number text,
    status text,
    total numeric(14,4),
    ordered_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    order_type text,
    customer_name text,
    order_date timestamp with time zone,
    valid_until timestamp with time zone,
    delivery_date timestamp with time zone,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    subtotal numeric(14,4),
    discount_amount numeric(14,4),
    tax_amount numeric(14,4),
    payment_terms text,
    payment_status text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    notes text,
    internal_notes text,
    terms_and_conditions text,
    sales_rep_id text,
    converted_to_invoice boolean DEFAULT false NOT NULL,
    converted_invoice_id text,
    version bigint DEFAULT 1 NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    voided boolean DEFAULT false,
    quotation_id text,
    approval_note text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT sales_orders_customer_name_present_chk CHECK (((customer_id IS NULL) OR (NULLIF(btrim(customer_name), ''::text) IS NOT NULL))),
    CONSTRAINT sales_orders_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT sales_orders_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'pending_approval'::text, 'confirmed'::text, 'processing'::text, 'invoiced'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY commerce.sales_orders FORCE ROW LEVEL SECURITY;

CREATE TABLE commerce.unit_of_measures (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    code text,
    name text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    abbreviation text,
    uom_type text,
    is_base_unit boolean DEFAULT false NOT NULL,
    base_unit_id text,
    base_unit_name text,
    conversion_factor numeric(18,8),
    description text,
    is_active boolean DEFAULT true NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT unit_of_measures_conversion_contract_chk CHECK (((name IS NOT NULL) AND (btrim(name) <> ''::text) AND (abbreviation IS NOT NULL) AND (btrim(abbreviation) <> ''::text) AND (uom_type IS NOT NULL) AND (uom_type = ANY (ARRAY['weight'::text, 'length'::text, 'volume'::text, 'quantity'::text, 'time'::text, 'area'::text, 'other'::text])) AND (conversion_factor IS NOT NULL) AND (conversion_factor > (0)::numeric) AND ((is_base_unit AND (base_unit_id IS NULL) AND (conversion_factor = (1)::numeric)) OR ((NOT is_base_unit) AND (base_unit_id IS NOT NULL) AND (btrim(base_unit_id) <> ''::text))))),
    CONSTRAINT unit_of_measures_not_own_base_chk CHECK (((base_unit_id IS NULL) OR (base_unit_id <> id)))
);

ALTER TABLE ONLY commerce.unit_of_measures FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.batches (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    product_id text,
    batch_number text,
    expiry_date timestamp with time zone,
    quantity numeric(14,4),
    status text DEFAULT 'active'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    CONSTRAINT batches_owner_product_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.batches FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.forecast_models (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    deleted_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    model_type text DEFAULT 'exponential_smoothing'::text NOT NULL,
    accuracy numeric(5,2),
    product_id text NOT NULL,
    warehouse_id text,
    period text DEFAULT 'month'::text NOT NULL,
    history_periods integer DEFAULT 12 NOT NULL,
    horizon_periods integer DEFAULT 3 NOT NULL,
    smoothing_window integer DEFAULT 3 NOT NULL,
    smoothing_alpha numeric(4,3) DEFAULT 0.3 NOT NULL,
    trained_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT forecast_models_accuracy_check CHECK (((accuracy IS NULL) OR ((accuracy >= (0)::numeric) AND (accuracy <= (100)::numeric)))),
    CONSTRAINT forecast_models_history_periods_check CHECK (((history_periods >= 3) AND (history_periods <= 36))),
    CONSTRAINT forecast_models_horizon_periods_check CHECK (((horizon_periods >= 1) AND (horizon_periods <= 12))),
    CONSTRAINT forecast_models_model_type_check CHECK ((model_type = ANY (ARRAY['moving_average'::text, 'exponential_smoothing'::text]))),
    CONSTRAINT forecast_models_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT forecast_models_period_check CHECK ((period = ANY (ARRAY['week'::text, 'month'::text]))),
    CONSTRAINT forecast_models_smoothing_alpha_check CHECK (((smoothing_alpha > (0)::numeric) AND (smoothing_alpha <= (1)::numeric))),
    CONSTRAINT forecast_models_smoothing_window_check CHECK (((smoothing_window >= 2) AND (smoothing_window <= 12))),
    CONSTRAINT forecast_models_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'trained'::text, 'published'::text])))
);

ALTER TABLE ONLY supply.forecast_models FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.forecast_predictions (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    model_id text NOT NULL,
    predicted_value numeric(14,4) NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    confidence numeric(5,2),
    deleted_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    product_id text NOT NULL,
    warehouse_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT forecast_predictions_confidence_check CHECK (((confidence IS NULL) OR ((confidence >= (0)::numeric) AND (confidence <= (100)::numeric)))),
    CONSTRAINT forecast_predictions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT forecast_predictions_period_check CHECK ((period_end >= period_start)),
    CONSTRAINT forecast_predictions_predicted_value_check CHECK ((predicted_value >= (0)::numeric))
);

ALTER TABLE ONLY supply.forecast_predictions FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.goods_receipts (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    supplier_id text,
    receipt_number text,
    status text,
    received_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    grn_number text,
    purchase_order_id text,
    po_number text,
    warehouse_id text,
    warehouse_name text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    received_by text,
    inspected_by text,
    approved_by text,
    invoice_number text,
    invoice_date timestamp with time zone,
    invoice_amount numeric(14,4),
    discrepancy_noted boolean DEFAULT false NOT NULL,
    discrepancy_details text,
    quality_check_passed boolean,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    notes text,
    supplier_name text,
    receipt_date timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    currency text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT goods_receipts_order_supplier_chk CHECK (((purchase_order_id IS NULL) OR (supplier_id IS NOT NULL))),
    CONSTRAINT goods_receipts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.goods_receipts FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.invoice_stock_documents (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    document_kind text NOT NULL,
    document_id text NOT NULL,
    state text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT invoice_stock_documents_document_id_check CHECK ((btrim(document_id) <> ''::text)),
    CONSTRAINT invoice_stock_documents_document_kind_check CHECK ((document_kind = ANY (ARRAY['invoice'::text, 'credit_note'::text]))),
    CONSTRAINT invoice_stock_documents_state_check CHECK ((state = ANY (ARRAY['open'::text, 'voided'::text])))
);

ALTER TABLE ONLY supply.invoice_stock_documents FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.landed_costs (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    goods_receipt_id text,
    total_cost numeric(14,4),
    status text DEFAULT 'draft'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT landed_costs_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.landed_costs FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.purchase_order_items (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    purchase_order_id text NOT NULL,
    product_id text,
    product_variant_id text,
    description text,
    quantity numeric(19,4) DEFAULT 1 NOT NULL,
    received_quantity numeric(14,4) DEFAULT 0,
    unit_price numeric(14,4) DEFAULT 0 NOT NULL,
    discount_amount numeric(14,4) DEFAULT 0,
    tax_amount numeric(14,4) DEFAULT 0,
    line_total numeric(14,4) DEFAULT 0 NOT NULL,
    unit_of_measure text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT purchase_order_items_company_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND ((product_variant_id IS NULL) OR (product_id IS NOT NULL))))
);

ALTER TABLE ONLY supply.purchase_order_items FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.purchase_orders (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    supplier_id text,
    order_number text,
    status text DEFAULT 'draft'::text,
    subtotal numeric(14,4) DEFAULT 0,
    tax_total numeric(14,4) DEFAULT 0,
    discount_total numeric(14,4) DEFAULT 0,
    total numeric(14,4) DEFAULT 0,
    currency text,
    issued_at timestamp with time zone,
    expected_at timestamp with time zone,
    received_at timestamp with time zone,
    approved_by text,
    approved_at timestamp with time zone,
    notes text,
    payment_terms text,
    shipping_method text,
    shipping_address jsonb DEFAULT '{}'::jsonb,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    voided boolean DEFAULT false,
    exchange_rate numeric(20,10),
    rejection_reason text,
    CONSTRAINT chk_purchase_orders_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text, 'rejected'::text, 'sent'::text, 'partially_received'::text, 'received'::text, 'cancelled'::text, 'closed'::text])))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT purchase_orders_company_scope_required CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.purchase_orders FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.rfqs (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    rfq_number text,
    title text,
    status text DEFAULT 'draft'::text NOT NULL,
    due_date date,
    currency text,
    description text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    supplier_ids jsonb DEFAULT '[]'::jsonb NOT NULL,
    awarded_quotation_id text,
    awarded_supplier_id text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT rfqs_award_pair_chk CHECK ((((awarded_quotation_id IS NULL) = (awarded_supplier_id IS NULL)) AND ((awarded_quotation_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))),
    CONSTRAINT rfqs_status_chk CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'awarded'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY supply.rfqs FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.serial_numbers (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    product_id text,
    product_variant_id text,
    warehouse_id text,
    serial text NOT NULL,
    status text DEFAULT 'available'::text,
    batch_id text,
    purchase_order_id text,
    sale_id text,
    warranty_start timestamp with time zone,
    warranty_end timestamp with time zone,
    notes text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    CONSTRAINT chk_serial_numbers_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['available'::text, 'reserved'::text, 'sold'::text, 'returned'::text, 'in_repair'::text, 'retired'::text, 'in_transit'::text, 'written_off'::text])))),
    CONSTRAINT serial_numbers_batch_product_chk CHECK (((batch_id IS NULL) OR (product_id IS NOT NULL))),
    CONSTRAINT serial_numbers_owner_product_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (product_id IS NOT NULL))),
    CONSTRAINT serial_numbers_variant_product_chk CHECK (((product_variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.serial_numbers FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_adjustments (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    warehouse_id text,
    product_id text,
    product_variant_id text,
    adjustment_type text NOT NULL,
    quantity numeric(14,4),
    reason text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    adjustment_number text NOT NULL,
    notes text,
    performed_by text,
    approved_by text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    used_logic boolean DEFAULT false NOT NULL,
    status text DEFAULT 'posted'::text NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT stock_adjustments_number_not_blank_check CHECK ((btrim(adjustment_number) <> ''::text)),
    CONSTRAINT stock_adjustments_owner_product_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (product_id IS NOT NULL))),
    CONSTRAINT stock_adjustments_status_check CHECK ((status = ANY (ARRAY['posted'::text, 'pending_approval'::text, 'cancelled'::text]))),
    CONSTRAINT stock_adjustments_type_check CHECK ((adjustment_type = ANY (ARRAY['add'::text, 'opening'::text, 'receive'::text, 'return'::text, 'found'::text, 'remove'::text, 'damaged'::text, 'lost'::text, 'stolen'::text, 'expired'::text, 'write_off'::text, 'internal_use'::text, 'supplier_return'::text]))),
    CONSTRAINT stock_adjustments_variant_product_chk CHECK (((product_variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_adjustments FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_count_items (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    stock_count_id text NOT NULL,
    product_id text,
    product_variant_id text,
    batch_id text,
    expected_quantity numeric(19,4) DEFAULT 0,
    counted_quantity numeric(19,4) DEFAULT 0,
    variance numeric(19,4) DEFAULT 0,
    notes text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_by_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT stock_count_items_batch_product_chk CHECK (((batch_id IS NULL) OR (product_id IS NOT NULL))),
    CONSTRAINT stock_count_items_owner_product_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (product_id IS NOT NULL))),
    CONSTRAINT stock_count_items_variant_product_chk CHECK (((product_variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_count_items FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_counts (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    warehouse_id text,
    status text DEFAULT 'draft'::text,
    count_number text,
    counted_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    counted_by text,
    notes text,
    count_type text,
    approved_by text,
    approved_at timestamp with time zone,
    CONSTRAINT chk_stock_counts_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['draft'::text, 'in_progress'::text, 'completed'::text, 'cancelled'::text, 'approved'::text])))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT stock_counts_owner_warehouse_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (warehouse_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_counts FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_levels (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    product_id text,
    product_variant_id text,
    warehouse_id text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    last_counted_at timestamp with time zone,
    quantity_reserved numeric(19,4) DEFAULT 0 NOT NULL,
    quantity_on_hand numeric(19,4),
    quantity_available numeric(19,4) DEFAULT 0 NOT NULL,
    bin_location text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT stock_levels_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT stock_levels_variant_product_chk CHECK (((product_variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_levels FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_movements (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    product_id text,
    product_variant_id text,
    warehouse_id text,
    movement_type text NOT NULL,
    quantity numeric(19,4) NOT NULL,
    reference_type text,
    reference_id text,
    moved_at timestamp with time zone DEFAULT now() NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    total_value numeric(19,4),
    reason text,
    notes text,
    performed_by text,
    to_warehouse_id text,
    batch_id text,
    serial_number text,
    product_name text,
    reference_number text,
    warehouse_name text,
    unit_cost numeric(19,4),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT stock_movements_batch_product_chk CHECK (((batch_id IS NULL) OR (product_id IS NOT NULL))),
    CONSTRAINT stock_movements_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT stock_movements_variant_product_chk CHECK (((product_variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_movements FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_reservations (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    product_id text,
    product_variant_id text,
    warehouse_id text,
    quantity numeric(14,4),
    status text DEFAULT 'active'::text,
    reference_type text,
    reference_id text,
    expires_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    reason text,
    released_at timestamp with time zone,
    CONSTRAINT stock_reservations_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT stock_reservations_variant_product_chk CHECK (((product_variant_id IS NULL) OR (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_reservations FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_transfer_items (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    stock_transfer_id text NOT NULL,
    product_id text,
    product_variant_id text,
    batch_id text,
    quantity numeric(19,4) DEFAULT 0 NOT NULL,
    received_quantity numeric(14,4) DEFAULT 0,
    serial_numbers text[],
    notes text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_by_id text,
    CONSTRAINT stock_transfer_items_owner_product_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (product_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.stock_transfer_items FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.stock_transfers (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    from_warehouse_id text,
    to_warehouse_id text,
    status text DEFAULT 'draft'::text NOT NULL,
    transfer_number text,
    notes text,
    transferred_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    CONSTRAINT chk_stock_transfers_status CHECK ((status = ANY (ARRAY['draft'::text, 'in_transit'::text, 'received'::text, 'cancelled'::text]))),
    CONSTRAINT stock_transfers_owner_warehouses_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL) AND (from_warehouse_id IS NOT NULL) AND (to_warehouse_id IS NOT NULL) AND (from_warehouse_id <> to_warehouse_id)))
);

ALTER TABLE ONLY supply.stock_transfers FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.vendor_contracts (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    contract_number text,
    currency text,
    end_date date,
    minimum_order_amount numeric,
    start_date date,
    vendor_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT vendor_contracts_vendor_owner_chk CHECK (((vendor_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY supply.vendor_contracts FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.vendor_quotations (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    rfq_id text,
    supplier_id text,
    supplier_name text,
    quote_number text,
    total_amount numeric(16,4) DEFAULT 0 NOT NULL,
    currency text,
    lead_time_days integer,
    valid_until date,
    status text DEFAULT 'received'::text NOT NULL,
    notes text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT vendor_quotations_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.vendor_quotations FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.vendors (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    vendor_code text,
    contact_name text,
    email text,
    phone text,
    currency text NOT NULL,
    payment_terms text,
    current_balance numeric,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT vendors_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.vendors FORCE ROW LEVEL SECURITY;

CREATE TABLE supply.warehouses (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    code text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    warehouse_type text,
    country text,
    address text,
    is_active boolean DEFAULT true NOT NULL,
    city text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    manager_id text,
    phone text,
    state text,
    postal_code text,
    email text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT warehouses_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY supply.warehouses FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.asset_categories (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    category_code text,
    depreciation_method text,
    useful_life_months integer,
    CONSTRAINT asset_categories_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.asset_categories FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.bank_statement_lines (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    account_id text NOT NULL,
    statement_date date NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    reference text DEFAULT ''::text NOT NULL,
    amount numeric(19,4) NOT NULL,
    line_hash text NOT NULL,
    ledger_id text,
    matched_at timestamp with time zone,
    matched_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    CONSTRAINT bank_statement_lines_amount_check CHECK ((amount <> (0)::numeric)),
    CONSTRAINT bank_statement_lines_check CHECK (((ledger_id IS NULL) = (matched_at IS NULL))),
    CONSTRAINT bank_statement_lines_line_hash_check CHECK ((btrim(line_hash) <> ''::text)),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.bank_statement_lines FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.budget_lines (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    budget_id text NOT NULL,
    account_id text NOT NULL,
    amount numeric(14,4) DEFAULT 0 NOT NULL,
    currency text NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    CONSTRAINT budget_lines_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT budget_lines_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT budget_lines_period_check CHECK ((period_start <= period_end)),
    CONSTRAINT budget_lines_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'approved'::text, 'locked'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.budget_lines FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.budgets (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text NOT NULL,
    fiscal_year text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    total_amount numeric(14,4) DEFAULT 0,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT budgets_fiscal_year_check CHECK ((fiscal_year ~ '^[0-9]{4}$'::text)),
    CONSTRAINT budgets_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT budgets_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'approved'::text, 'closed'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.budgets FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.chart_of_accounts (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    account_code text,
    account_name text,
    account_type text NOT NULL,
    parent_id text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    account_subtype text,
    description text,
    is_system_account boolean DEFAULT false NOT NULL,
    tax_code text,
    currency text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT chart_of_accounts_account_type_check CHECK ((account_type = ANY (ARRAY['asset'::text, 'liability'::text, 'equity'::text, 'revenue'::text, 'expense'::text]))),
    CONSTRAINT chart_of_accounts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.chart_of_accounts FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.cost_centers (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    code text,
    name text,
    parent_id text,
    status text DEFAULT 'active'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT cost_centers_not_own_parent_chk CHECK (((parent_id IS NULL) OR (parent_id <> id))),
    CONSTRAINT cost_centers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.cost_centers FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.currencies (
    id text NOT NULL,
    tenant_id uuid,
    code text,
    name text,
    symbol text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    decimal_places integer DEFAULT 2 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    company_id text,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    CONSTRAINT chk_currencies_company_requires_tenant CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT currencies_company_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.currencies FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.depreciation_entries (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'posted'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    asset_id text,
    schedule_id text,
    entry_date date,
    period_label text,
    amount numeric(14,4),
    currency text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT depreciation_entries_asset_owner_chk CHECK ((((asset_id IS NULL) AND (schedule_id IS NULL)) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT depreciation_entries_schedule_requires_asset_chk CHECK (((schedule_id IS NULL) OR (asset_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.depreciation_entries FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.depreciation_schedules (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    asset_id text,
    method text DEFAULT 'straight_line'::text NOT NULL,
    useful_life_months integer,
    salvage_value numeric(14,4) DEFAULT 0 NOT NULL,
    currency text NOT NULL,
    start_date date,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT depreciation_schedules_asset_owner_chk CHECK (((asset_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY finance.depreciation_schedules FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.exchange_rates (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    from_currency text NOT NULL,
    to_currency text NOT NULL,
    rate numeric(20,10) NOT NULL,
    effective_date date NOT NULL,
    source text,
    notes text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    version bigint DEFAULT 1 NOT NULL,
    is_sample boolean DEFAULT false NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT exchange_rates_distinct_currencies CHECK ((from_currency <> to_currency)),
    CONSTRAINT exchange_rates_from_currency_check CHECK ((from_currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT exchange_rates_rate_check CHECK ((rate > (0)::numeric)),
    CONSTRAINT exchange_rates_to_currency_check CHECK ((to_currency ~ '^[A-Z]{3}$'::text))
);

ALTER TABLE ONLY finance.exchange_rates FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.expenses (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    category text,
    description text,
    amount numeric(14,4),
    status text DEFAULT 'draft'::text,
    expense_date timestamp with time zone,
    paid_by text,
    approved_by text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    rejection_reason text,
    created_by_id text,
    paid_at timestamp with time zone,
    reimbursed_by_id text,
    CONSTRAINT chk_expenses_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['draft'::text, 'pending'::text, 'approved'::text, 'rejected'::text, 'paid'::text, 'cancelled'::text])))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT expenses_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.expenses FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.fiscal_periods (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    fiscal_year text,
    start_date date,
    end_date date,
    status text DEFAULT 'open'::text NOT NULL,
    closed_at timestamp with time zone,
    closed_by text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT fiscal_periods_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT fiscal_periods_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'locked'::text])))
);

ALTER TABLE ONLY finance.fiscal_periods FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.fixed_assets (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    asset_code text,
    category text,
    purchase_date timestamp with time zone,
    purchase_cost numeric(14,4),
    current_value numeric(14,4),
    depreciation_method text,
    useful_life_months integer,
    status text DEFAULT 'draft'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    acquired_at timestamp with time zone,
    disposed_at timestamp with time zone,
    dispose_reason text,
    disposal_proceeds numeric(14,2),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT fixed_assets_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.fixed_assets FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.invoice_allocations (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    invoice_id text NOT NULL,
    source_type text NOT NULL,
    source_id text NOT NULL,
    amount numeric(19,4) NOT NULL,
    allocated_on date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    voided_at timestamp with time zone,
    idempotency_key text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT invoice_allocations_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT invoice_allocations_source_id_check CHECK ((btrim(source_id) <> ''::text)),
    CONSTRAINT invoice_allocations_source_type_check CHECK ((source_type = ANY (ARRAY['payment'::text, 'credit_note'::text, 'return'::text])))
);

ALTER TABLE ONLY finance.invoice_allocations FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.invoices (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    customer_id text,
    supplier_id text,
    sale_id text,
    invoice_number text,
    invoice_type text DEFAULT 'sales'::text NOT NULL,
    status text,
    total numeric(19,4),
    issued_at timestamp with time zone,
    due_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    customer_name text,
    customer_email text,
    customer_phone text,
    customer_address text,
    supplier_name text,
    supplier_invoice_ref text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    subtotal numeric(19,4),
    tax numeric(19,4),
    discount numeric(19,4),
    amount_paid numeric(19,4),
    balance_due numeric(19,4),
    payment_terms text,
    terms text,
    reference text,
    paid_at timestamp with time zone,
    image_url text,
    attachments text[] DEFAULT '{}'::text[] NOT NULL,
    goods_receipt_id text,
    invoice_date timestamp with time zone,
    receipt_date timestamp with time zone,
    payment_status text,
    currency text,
    notes text,
    version bigint DEFAULT 1 NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    is_system boolean DEFAULT false,
    voided boolean DEFAULT false,
    exchange_rate numeric(20,10),
    subscription_id text,
    warehouse_id text,
    payment_method text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    sales_order_id text,
    credited_invoice_id text,
    external_source text,
    external_ref text,
    CONSTRAINT chk_invoices_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['draft'::text, 'sent'::text, 'paid'::text, 'partially_paid'::text, 'overdue'::text, 'voided'::text, 'cancelled'::text])))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT invoices_amount_settlement_chk CHECK (((status IS NOT NULL) AND (currency IS NOT NULL) AND (btrim(currency) <> ''::text) AND (total IS NOT NULL) AND (total >= (0)::numeric) AND (amount_paid IS NOT NULL) AND (amount_paid >= (0)::numeric) AND (balance_due IS NOT NULL) AND (balance_due >= (0)::numeric) AND (abs(((total - amount_paid) - balance_due)) <= 0.0001) AND ((status IS DISTINCT FROM 'paid'::text) OR (balance_due = (0)::numeric)) AND ((subtotal IS NULL) OR (subtotal >= (0)::numeric)) AND ((tax IS NULL) OR (tax >= (0)::numeric)) AND ((discount IS NULL) OR (discount >= (0)::numeric)))),
    CONSTRAINT invoices_external_ref_pair_chk CHECK (((external_source IS NULL) = (external_ref IS NULL))),
    CONSTRAINT invoices_invoice_type_check CHECK ((invoice_type = ANY (ARRAY['sales'::text, 'credit_note'::text, 'purchase'::text, 'purchase_credit_note'::text]))),
    CONSTRAINT invoices_issued_numbered_check CHECK (((status = 'draft'::text) OR (NULLIF(invoice_number, ''::text) IS NOT NULL))),
    CONSTRAINT invoices_lifecycle_dates_chk CHECK (((status <> ALL (ARRAY['sent'::text, 'partially_paid'::text, 'paid'::text, 'overdue'::text])) OR ((invoice_date IS NOT NULL) AND (issued_at IS NOT NULL)))),
    CONSTRAINT invoices_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT invoices_paid_date_chk CHECK (((status IS DISTINCT FROM 'paid'::text) OR (paid_at IS NOT NULL))),
    CONSTRAINT invoices_party_kind_chk CHECK ((((invoice_type <> ALL (ARRAY['purchase'::text, 'purchase_credit_note'::text])) OR (supplier_id IS NOT NULL)) AND ((invoice_type <> ALL (ARRAY['sales'::text, 'credit_note'::text])) OR (customer_id IS NOT NULL) OR (sale_id IS NOT NULL)))),
    CONSTRAINT invoices_receipt_supplier_chk CHECK (((goods_receipt_id IS NULL) OR (supplier_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.invoices FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.journal_post_requests (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    dedupe_key text NOT NULL,
    source_type text NOT NULL,
    source_id text NOT NULL,
    source_number text,
    status text DEFAULT 'pending'::text NOT NULL,
    request jsonb,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    journal_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT journal_post_requests_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT journal_post_requests_dedupe_key_check CHECK ((btrim(dedupe_key) <> ''::text)),
    CONSTRAINT journal_post_requests_pending_request_check CHECK (((status <> 'pending'::text) OR (request IS NOT NULL))),
    CONSTRAINT journal_post_requests_source_id_check CHECK ((btrim(source_id) <> ''::text)),
    CONSTRAINT journal_post_requests_source_type_check CHECK ((source_type ~ '^[a-z][a-z0-9_]*$'::text)),
    CONSTRAINT journal_post_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'posted'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY finance.journal_post_requests FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.journals (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    journal_number text,
    status text,
    posted_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    notes text,
    reference_id text,
    total_credit numeric(14,4),
    description text,
    total_debit numeric(14,4),
    reference_number text,
    reference_type text,
    entries jsonb DEFAULT '[]'::jsonb NOT NULL,
    posted_by text,
    is_auto_generated boolean DEFAULT false NOT NULL,
    journal_type text,
    version bigint DEFAULT 1 NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    voided boolean DEFAULT false,
    is_recurring boolean DEFAULT false NOT NULL,
    recurring_frequency text,
    recurring_next_date date,
    recurring_end_date date,
    recurring_source_id text,
    recurring_period date,
    dedupe_key text,
    journal_date date DEFAULT CURRENT_DATE NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT journals_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT journals_recurring_frequency_check CHECK (((recurring_frequency IS NULL) OR (recurring_frequency = ANY (ARRAY['monthly'::text, 'quarterly'::text, 'yearly'::text]))))
);

ALTER TABLE ONLY finance.journals FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.migration_000096_invoice_metadata_state (
    singleton boolean DEFAULT true NOT NULL,
    had_payment_method boolean NOT NULL,
    had_tags boolean NOT NULL,
    CONSTRAINT migration_000096_invoice_metadata_state_singleton_check CHECK (singleton)
);

CREATE TABLE finance.payments (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    customer_id text,
    supplier_id text,
    reference_type text,
    reference_id text,
    payment_method text,
    amount numeric(19,4) DEFAULT 0 NOT NULL,
    paid_at timestamp with time zone,
    status text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    reference_number text,
    attachment_url text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    payment_type text,
    payment_number text,
    customer_name text,
    supplier_name text,
    bank_account text,
    version bigint DEFAULT 1 NOT NULL,
    currency text NOT NULL,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    direction text NOT NULL,
    exchange_rate numeric(18,8) DEFAULT 1.0,
    is_system boolean DEFAULT false,
    voided boolean DEFAULT false,
    refund_status text,
    CONSTRAINT chk_payments_refund_status CHECK (((refund_status IS NULL) OR (refund_status = ANY (ARRAY['pending'::text, 'manual'::text])))),
    CONSTRAINT chk_payments_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['pending'::text, 'completed'::text, 'failed'::text, 'refunded'::text, 'cancelled'::text, 'voided'::text])))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payments_amount_check CHECK (((amount IS NULL) OR (amount >= (0)::numeric))),
    CONSTRAINT payments_complete_date_reference_chk CHECK ((((status IS DISTINCT FROM 'completed'::text) OR (paid_at IS NOT NULL)) AND ((reference_type IS NULL) OR (btrim(reference_type) <> ''::text)) AND ((reference_id IS NULL) OR ((btrim(reference_id) <> ''::text) AND (reference_type IS NOT NULL))) AND ((lower(btrim(reference_type)) <> ALL (ARRAY['invoice'::text, 'sale'::text])) OR (reference_id IS NOT NULL)))),
    CONSTRAINT payments_direction_check CHECK ((direction = ANY (ARRAY['in'::text, 'out'::text]))),
    CONSTRAINT payments_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT payments_sale_tender_method_chk CHECK (((payment_type IS DISTINCT FROM 'sale_payment'::text) OR ((payment_method IS NOT NULL) AND (btrim(payment_method) <> ''::text) AND (lower(btrim(payment_method)) <> 'split'::text))))
);

ALTER TABLE ONLY finance.payments FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.posting_accounts (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    symbol text NOT NULL,
    account_id text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT posting_accounts_symbol_check CHECK ((btrim(symbol) <> ''::text))
);

ALTER TABLE ONLY finance.posting_accounts FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.tax_entries (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    tax_rule_id text,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    amount numeric(14,4) DEFAULT 0 NOT NULL,
    rate numeric(8,4) DEFAULT 0 NOT NULL,
    status text DEFAULT 'applied'::text NOT NULL,
    voided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    applied_at timestamp with time zone,
    void_reason text,
    CONSTRAINT chk_tax_entries_status CHECK ((status = ANY (ARRAY['applied'::text, 'voided'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tax_entries_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.tax_entries FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.tax_reports (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    report_type text NOT NULL,
    period_start timestamp with time zone NOT NULL,
    period_end timestamp with time zone NOT NULL,
    status text DEFAULT 'draft'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    report_code text,
    total_sales numeric(14,2) DEFAULT 0 NOT NULL,
    taxable_sales numeric(14,2) DEFAULT 0 NOT NULL,
    tax_collected numeric(14,2) DEFAULT 0 NOT NULL,
    total_purchases numeric(14,2) DEFAULT 0 NOT NULL,
    tax_paid numeric(14,2) DEFAULT 0 NOT NULL,
    net_tax numeric(14,2) DEFAULT 0 NOT NULL,
    CONSTRAINT chk_tax_reports_period CHECK (((period_start IS NULL) OR (period_end IS NULL) OR (period_start <= period_end))),
    CONSTRAINT chk_tax_reports_status CHECK (((status IS NULL) OR (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text])))),
    CONSTRAINT chk_tax_reports_type CHECK ((report_type = ANY (ARRAY['vat_return'::text, 'sales_tax'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tax_reports_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.tax_reports FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.tax_rules (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    code text,
    name text,
    rate numeric(19,4),
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    type text,
    is_compound boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    priority bigint,
    product_category text,
    tax_zone_id text,
    CONSTRAINT chk_tax_rules_company_requires_tenant CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tax_rules_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT tax_rules_tax_zone_owner_chk CHECK (((tax_zone_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY finance.tax_rules FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.tax_zones (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    country_code text,
    city text,
    created_by text,
    is_default boolean,
    postal_code text,
    state_code text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tax_zones_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.tax_zones FORCE ROW LEVEL SECURITY;

CREATE TABLE finance.transaction_ledgers (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    journal_id text NOT NULL,
    account_id text NOT NULL,
    debit numeric(19,4) DEFAULT 0 NOT NULL,
    credit numeric(19,4) DEFAULT 0 NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    cashier_id text,
    amount numeric(19,4),
    quantity numeric(19,4),
    notes text,
    reference_id text,
    session_id text,
    description text,
    cashier_name text,
    transaction_type text,
    reference_number text,
    reference_type text,
    register_id text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    customer_id text,
    supplier_id text,
    status text,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    transaction_date date NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT transaction_ledgers_amounts_check CHECK (((debit >= (0)::numeric) AND (credit >= (0)::numeric) AND ((debit = (0)::numeric) OR (credit = (0)::numeric)))),
    CONSTRAINT transaction_ledgers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT transaction_ledgers_session_register_chk CHECK (((session_id IS NULL) OR (register_id IS NOT NULL)))
);

ALTER TABLE ONLY finance.transaction_ledgers FORCE ROW LEVEL SECURITY;

CREATE TABLE people.attendance (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid NOT NULL,
    employee_id text NOT NULL,
    work_date date NOT NULL,
    clock_in timestamp with time zone,
    clock_out timestamp with time zone,
    status text DEFAULT 'present'::text NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    CONSTRAINT attendance_clock_order_check CHECK (((clock_in IS NULL) OR (clock_out IS NULL) OR ((clock_out > clock_in) AND ((clock_out - clock_in) <= '24:00:00'::interval)))),
    CONSTRAINT attendance_status_check CHECK ((status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text, 'half_day'::text, 'on_leave'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.attendance FORCE ROW LEVEL SECURITY;

CREATE TABLE people.benefit_enrollments (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text NOT NULL,
    benefit_plan_id text NOT NULL,
    enrollment_date date NOT NULL,
    coverage_level text DEFAULT 'employee'::text NOT NULL,
    employee_cost numeric(14,2) DEFAULT 0 NOT NULL,
    employer_cost numeric(14,2) DEFAULT 0 NOT NULL,
    end_date date,
    termination_reason text,
    CONSTRAINT benefit_enrollments_costs_check CHECK (((employee_cost >= (0)::numeric) AND (employer_cost >= (0)::numeric))),
    CONSTRAINT benefit_enrollments_coverage_level_check CHECK ((coverage_level = ANY (ARRAY['employee'::text, 'employee_spouse'::text, 'employee_children'::text, 'family'::text]))),
    CONSTRAINT benefit_enrollments_end_date_check CHECK ((((status = 'active'::text) AND (end_date IS NULL)) OR ((status = 'terminated'::text) AND (end_date IS NOT NULL) AND (end_date >= enrollment_date)))),
    CONSTRAINT benefit_enrollments_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT benefit_enrollments_status_check CHECK ((status = ANY (ARRAY['active'::text, 'terminated'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.benefit_enrollments FORCE ROW LEVEL SECURITY;

CREATE TABLE people.benefit_plans (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    plan_code text NOT NULL,
    plan_type text DEFAULT 'medical'::text NOT NULL,
    provider_name text,
    employee_cost numeric(14,2) DEFAULT 0 NOT NULL,
    employer_cost numeric(14,2) DEFAULT 0 NOT NULL,
    pre_tax boolean DEFAULT false NOT NULL,
    CONSTRAINT benefit_plans_costs_check CHECK (((employee_cost >= (0)::numeric) AND (employer_cost >= (0)::numeric))),
    CONSTRAINT benefit_plans_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT benefit_plans_plan_type_check CHECK ((plan_type = ANY (ARRAY['medical'::text, 'dental'::text, 'vision'::text, 'retirement'::text, 'life'::text, 'wellness'::text]))),
    CONSTRAINT benefit_plans_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'retired'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.benefit_plans FORCE ROW LEVEL SECURITY;

CREATE TABLE people.commission_entries (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    sale_id text,
    employee_id text,
    commission_amount numeric(14,4),
    deleted_at timestamp with time zone,
    entry_type text DEFAULT 'sale'::text NOT NULL,
    source_entry_id text,
    return_id text,
    adjustment_reason text,
    commission_rule_id text,
    commission_base numeric(14,4),
    logic_tier text,
    logic_rule_id text,
    approved_by text,
    approved_at timestamp with time zone,
    paid_by text,
    paid_at timestamp with time zone,
    payment_method text,
    payment_reference text,
    self_approval_reason text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT commission_entries_employee_owner_chk CHECK (((employee_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT commission_entries_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT commission_entries_source_not_self_chk CHECK (((source_entry_id IS NULL) OR (source_entry_id <> id))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.commission_entries FORCE ROW LEVEL SECURITY;

CREATE TABLE people.commission_rules (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    role_id text,
    sales_channel text,
    commission_type text,
    rate_percent numeric(14,4),
    effective_from date,
    CONSTRAINT commission_rules_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.commission_rules FORCE ROW LEVEL SECURITY;

CREATE TABLE people.company_holidays (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    holiday_date date NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    updated_by_id text,
    version bigint DEFAULT 1 NOT NULL,
    is_sample boolean DEFAULT false NOT NULL,
    repeats_yearly boolean DEFAULT false NOT NULL,
    CONSTRAINT company_holidays_name_check CHECK ((btrim(name) <> ''::text)),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.company_holidays FORCE ROW LEVEL SECURITY;

CREATE TABLE people.departments (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    manager_id text,
    name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    code text,
    description text,
    parent_department_id text,
    cost_center text,
    budget numeric(14,4),
    is_active boolean DEFAULT true NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT departments_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.departments FORCE ROW LEVEL SECURITY;

CREATE TABLE people.employee_salary_components (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    salary_component_id text NOT NULL,
    employee_id text NOT NULL,
    amount numeric,
    rate numeric,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    updated_by_id text,
    version bigint DEFAULT 1 NOT NULL,
    is_sample boolean DEFAULT false NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT employee_salary_components_amount_check CHECK (((amount IS NULL) OR (amount >= (0)::numeric))),
    CONSTRAINT employee_salary_components_rate_check CHECK (((rate IS NULL) OR ((rate >= (0)::numeric) AND (rate <= (100)::numeric))))
);

ALTER TABLE ONLY people.employee_salary_components FORCE ROW LEVEL SECURITY;

CREATE TABLE people.employees (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    manager_id text,
    first_name text,
    last_name text,
    email text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    is_sample boolean DEFAULT false NOT NULL,
    employee_number text,
    badge_id text,
    barcode text,
    pos_role text,
    full_name text,
    phone text,
    mobile text,
    personal_email text,
    department_id text,
    job_title text,
    hire_date date,
    termination_date date,
    probation_end_date date,
    employment_type text,
    employment_status text DEFAULT 'active'::text NOT NULL,
    work_schedule text,
    work_location text,
    salary numeric(14,4),
    salary_type text,
    bank_account_number text,
    bank_name text,
    tax_id text,
    social_security_number text,
    date_of_birth date,
    gender text,
    nationality text,
    address text,
    city text,
    state text,
    postal_code text,
    country text,
    emergency_contact_name text,
    emergency_contact_phone text,
    emergency_contact_relationship text,
    photo_url text,
    skills text[] DEFAULT '{}'::text[] NOT NULL,
    certifications text[] DEFAULT '{}'::text[] NOT NULL,
    is_system_user boolean DEFAULT false NOT NULL,
    is_tenant_admin boolean DEFAULT false NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    notes text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    pos_pin_hash text,
    hourly_rate numeric(12,4),
    last_pos_login_at timestamp with time zone,
    is_system boolean DEFAULT false,
    user_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT employees_email_normalized_chk CHECK (((email IS NULL) OR (email = lower(btrim(email))))),
    CONSTRAINT employees_employment_status_chk CHECK ((employment_status = ANY (ARRAY['active'::text, 'probation'::text, 'on_leave'::text, 'inactive'::text, 'terminated'::text, 'resigned'::text]))),
    CONSTRAINT employees_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT employees_user_tenant_required_chk CHECK (((user_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY people.employees FORCE ROW LEVEL SECURITY;

CREATE TABLE people.interview_canvas_sessions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    title text NOT NULL,
    job_application_id text,
    status text DEFAULT 'active'::text NOT NULL,
    guest_token text NOT NULL,
    guest_link_enabled boolean DEFAULT true NOT NULL,
    canvas_locked boolean DEFAULT false NOT NULL,
    canvas jsonb DEFAULT '{}'::jsonb NOT NULL,
    questions jsonb DEFAULT '[]'::jsonb NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    rubric jsonb DEFAULT '[]'::jsonb NOT NULL,
    recommendation text DEFAULT ''::text NOT NULL,
    created_by_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    guest_token_expires_at timestamp with time zone DEFAULT (now() + '7 days'::interval) NOT NULL,
    CONSTRAINT interview_canvas_sessions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.interview_canvas_sessions FORCE ROW LEVEL SECURITY;

CREATE TABLE people.job_applications (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'applied'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    job_posting_id text NOT NULL,
    candidate_name text NOT NULL,
    candidate_email text NOT NULL,
    resume_url text,
    applied_date date,
    employee_id text,
    hired_at timestamp with time zone,
    external_source text,
    external_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT job_applications_hired_link_check CHECK (((status = 'hired'::text) = ((employee_id IS NOT NULL) AND (hired_at IS NOT NULL)))),
    CONSTRAINT job_applications_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT job_applications_status_check CHECK ((status = ANY (ARRAY['applied'::text, 'screening'::text, 'interview'::text, 'offer'::text, 'hired'::text, 'rejected'::text])))
);

ALTER TABLE ONLY people.job_applications FORCE ROW LEVEL SECURITY;

CREATE TABLE people.job_postings (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    department text,
    location text,
    employment_type text,
    salary_min numeric(14,4),
    salary_max numeric(14,4),
    currency text NOT NULL,
    posted_date date,
    closing_date date,
    external_source text,
    external_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT job_postings_date_range_check CHECK (((posted_date IS NULL) OR (closing_date IS NULL) OR (posted_date <= closing_date))),
    CONSTRAINT job_postings_employment_type_check CHECK (((employment_type IS NULL) OR (employment_type = ANY (ARRAY['full_time'::text, 'part_time'::text, 'contract'::text, 'intern'::text])))),
    CONSTRAINT job_postings_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT job_postings_salary_range_check CHECK (((salary_min IS NULL) OR (salary_max IS NULL) OR (salary_min <= salary_max))),
    CONSTRAINT job_postings_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'inactive'::text])))
);

ALTER TABLE ONLY people.job_postings FORCE ROW LEVEL SECURITY;

CREATE TABLE people.leave_balance_adjustments (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    leave_balance_id text NOT NULL,
    employee_id text NOT NULL,
    leave_type_id text NOT NULL,
    year integer NOT NULL,
    days numeric(8,2) NOT NULL,
    balance_after numeric(8,2) NOT NULL,
    reason text NOT NULL,
    created_by_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT leave_balance_adjustments_balance_after_check CHECK ((balance_after >= (0)::numeric)),
    CONSTRAINT leave_balance_adjustments_days_check CHECK ((days <> (0)::numeric)),
    CONSTRAINT leave_balance_adjustments_reason_check CHECK ((btrim(reason) <> ''::text))
);

ALTER TABLE ONLY people.leave_balance_adjustments FORCE ROW LEVEL SECURITY;

CREATE TABLE people.leave_balances (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid NOT NULL,
    employee_id text NOT NULL,
    leave_type_id text NOT NULL,
    balance numeric(8,2) DEFAULT 0 NOT NULL,
    used_days numeric(8,2) DEFAULT 0 NOT NULL,
    year integer DEFAULT (EXTRACT(year FROM CURRENT_DATE))::integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT leave_balances_nonnegative_check CHECK (((balance >= (0)::numeric) AND (used_days >= (0)::numeric))),
    CONSTRAINT leave_balances_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.leave_balances FORCE ROW LEVEL SECURITY;

CREATE TABLE people.leave_requests (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid NOT NULL,
    employee_id text NOT NULL,
    leave_type_id text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    reason text,
    approved_by text,
    approved_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    rejection_reason text,
    days numeric(6,2) DEFAULT 0 NOT NULL,
    deducted_days jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT leave_requests_days_check CHECK ((days >= (0)::numeric)),
    CONSTRAINT leave_requests_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT leave_requests_period_check CHECK ((end_date >= start_date)),
    CONSTRAINT leave_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY people.leave_requests FORCE ROW LEVEL SECURITY;

CREATE TABLE people.leave_types (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    description text,
    days_per_year numeric(5,2) DEFAULT 0 NOT NULL,
    is_paid boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    accrual_method text DEFAULT 'none'::text NOT NULL,
    carry_over_max_days numeric(5,2) DEFAULT 0 NOT NULL,
    min_notice_days integer DEFAULT 0 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT leave_types_accrual_method_check CHECK ((accrual_method = ANY (ARRAY['none'::text, 'monthly'::text]))),
    CONSTRAINT leave_types_carry_over_max_days_check CHECK ((carry_over_max_days >= (0)::numeric)),
    CONSTRAINT leave_types_days_per_year_check CHECK ((days_per_year >= (0)::numeric)),
    CONSTRAINT leave_types_min_notice_days_check CHECK (((min_notice_days >= 0) AND (min_notice_days <= 365))),
    CONSTRAINT leave_types_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.leave_types FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payroll_leave_days (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    leave_request_id text,
    leave_day date NOT NULL,
    payroll_run_id text NOT NULL,
    payslip_id text NOT NULL,
    amount numeric(14,4) NOT NULL,
    status text DEFAULT 'deducted'::text NOT NULL,
    refunded_in_run_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payroll_leave_days_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT payroll_leave_days_check CHECK (((status = 'refunded'::text) = (refunded_in_run_id IS NOT NULL))),
    CONSTRAINT payroll_leave_days_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT payroll_leave_days_status_check CHECK ((status = ANY (ARRAY['deducted'::text, 'refunded'::text])))
);

ALTER TABLE ONLY people.payroll_leave_days FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payroll_liabilities (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    liability text NOT NULL,
    outstanding numeric(14,4) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payroll_liabilities_liability_check CHECK ((liability = ANY (ARRAY['income_tax'::text, 'deductions'::text, 'benefits'::text, 'employer_contributions'::text]))),
    CONSTRAINT payroll_liabilities_outstanding_check CHECK ((outstanding >= (0)::numeric))
);

ALTER TABLE ONLY people.payroll_liabilities FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payroll_remittances (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    liability text NOT NULL,
    amount numeric(14,4) NOT NULL,
    payment_date date NOT NULL,
    payment_account_id text NOT NULL,
    reference text NOT NULL,
    journal_id text,
    created_by_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payroll_remittances_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT payroll_remittances_liability_check CHECK ((liability = ANY (ARRAY['income_tax'::text, 'deductions'::text, 'benefits'::text, 'employer_contributions'::text]))),
    CONSTRAINT payroll_remittances_reference_check CHECK ((btrim(reference) <> ''::text))
);

ALTER TABLE ONLY people.payroll_remittances FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payroll_runs (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid,
    run_number text,
    period_start date,
    period_end date,
    pay_date date,
    status text DEFAULT 'processing'::text NOT NULL,
    currency text,
    total_gross numeric(16,4) DEFAULT 0 NOT NULL,
    total_deductions numeric(16,4) DEFAULT 0 NOT NULL,
    total_tax numeric(16,4) DEFAULT 0 NOT NULL,
    total_net numeric(16,4) DEFAULT 0 NOT NULL,
    employee_count integer DEFAULT 0 NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    approved_by text,
    approved_at timestamp with time zone,
    total_employer_benefits numeric DEFAULT 0 NOT NULL,
    total_employer_contributions numeric(16,4) DEFAULT 0 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payroll_runs_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT payroll_runs_status_check CHECK ((status = ANY (ARRAY['processing'::text, 'calculated'::text, 'approved'::text, 'paid'::text, 'error'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY people.payroll_runs FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payroll_tax_brackets (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    description text,
    up_to numeric(14,4),
    rate numeric(7,4) DEFAULT 0 NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    updated_by_id text,
    version bigint DEFAULT 1 NOT NULL,
    is_sample boolean DEFAULT false NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payroll_tax_brackets_rate_check CHECK (((rate >= (0)::numeric) AND (rate <= (100)::numeric))),
    CONSTRAINT payroll_tax_brackets_up_to_check CHECK (((up_to IS NULL) OR (up_to > (0)::numeric)))
);

ALTER TABLE ONLY people.payroll_tax_brackets FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payslip_lines (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    payslip_id text NOT NULL,
    line_type text NOT NULL,
    salary_component_id text,
    name text NOT NULL,
    amount numeric(14,4) NOT NULL,
    is_taxable boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payslip_lines_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT payslip_lines_line_type_check CHECK ((line_type = ANY (ARRAY['base'::text, 'unpaid_leave'::text, 'unpaid_leave_refund'::text, 'earning'::text, 'deduction'::text, 'benefit_pre_tax'::text, 'benefit_post_tax'::text, 'tax'::text, 'employer_benefit'::text, 'employer_contribution'::text]))),
    CONSTRAINT payslip_lines_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.payslip_lines FORCE ROW LEVEL SECURITY;

CREATE TABLE people.payslips (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid,
    payroll_run_id text,
    employee_id text,
    employee_name text,
    period_start date,
    period_end date,
    base_salary numeric(14,4) DEFAULT 0 NOT NULL,
    total_earnings numeric(14,4) DEFAULT 0 NOT NULL,
    total_deductions numeric(14,4) DEFAULT 0 NOT NULL,
    tax_amount numeric(14,4) DEFAULT 0 NOT NULL,
    gross_pay numeric(14,4) DEFAULT 0 NOT NULL,
    net_pay numeric(14,4) DEFAULT 0 NOT NULL,
    currency text,
    status text DEFAULT 'draft'::text NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    unpaid_leave_days numeric(8,2) DEFAULT 0 NOT NULL,
    unpaid_leave_deduction numeric(14,4) DEFAULT 0 NOT NULL,
    benefit_deduction_pre_tax numeric DEFAULT 0 NOT NULL,
    benefit_deduction_post_tax numeric DEFAULT 0 NOT NULL,
    employer_benefit_contribution numeric DEFAULT 0 NOT NULL,
    taxable_pay numeric(14,4) DEFAULT 0 NOT NULL,
    employer_contributions numeric(14,4) DEFAULT 0 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT payslips_benefit_amounts_check CHECK (((benefit_deduction_pre_tax >= (0)::numeric) AND (benefit_deduction_post_tax >= (0)::numeric) AND (employer_benefit_contribution >= (0)::numeric))),
    CONSTRAINT payslips_employer_contributions_check CHECK ((employer_contributions >= (0)::numeric)),
    CONSTRAINT payslips_net_pay_check CHECK ((net_pay = ((gross_pay - total_deductions) - tax_amount))),
    CONSTRAINT payslips_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT payslips_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'finalized'::text, 'paid'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY people.payslips FORCE ROW LEVEL SECURITY;

CREATE TABLE people.performance_goals (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text NOT NULL,
    metric text,
    target_value numeric(14,4),
    due_date date,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT performance_goals_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT performance_goals_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'completed'::text, 'cancelled'::text]))),
    CONSTRAINT performance_goals_target_value_check CHECK (((target_value IS NULL) OR (target_value >= (0)::numeric)))
);

ALTER TABLE ONLY people.performance_goals FORCE ROW LEVEL SECURITY;

CREATE TABLE people.performance_reviews (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text NOT NULL,
    reviewer_id text NOT NULL,
    review_period_start date NOT NULL,
    review_period_end date NOT NULL,
    review_date date,
    overall_score numeric(3,2),
    submitted_at timestamp with time zone,
    approved_at timestamp with time zone,
    approved_by_id text,
    acknowledged_at timestamp with time zone,
    rejection_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT performance_reviews_not_self_check CHECK ((employee_id <> reviewer_id)),
    CONSTRAINT performance_reviews_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT performance_reviews_period_check CHECK ((review_period_end >= review_period_start)),
    CONSTRAINT performance_reviews_score_check CHECK (((overall_score IS NULL) OR ((overall_score >= (1)::numeric) AND (overall_score <= (5)::numeric)))),
    CONSTRAINT performance_reviews_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text, 'acknowledged'::text]))),
    CONSTRAINT performance_reviews_submitted_score_check CHECK (((status = 'draft'::text) OR (overall_score IS NOT NULL)))
);

ALTER TABLE ONLY people.performance_reviews FORCE ROW LEVEL SECURITY;

CREATE TABLE people.projects (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    owner_id text,
    start_date timestamp with time zone,
    end_date timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    client_name text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    budget numeric(14,4) DEFAULT 0 NOT NULL,
    priority text DEFAULT 'medium'::text NOT NULL,
    progress numeric(5,2) DEFAULT 0 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT projects_budget_check CHECK ((budget >= (0)::numeric)),
    CONSTRAINT projects_dates_check CHECK (((end_date IS NULL) OR (start_date IS NULL) OR (end_date >= start_date))),
    CONSTRAINT projects_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT projects_priority_check CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))),
    CONSTRAINT projects_progress_check CHECK (((progress >= (0)::numeric) AND (progress <= (100)::numeric))),
    CONSTRAINT projects_status_check CHECK ((status = ANY (ARRAY['planning'::text, 'active'::text, 'on_hold'::text, 'completed'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY people.projects FORCE ROW LEVEL SECURITY;

CREATE TABLE people.salary_components (
    id text NOT NULL,
    company_id text NOT NULL,
    tenant_id uuid,
    name text NOT NULL,
    component_type text DEFAULT 'earning'::text NOT NULL,
    calculation_type text DEFAULT 'fixed'::text NOT NULL,
    amount numeric(14,4) DEFAULT 0 NOT NULL,
    rate numeric(9,4) DEFAULT 0 NOT NULL,
    is_taxable boolean DEFAULT true NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    applies_to text DEFAULT 'all'::text NOT NULL,
    deduct_before_tax boolean DEFAULT false NOT NULL,
    max_base numeric(14,2),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT salary_components_applies_to_check CHECK ((applies_to = ANY (ARRAY['all'::text, 'selected'::text]))),
    CONSTRAINT salary_components_component_type_check CHECK ((component_type = ANY (ARRAY['earning'::text, 'deduction'::text, 'employer_contribution'::text]))),
    CONSTRAINT salary_components_max_base_check CHECK (((max_base IS NULL) OR (max_base > (0)::numeric))),
    CONSTRAINT salary_components_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.salary_components FORCE ROW LEVEL SECURITY;

CREATE TABLE people.schedules (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    schedule_code text,
    start_date date NOT NULL,
    end_date date NOT NULL,
    timezone text NOT NULL,
    published_at timestamp with time zone,
    deleted_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT schedules_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT schedules_period_check CHECK ((end_date >= start_date)),
    CONSTRAINT schedules_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY people.schedules FORCE ROW LEVEL SECURITY;

CREATE TABLE people.shifts (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text NOT NULL,
    schedule_id text NOT NULL,
    shift_start timestamp with time zone NOT NULL,
    shift_end timestamp with time zone NOT NULL,
    role text,
    location text,
    deleted_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT shifts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT shifts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'cancelled'::text]))),
    CONSTRAINT shifts_time_order_check CHECK ((shift_end > shift_start))
);

ALTER TABLE ONLY people.shifts FORCE ROW LEVEL SECURITY;

CREATE TABLE people.time_logs (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    employee_id text,
    task_id text,
    minutes numeric(14,4),
    logged_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    user_name text,
    hours numeric(8,2),
    description text,
    log_date timestamp with time zone,
    version bigint DEFAULT 1 NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT time_logs_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY people.time_logs FORCE ROW LEVEL SECURITY;

CREATE TABLE people.timesheet_entries (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text,
    work_date date,
    clock_in timestamp with time zone,
    clock_out timestamp with time zone,
    hours numeric(8,2) DEFAULT 0 NOT NULL,
    project_id text,
    timesheet_id text NOT NULL,
    source text DEFAULT 'manual'::text NOT NULL,
    paid_in_run_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT timesheet_entries_clock_order_check CHECK (((clock_in IS NULL) OR (clock_out IS NULL) OR ((clock_out > clock_in) AND ((clock_out - clock_in) <= '24:00:00'::interval)))),
    CONSTRAINT timesheet_entries_hours_check CHECK (((hours >= (0)::numeric) AND (hours <= (24)::numeric))),
    CONSTRAINT timesheet_entries_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT timesheet_entries_source_check CHECK ((source = ANY (ARRAY['manual'::text, 'attendance'::text]))),
    CONSTRAINT timesheet_entries_status_check CHECK ((status = ANY (ARRAY['active'::text, 'voided'::text])))
);

ALTER TABLE ONLY people.timesheet_entries FORCE ROW LEVEL SECURITY;

CREATE TABLE people.timesheets (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text,
    period_end date,
    period_start date,
    submitted_at timestamp with time zone,
    rejection_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT timesheets_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT timesheets_period_check CHECK ((period_end >= period_start)),
    CONSTRAINT timesheets_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text, 'rejected'::text, 'archived'::text])))
);

ALTER TABLE ONLY people.timesheets FORCE ROW LEVEL SECURITY;

CREATE TABLE people.tip_entries (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'unpaid'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text,
    amount numeric(14,4) DEFAULT 0 NOT NULL,
    tip_date date,
    payment_method text,
    cashier_session_id text,
    currency text NOT NULL,
    sale_id text,
    paid_at timestamp with time zone,
    paid_by_id text,
    payout_id text,
    payout_method text,
    payout_journal_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tip_entries_lifecycle_contract_chk CHECK (((NULLIF(btrim(employee_id), ''::text) IS NOT NULL) AND (NULLIF(btrim(sale_id), ''::text) IS NOT NULL) AND (amount > (0)::numeric) AND (NULLIF(btrim(currency), ''::text) IS NOT NULL) AND (tip_date IS NOT NULL) AND (((status = 'paid'::text) AND (NULLIF(btrim(payout_id), ''::text) IS NOT NULL) AND (payout_method IS NOT NULL) AND ((payout_journal_id IS NULL) OR (NULLIF(btrim(payout_journal_id), ''::text) IS NOT NULL)) AND (paid_at IS NOT NULL)) OR ((status = ANY (ARRAY['unpaid'::text, 'voided'::text])) AND (payout_id IS NULL) AND (payout_method IS NULL) AND (payout_journal_id IS NULL) AND (paid_at IS NULL))))),
    CONSTRAINT tip_entries_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT tip_entries_payout_method_check CHECK (((payout_method IS NULL) OR (payout_method = ANY (ARRAY['cash'::text, 'bank'::text])))),
    CONSTRAINT tip_entries_status_check CHECK ((status = ANY (ARRAY['unpaid'::text, 'paid'::text, 'voided'::text])))
);

ALTER TABLE ONLY people.tip_entries FORCE ROW LEVEL SECURITY;

CREATE TABLE people.training_courses (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    course_code text NOT NULL,
    course_type text DEFAULT 'skills'::text NOT NULL,
    owner_employee_id text,
    duration_hours numeric(8,2),
    renewal_months integer,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT training_courses_course_type_check CHECK ((course_type = ANY (ARRAY['onboarding'::text, 'compliance'::text, 'skills'::text, 'safety'::text, 'leadership'::text]))),
    CONSTRAINT training_courses_duration_check CHECK (((duration_hours IS NULL) OR (duration_hours > (0)::numeric))),
    CONSTRAINT training_courses_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT training_courses_renewal_check CHECK (((renewal_months IS NULL) OR (renewal_months > 0))),
    CONSTRAINT training_courses_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'retired'::text])))
);

ALTER TABLE ONLY people.training_courses FORCE ROW LEVEL SECURITY;

CREATE TABLE people.training_enrollments (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'assigned'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    employee_id text NOT NULL,
    course_id text NOT NULL,
    enrolled_at date DEFAULT CURRENT_DATE NOT NULL,
    due_date date,
    completed_at date,
    score numeric(5,2),
    started_at date,
    expires_at date,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT training_enrollments_completed_check CHECK ((((status = 'completed'::text) = (completed_at IS NOT NULL)) AND ((completed_at IS NULL) OR (completed_at >= enrolled_at)))),
    CONSTRAINT training_enrollments_due_date_check CHECK (((due_date IS NULL) OR (due_date >= enrolled_at))),
    CONSTRAINT training_enrollments_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT training_enrollments_score_check CHECK (((score IS NULL) OR ((score >= (0)::numeric) AND (score <= (100)::numeric)))),
    CONSTRAINT training_enrollments_status_check CHECK ((status = ANY (ARRAY['assigned'::text, 'in_progress'::text, 'completed'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY people.training_enrollments FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.appointments (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'scheduled'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    customer_id text,
    service_id text,
    staff_id text,
    appointment_start timestamp with time zone,
    appointment_end timestamp with time zone,
    contact_phone text,
    cancellation_reason text,
    cancelled_at timestamp with time zone,
    no_show_at timestamp with time zone,
    CONSTRAINT appointments_reference_owner_chk CHECK ((((customer_id IS NULL) AND (service_id IS NULL)) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT appointments_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'scheduled'::text, 'confirmed'::text, 'completed'::text, 'cancelled'::text, 'no_show'::text]))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.appointments FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.booking_services (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    duration_minutes integer DEFAULT 30,
    price numeric(14,4) DEFAULT 0,
    capacity integer DEFAULT 1,
    category text,
    CONSTRAINT booking_services_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.booking_services FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.comments (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    linked_entity_type text,
    linked_entity_id text,
    linked_entity_name text,
    entity_type text,
    entity_id text,
    content text,
    created_by_id text,
    created_by text,
    user_name text,
    parent_id text,
    is_pinned boolean DEFAULT false NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    mentions jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_edited boolean DEFAULT false NOT NULL,
    edited_at timestamp with time zone,
    CONSTRAINT comments_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.comments FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_balance_split_log (
    customer_id text NOT NULL,
    tenant_id uuid,
    company_id text,
    account_balance_before numeric(19,4) NOT NULL,
    account_balance_after numeric(19,4) NOT NULL,
    store_credit_balance numeric(19,4) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY crm_ops.customer_balance_split_log FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_balance_split_review (
    customer_id text NOT NULL,
    tenant_id uuid,
    company_id text,
    account_balance numeric(19,4) NOT NULL,
    store_credit_issued numeric(19,4) DEFAULT 0 NOT NULL,
    store_credit_redeemed numeric(19,4) DEFAULT 0 NOT NULL,
    store_credit_deposits numeric(19,4) DEFAULT 0 NOT NULL,
    reason text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone
);

ALTER TABLE ONLY crm_ops.customer_balance_split_review FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_groups (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    description text,
    discount_percentage numeric(8,4),
    status text DEFAULT 'active'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT customer_groups_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.customer_groups FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_interactions (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    entity_type text DEFAULT 'customer'::text NOT NULL,
    entity_id text NOT NULL,
    channel text DEFAULT 'note'::text NOT NULL,
    direction text DEFAULT 'outbound'::text NOT NULL,
    subject text DEFAULT ''::text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    outcome text DEFAULT ''::text NOT NULL,
    follow_up_at timestamp with time zone,
    performed_by text DEFAULT ''::text NOT NULL,
    performed_by_name text DEFAULT ''::text NOT NULL,
    shared_with_customer boolean DEFAULT false NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    customer_target_id text GENERATED ALWAYS AS (
CASE
    WHEN (entity_type = 'customer'::text) THEN entity_id
    ELSE NULL::text
END) STORED,
    employee_target_id text GENERATED ALWAYS AS (
CASE
    WHEN (entity_type = 'employee'::text) THEN entity_id
    ELSE NULL::text
END) STORED,
    vendor_target_id text GENERATED ALWAYS AS (
CASE
    WHEN (entity_type = 'supplier'::text) THEN entity_id
    ELSE NULL::text
END) STORED,
    CONSTRAINT customer_interactions_channel_check CHECK ((channel = ANY (ARRAY['call'::text, 'email'::text, 'whatsapp'::text, 'sms'::text, 'visit'::text, 'meeting'::text, 'support'::text, 'note'::text, 'other'::text]))),
    CONSTRAINT customer_interactions_direction_check CHECK ((direction = ANY (ARRAY['inbound'::text, 'outbound'::text, 'internal'::text]))),
    CONSTRAINT customer_interactions_entity_type_check CHECK ((entity_type = ANY (ARRAY['customer'::text, 'employee'::text, 'supplier'::text])))
);

ALTER TABLE ONLY crm_ops.customer_interactions FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_segments (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    code text,
    name text,
    description text,
    icon text,
    color text,
    customer_count integer DEFAULT 0 NOT NULL,
    avg_ltv numeric(14,4),
    avg_order_frequency numeric(14,4),
    characteristics jsonb DEFAULT '[]'::jsonb NOT NULL,
    recommended_actions jsonb DEFAULT '[]'::jsonb NOT NULL,
    status text DEFAULT 'active'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone,
    deleted_at timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT customer_segments_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.customer_segments FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_subscriptions (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    subscription_number text,
    customer_id text,
    customer_name text,
    plan_id text,
    plan_name text,
    billing_cycle text DEFAULT 'monthly'::text NOT NULL,
    amount numeric(14,4) DEFAULT 0 NOT NULL,
    currency text NOT NULL,
    started_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    next_billing_date date,
    current_period_start date,
    current_period_end date,
    last_invoice_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT customer_subscriptions_billing_cycle_check CHECK ((billing_cycle = ANY (ARRAY['monthly'::text, 'quarterly'::text, 'annually'::text]))),
    CONSTRAINT customer_subscriptions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT customer_subscriptions_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'paused'::text, 'overdue'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY crm_ops.customer_subscriptions FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customer_transactions (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    customer_id text,
    reference_type text,
    reference_id text,
    amount numeric(14,4),
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    transaction_date timestamp with time zone,
    notes text,
    performed_by text,
    balance_after numeric(14,4),
    transaction_type text,
    payment_method text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT customer_transactions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.customer_transactions FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.customers (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    customer_code text,
    full_name text NOT NULL,
    phone text,
    email text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    country text,
    notes text,
    ai_segment jsonb DEFAULT '{}'::jsonb NOT NULL,
    shipping_city text,
    billing_address text,
    customer_category text,
    loyalty_points numeric(19,4) DEFAULT 0 NOT NULL,
    status text,
    customer_type text,
    account_balance numeric(19,4) DEFAULT 0 NOT NULL,
    customer_number text,
    date_of_birth timestamp with time zone,
    loyalty_tier text,
    credit_limit numeric(19,4),
    allow_credit boolean DEFAULT false NOT NULL,
    first_name text,
    last_name text,
    preferred_language text,
    mobile text,
    price_list_id text,
    total_orders integer DEFAULT 0 NOT NULL,
    total_purchases numeric(19,4) DEFAULT 0 NOT NULL,
    customer_category_other text,
    photo_url text,
    barcode text,
    job_title text,
    average_order_value numeric(14,4),
    consent_data_processing boolean DEFAULT false NOT NULL,
    disable_system_offers boolean DEFAULT false NOT NULL,
    billing_city text,
    custom_offers jsonb DEFAULT '[]'::jsonb NOT NULL,
    loyalty_joined_date timestamp with time zone,
    shipping_country text,
    whatsapp text,
    attachments text[] DEFAULT '{}'::text[] NOT NULL,
    gender text,
    ai_last_analyzed timestamp with time zone,
    other_mobile text,
    payment_terms text,
    archived boolean DEFAULT false NOT NULL,
    consent_marketing boolean DEFAULT false NOT NULL,
    ai_segment_name text,
    company text,
    address_line_2 text,
    shipping_address text,
    ai_segment_confidence numeric(8,4),
    preferred_contact_method text,
    total_points_earned numeric(14,4),
    address text,
    total_points_redeemed numeric(14,4),
    billing_country text,
    first_purchase_date timestamp with time zone,
    referral_code text,
    last_purchase_date timestamp with time zone,
    postal_code text,
    referred_by text,
    customer_group_id text,
    version bigint DEFAULT 1 NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    user_id text,
    store_credit_balance numeric(19,4) DEFAULT 0 NOT NULL,
    requested_credit_limit numeric(19,4),
    tax_id text,
    tax_exempt boolean DEFAULT false NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT customers_group_owner_chk CHECK (((customer_group_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT customers_price_list_owner_chk CHECK (((price_list_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT customers_requested_credit_limit_check CHECK (((requested_credit_limit IS NULL) OR (requested_credit_limit >= (0)::numeric))),
    CONSTRAINT customers_store_credit_balance_nonnegative CHECK ((store_credit_balance >= (0)::numeric)),
    CONSTRAINT customers_user_tenant_required_chk CHECK (((user_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.customers FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.document_versions (
    id text NOT NULL,
    document_id text,
    version_number text,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    change_summary text,
    is_auto_save boolean DEFAULT false NOT NULL,
    title text,
    created_by_name text,
    version bigint DEFAULT 1 NOT NULL,
    tenant_id uuid,
    company_id text,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT document_versions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.document_versions FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.documents (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    owner_id text,
    title text,
    status text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    content text,
    category text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    approval_status text,
    approval_history jsonb DEFAULT '[]'::jsonb NOT NULL,
    submitted_date timestamp with time zone,
    reviewed_by text,
    reviewed_by_name text,
    review_date timestamp with time zone,
    review_notes text,
    author_id text,
    author_name text,
    is_public boolean DEFAULT false NOT NULL,
    locked_by text,
    locked_at timestamp with time zone,
    lock_expires_at timestamp with time zone,
    publish_at timestamp with time zone,
    scheduled_by text,
    view_count integer DEFAULT 0 NOT NULL,
    helpful_count integer DEFAULT 0 NOT NULL,
    not_helpful_count integer DEFAULT 0 NOT NULL,
    version integer,
    last_edited_by text,
    last_edited_date timestamp with time zone,
    cover_image text,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    entity_type text,
    entity_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT documents_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.documents FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.event_sessions (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    event_id text,
    session_code text,
    speaker_id text,
    starts_at timestamp with time zone,
    ends_at timestamp with time zone,
    room text,
    capacity integer DEFAULT 0,
    deleted_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT event_sessions_event_owner_chk CHECK (((event_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY crm_ops.event_sessions FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.events (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    event_code text,
    venue text,
    starts_at timestamp with time zone,
    ends_at timestamp with time zone,
    capacity integer DEFAULT 0,
    organizer_id text,
    deleted_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    cancel_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT events_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.events FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.issued_tickets (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'issued'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    ticket_type_id text,
    event_id text,
    customer_id text,
    ticket_code text,
    issued_at timestamp with time zone,
    checked_in_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT issued_tickets_reference_owner_chk CHECK ((((ticket_type_id IS NULL) AND (event_id IS NULL) AND (customer_id IS NULL)) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT issued_tickets_status_check CHECK ((status = ANY (ARRAY['issued'::text, 'checked_in'::text, 'voided'::text]))),
    CONSTRAINT issued_tickets_type_requires_event_chk CHECK (((ticket_type_id IS NULL) OR (event_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.issued_tickets FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.kb_bookmarks (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    document_id text NOT NULL,
    list_id text DEFAULT 'favorites'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT kb_bookmarks_document_id_not_blank CHECK ((btrim(document_id) <> ''::text)),
    CONSTRAINT kb_bookmarks_list_id_length CHECK ((length(list_id) <= 128)),
    CONSTRAINT kb_bookmarks_list_id_not_blank CHECK ((btrim(list_id) <> ''::text)),
    CONSTRAINT kb_bookmarks_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.kb_bookmarks FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.members (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    customer_id text NOT NULL,
    membership_tier_id text,
    member_number text,
    joined_at timestamp with time zone,
    expires_at timestamp with time zone,
    email text,
    phone text,
    suspension_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT members_customer_lifecycle_chk CHECK (((NULLIF(btrim(customer_id), ''::text) IS NOT NULL) AND (status = ANY (ARRAY['pending'::text, 'active'::text, 'inactive'::text, 'suspended'::text])) AND ((member_number IS NULL) OR (NULLIF(btrim(member_number), ''::text) IS NOT NULL)) AND ((joined_at IS NULL) OR (expires_at IS NULL) OR (expires_at >= joined_at)))),
    CONSTRAINT members_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.members FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.membership_tiers (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text NOT NULL,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    tier_code text,
    points_required numeric(14,4) DEFAULT 0,
    discount_percent numeric(8,2) DEFAULT 0,
    benefits jsonb DEFAULT '[]'::jsonb,
    CONSTRAINT membership_tiers_catalog_chk CHECK (((NULLIF(btrim(name), ''::text) IS NOT NULL) AND (status = ANY (ARRAY['active'::text, 'inactive'::text])) AND ((points_required IS NULL) OR (points_required >= (0)::numeric)) AND ((discount_percent IS NULL) OR ((discount_percent >= (0)::numeric) AND (discount_percent <= (100)::numeric))) AND ((benefits IS NULL) OR (jsonb_typeof(benefits) = 'array'::text)))),
    CONSTRAINT membership_tiers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.membership_tiers FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.reservations (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    customer_id text,
    party_size integer DEFAULT 1,
    reservation_time timestamp with time zone,
    table_layout_id text,
    contact_phone text,
    cancellation_reason text,
    cancelled_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT reservations_reference_owner_chk CHECK ((((customer_id IS NULL) AND (table_layout_id IS NULL)) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY crm_ops.reservations FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.subscription_plans (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    name text,
    plan_code text,
    status text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    price_yearly numeric(14,4),
    display_order integer,
    description text,
    trial_days integer,
    price_monthly numeric(14,4),
    features jsonb DEFAULT '[]'::jsonb NOT NULL,
    currency text,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.subscription_plans FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.support_articles (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    slug text,
    category text,
    body text,
    published_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT support_articles_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT support_articles_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text])))
);

ALTER TABLE ONLY crm_ops.support_articles FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.support_cases (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    case_number text,
    customer_id text,
    subject text,
    priority text DEFAULT 'normal'::text,
    channel text,
    assigned_to_id text,
    opened_at timestamp with time zone,
    resolved_at timestamp with time zone,
    resolution text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT support_cases_customer_owner_chk CHECK (((customer_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT support_cases_status_check CHECK ((status = ANY (ARRAY['open'::text, 'pending'::text, 'resolved'::text, 'closed'::text])))
);

ALTER TABLE ONLY crm_ops.support_cases FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.table_layouts (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    area text,
    table_count integer DEFAULT 0,
    seat_capacity integer DEFAULT 0,
    layout_json jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT table_layouts_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.table_layouts FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.task_templates (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    name text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    description text,
    category text,
    icon text,
    title_template text,
    description_template text,
    default_priority text,
    default_status text,
    default_tags text[] DEFAULT '{}'::text[] NOT NULL,
    default_checklist jsonb DEFAULT '[]'::jsonb NOT NULL,
    estimated_hours numeric(8,2),
    is_active boolean DEFAULT true NOT NULL,
    usage_count integer DEFAULT 0 NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY crm_ops.task_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.tasks (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    assignee_id text,
    template_id text,
    title text,
    status text,
    due_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    priority text,
    progress numeric(8,2) DEFAULT 0 NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    checklist jsonb DEFAULT '[]'::jsonb NOT NULL,
    dependencies text[] DEFAULT '{}'::text[] NOT NULL,
    attachments text[] DEFAULT '{}'::text[] NOT NULL,
    parent_task_id text,
    description text,
    assigned_to text,
    assigned_to_name text,
    assigned_by text,
    assigned_by_name text,
    completed_date timestamp with time zone,
    linked_entity_type text,
    linked_entity_id text,
    linked_entity_name text,
    watchers text[] DEFAULT '{}'::text[] NOT NULL,
    watcher_names text[] DEFAULT '{}'::text[] NOT NULL,
    estimated_hours numeric(8,2),
    actual_hours numeric(8,2),
    is_recurring boolean DEFAULT false NOT NULL,
    recurrence_pattern text,
    recurrence_interval integer,
    next_recurrence_date timestamp with time zone,
    archived boolean DEFAULT false NOT NULL,
    severity text,
    version bigint DEFAULT 1 NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tasks_not_own_parent_chk CHECK (((parent_task_id IS NULL) OR (parent_task_id <> id))),
    CONSTRAINT tasks_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT tasks_severity_check CHECK (((severity IS NULL) OR (severity = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text]))))
);

ALTER TABLE ONLY crm_ops.tasks FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.ticket_comments (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    ticket_id text,
    author_id text,
    body text,
    internal boolean DEFAULT false,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT ticket_comments_ticket_owner_chk CHECK (((ticket_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY crm_ops.ticket_comments FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.ticket_types (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    event_id text,
    price numeric DEFAULT 0,
    currency text,
    quantity_available integer DEFAULT 0,
    sales_start timestamp with time zone,
    sales_end timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT ticket_types_event_owner_chk CHECK (((event_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))))
);

ALTER TABLE ONLY crm_ops.ticket_types FORCE ROW LEVEL SECURITY;

CREATE TABLE crm_ops.tickets (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    ticket_number text,
    customer_id text,
    subject text,
    priority text DEFAULT 'normal'::text,
    channel text,
    assigned_to_id text,
    opened_at timestamp with time zone,
    resolved_at timestamp with time zone,
    resolution text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT tickets_customer_owner_chk CHECK (((customer_id IS NULL) OR ((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))),
    CONSTRAINT tickets_status_check CHECK ((status = ANY (ARRAY['open'::text, 'pending'::text, 'resolved'::text, 'closed'::text])))
);

ALTER TABLE ONLY crm_ops.tickets FORCE ROW LEVEL SECURITY;

CREATE TABLE analytics.dashboard_definitions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    dashboard_key text NOT NULL,
    label text NOT NULL,
    scope text DEFAULT 'tenant'::text NOT NULL,
    role_id text,
    user_id text,
    is_default boolean DEFAULT false NOT NULL,
    created_by text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT dashboard_definitions_scope_check CHECK ((scope = ANY (ARRAY['tenant'::text, 'role'::text, 'user'::text])))
);

ALTER TABLE ONLY analytics.dashboard_definitions FORCE ROW LEVEL SECURITY;

CREATE TABLE analytics.dashboard_widget_instances (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text,
    dashboard_definition_id text,
    dashboard_key text NOT NULL,
    widget_type_key text NOT NULL,
    title text NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    default_size text DEFAULT 'md'::text,
    default_height text,
    is_visible_default boolean DEFAULT false NOT NULL,
    drill_down jsonb,
    source text DEFAULT 'tenant'::text NOT NULL,
    created_by text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT dashboard_widget_instances_source_check CHECK ((source = ANY (ARRAY['tenant'::text, 'system'::text]))),
    CONSTRAINT dashboard_widget_instances_tenant_scope_chk CHECK ((tenant_id IS NOT NULL))
);

ALTER TABLE ONLY analytics.dashboard_widget_instances FORCE ROW LEVEL SECURITY;

CREATE TABLE analytics.dashboards (
    id text NOT NULL,
    company_id text,
    tenant_id uuid,
    name text,
    description text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by_id text,
    updated_by_id text,
    archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by_id text,
    voided boolean DEFAULT false,
    voided_at timestamp with time zone,
    voided_by_id text,
    void_reason text,
    dashboard_key text,
    visibility text DEFAULT 'private'::text,
    layout_type text DEFAULT 'grid'::text,
    owner_id text,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT dashboards_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY analytics.dashboards FORCE ROW LEVEL SECURITY;

CREATE TABLE analytics.import_file_metrics (
    id bigint NOT NULL,
    source_file text NOT NULL,
    table_name text NOT NULL,
    rows_read integer DEFAULT 0 NOT NULL,
    rows_inserted integer DEFAULT 0 NOT NULL,
    rows_failed integer DEFAULT 0 NOT NULL,
    status text NOT NULL,
    error_message text,
    started_at timestamp with time zone NOT NULL,
    completed_at timestamp with time zone DEFAULT now() NOT NULL,
    tenant_id uuid,
    company_id text,
    deleted_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY analytics.import_file_metrics FORCE ROW LEVEL SECURITY;

CREATE TABLE analytics.import_histories (
    id text NOT NULL,
    tenant_id uuid,
    company_id text,
    import_type text,
    status text,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    entity_label text,
    import_date timestamp with time zone,
    total_records integer,
    successful_records integer,
    failed_records integer,
    processed_records integer,
    progress_percentage numeric(8,2),
    error_log text,
    file_name text,
    imported_by text,
    current_batch integer,
    total_batches integer,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT import_histories_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY analytics.import_histories FORCE ROW LEVEL SECURITY;

CREATE TABLE analytics.import_rejections (
    id bigint NOT NULL,
    source_file text NOT NULL,
    table_name text NOT NULL,
    reason text NOT NULL,
    row_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tenant_id uuid,
    company_id text,
    deleted_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY analytics.import_rejections FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.ai_tenant_quotas (
    tenant_id uuid NOT NULL,
    monthly_call_limit integer,
    monthly_token_limit bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_tenant_quotas_monthly_call_limit_check CHECK (((monthly_call_limit IS NULL) OR (monthly_call_limit >= 0))),
    CONSTRAINT ai_tenant_quotas_monthly_token_limit_check CHECK (((monthly_token_limit IS NULL) OR (monthly_token_limit >= 0)))
);

ALTER TABLE ONLY automation.ai_tenant_quotas FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.ai_usage_monthly (
    tenant_id uuid NOT NULL,
    period date NOT NULL,
    calls integer DEFAULT 0 NOT NULL,
    tokens bigint DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY automation.ai_usage_monthly FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.decision_tables (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    logic_key text NOT NULL,
    name text,
    description text,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    published_revision_id text,
    draft_status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    source_template_id text,
    source_template_scope text,
    source_template_version integer,
    customized_at timestamp with time zone,
    is_sample boolean DEFAULT false NOT NULL,
    version bigint DEFAULT 1 NOT NULL
);

ALTER TABLE ONLY automation.decision_tables FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.logic_bundle_templates (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    logic_key text NOT NULL,
    name text NOT NULL,
    description text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.logic_bundle_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.logic_executions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    logic_key text NOT NULL,
    workflow_id text,
    decision_table_id text,
    status text NOT NULL,
    input jsonb DEFAULT '{}'::jsonb NOT NULL,
    output jsonb,
    error text,
    trace jsonb,
    duration_ms integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY automation.logic_executions FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.logic_marketplace_templates (
    id text NOT NULL,
    logic_key text NOT NULL,
    name text NOT NULL,
    description text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    author_name text,
    source_tenant_id text,
    source_company_id text,
    published_by_id text,
    visibility text DEFAULT 'public'::text NOT NULL,
    install_count integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

CREATE TABLE automation.logic_process_runs (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    logic_key text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    idempotency_key text,
    input jsonb DEFAULT '{}'::jsonb NOT NULL,
    output jsonb,
    error text,
    trace jsonb,
    wait_node_id text,
    wait_signal_name text,
    step_index integer DEFAULT 0 NOT NULL,
    node_outputs jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_at timestamp with time zone,
    started_by text,
    pinned jsonb,
    wait_deadline timestamp with time zone,
    CONSTRAINT logic_process_runs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'waiting'::text, 'success'::text, 'error'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY automation.logic_process_runs FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.platform_logic_templates (
    id text NOT NULL,
    logic_key text NOT NULL,
    variant_key text,
    name text NOT NULL,
    description text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    representation text DEFAULT 'table'::text NOT NULL,
    table_content jsonb DEFAULT '{}'::jsonb NOT NULL,
    graph_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    input_schema jsonb,
    output_schema jsonb,
    version integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    published_revision_id text,
    draft_status text DEFAULT 'published'::text NOT NULL
);

CREATE TABLE automation.platform_workflow_templates (
    id text NOT NULL,
    template_key text NOT NULL,
    name text NOT NULL,
    description text,
    icon text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    trigger text,
    category text,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    published_revision_id text,
    draft_status text DEFAULT 'published'::text NOT NULL
);

CREATE TABLE automation.plugin_webhook_dead_letters (
    id text NOT NULL,
    plugin_id text NOT NULL,
    event_type text NOT NULL,
    tenant_id uuid NOT NULL,
    trace_id text DEFAULT ''::text NOT NULL,
    payload_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    failure_reason text DEFAULT ''::text NOT NULL,
    failed_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY automation.plugin_webhook_dead_letters FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.serverless_functions (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    company_id character varying,
    name character varying NOT NULL,
    description text,
    script_body text NOT NULL,
    active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    content_hash character varying(64),
    CONSTRAINT serverless_functions_tenant_only_chk CHECK ((company_id IS NULL))
);

ALTER TABLE ONLY automation.serverless_functions FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.template_partials (
    id text DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name character varying(100) NOT NULL,
    content text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.template_partials FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.templates (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    content text NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by_id text,
    created_by text,
    is_sample boolean DEFAULT false NOT NULL,
    category text NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    archived_by_id text,
    archive_reason text,
    is_system boolean DEFAULT false,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL))),
    CONSTRAINT templates_category_check CHECK ((category = ANY (ARRAY['invoice'::text, 'quotation'::text, 'sales_order'::text, 'purchase_order'::text])))
);

ALTER TABLE ONLY automation.templates FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.tenant_logic_templates (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    logic_key text NOT NULL,
    variant_key text,
    name text NOT NULL,
    description text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    representation text DEFAULT 'table'::text NOT NULL,
    table_content jsonb DEFAULT '{}'::jsonb NOT NULL,
    graph_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    input_schema jsonb,
    output_schema jsonb,
    source_platform_template_id text,
    source_platform_version integer,
    version integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    published_revision_id text,
    draft_status text DEFAULT 'published'::text NOT NULL
);

ALTER TABLE ONLY automation.tenant_logic_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.tenant_workflow_templates (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    template_key text NOT NULL,
    name text NOT NULL,
    description text,
    icon text,
    tags jsonb DEFAULT '[]'::jsonb NOT NULL,
    trigger text,
    category text,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    source_platform_template_id text,
    source_platform_version integer,
    version integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    published_revision_id text,
    draft_status text DEFAULT 'published'::text NOT NULL
);

ALTER TABLE ONLY automation.tenant_workflow_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.webhook_delivery_queue (
    id character varying(50) NOT NULL,
    webhook_id character varying(50) NOT NULL,
    tenant_id uuid NOT NULL,
    event character varying(255) NOT NULL,
    url text NOT NULL,
    secret text NOT NULL,
    payload jsonb NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    status character varying(50) DEFAULT 'pending'::character varying NOT NULL,
    next_retry_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    max_retries integer DEFAULT 4 NOT NULL,
    company_id character varying(50),
    CONSTRAINT webhook_delivery_queue_company_owner_chk CHECK ((company_id IS NOT NULL)),
    CONSTRAINT webhook_delivery_queue_max_retries_check CHECK (((max_retries >= 1) AND (max_retries <= 4)))
);

ALTER TABLE ONLY automation.webhook_delivery_queue FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.webhook_logs (
    id character varying(50) NOT NULL,
    webhook_id character varying(50) NOT NULL,
    tenant_id uuid NOT NULL,
    event character varying(255) NOT NULL,
    url text NOT NULL,
    status_code integer NOT NULL,
    success boolean NOT NULL,
    attempt integer NOT NULL,
    error_message text NOT NULL,
    duration_ms bigint NOT NULL,
    dead_letter boolean DEFAULT false NOT NULL,
    payload_snapshot jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    company_id character varying(50),
    CONSTRAINT webhook_logs_company_owner_chk CHECK ((company_id IS NOT NULL))
);

ALTER TABLE ONLY automation.webhook_logs FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.webhooks (
    id character varying(50) NOT NULL,
    tenant_id uuid NOT NULL,
    company_id character varying(50) NOT NULL,
    url text NOT NULL,
    secret text NOT NULL,
    events jsonb NOT NULL,
    status character varying(50) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    max_retries integer DEFAULT 4 NOT NULL,
    CONSTRAINT webhooks_max_retries_check CHECK (((max_retries >= 1) AND (max_retries <= 4)))
);

ALTER TABLE ONLY automation.webhooks FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_bot_triggers (
    workflow_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    bot_id text,
    provider text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workflow_bot_triggers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_bot_triggers FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_bots (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    provider text NOT NULL,
    encrypted_token text NOT NULL,
    token_last_four text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    encrypted_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_bots FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_collaborators (
    id text NOT NULL,
    workflow_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    user_id text NOT NULL,
    email text,
    role text NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY automation.workflow_collaborators FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_credential_types (
    name text NOT NULL,
    display_name text NOT NULL,
    properties jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

CREATE TABLE automation.workflow_credentials (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    type text NOT NULL,
    data text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_credentials FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_databases (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_databases FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_dataset_items (
    id text NOT NULL,
    dataset_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    title text,
    content text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    search_vector tsvector GENERATED ALWAYS AS ((setweight(to_tsvector('english'::regconfig, COALESCE(title, ''::text)), 'A'::"char") || setweight(to_tsvector('english'::regconfig, COALESCE(content, ''::text)), 'B'::"char"))) STORED,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_dataset_items FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_datasets (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_datasets FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_email_triggers (
    workflow_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    email_id text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workflow_email_triggers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_email_triggers FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_emails (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    handle text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_emails FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_endpoint_triggers (
    workflow_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    endpoint_id text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workflow_endpoint_triggers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_endpoint_triggers FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_endpoints (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    mode text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_endpoints FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_execution_data (
    execution_id text NOT NULL,
    data text NOT NULL,
    workflow_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    workflow_version_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE automation.workflow_executions (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    workflow_id text NOT NULL,
    status text NOT NULL,
    error text,
    definition_hash text,
    runtime_version text,
    usage integer DEFAULT 0 NOT NULL,
    started_at timestamp with time zone,
    ended_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    mode text DEFAULT 'manual'::text NOT NULL,
    retry_of text,
    deduplication_key text,
    input_params jsonb,
    entity_type text,
    entity_id text,
    CONSTRAINT workflow_executions_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_executions FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_feedback (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    execution_id text NOT NULL,
    criterion_id text NOT NULL,
    workflow_id text,
    user_id text,
    sentiment text NOT NULL,
    comment text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT workflow_feedback_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL))),
    CONSTRAINT workflow_feedback_workflow_required_chk CHECK (((workflow_id IS NOT NULL) AND (btrim(workflow_id) <> ''::text)))
);

ALTER TABLE ONLY automation.workflow_feedback FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_feedback_criteria (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    workflow_id text NOT NULL,
    question text NOT NULL,
    description text,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT workflow_feedback_criteria_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_feedback_criteria FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_integrations (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    provider text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    encrypted_token text NOT NULL,
    encrypted_refresh_token text,
    token_expires_at timestamp with time zone,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_integrations FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_queues (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_queues FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_run_waits (
    execution_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    node_id text NOT NULL,
    approval_id text,
    resume_at timestamp with time zone,
    result jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY automation.workflow_run_waits FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_scheduled_triggers (
    workflow_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    schedule_expression text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    last_fired_at timestamp with time zone,
    CONSTRAINT workflow_scheduled_triggers_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_scheduled_triggers FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_schemas (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    fields jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_schemas FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_secrets (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    encrypted_value text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_secrets FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_shares (
    id text NOT NULL,
    workflow_id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    visibility text DEFAULT 'private'::text NOT NULL,
    link_enabled boolean DEFAULT false NOT NULL,
    link_token text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    link_expires_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_shares FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_tags (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT company_tenant_pair_chk CHECK (((company_id IS NULL) OR (tenant_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflow_tags FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflow_templates (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text,
    description text,
    icon text,
    tags jsonb DEFAULT '[]'::jsonb,
    trigger text,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);

ALTER TABLE ONLY automation.workflow_templates FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflows (
    id text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text,
    description text,
    trigger text DEFAULT 'manual'::text NOT NULL,
    runtime text,
    enabled boolean DEFAULT true NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    published_revision_id text,
    draft_status text DEFAULT 'draft'::text NOT NULL,
    kind text DEFAULT 'automation'::text NOT NULL,
    logic_key text,
    logic_status text DEFAULT 'draft'::text NOT NULL,
    input_schema jsonb DEFAULT '{}'::jsonb NOT NULL,
    output_schema jsonb DEFAULT '{}'::jsonb NOT NULL,
    source_platform_template_id text,
    source_tenant_template_id text,
    source_template_version integer,
    template_key text,
    created_by text NOT NULL,
    data_tags jsonb GENERATED ALWAYS AS (
CASE
    WHEN (jsonb_typeof((data -> 'tags'::text)) = 'array'::text) THEN (data -> 'tags'::text)
    ELSE '[]'::jsonb
END) STORED,
    data_status text GENERATED ALWAYS AS (COALESCE((data ->> 'status'::text), ''::text)) STORED,
    data_representation text GENERATED ALWAYS AS (COALESCE((data ->> 'representation'::text), ''::text)) STORED,
    data_updated_by text GENERATED ALWAYS AS (COALESCE((data ->> 'updatedBy'::text), ''::text)) STORED,
    CONSTRAINT workflows_created_by_not_blank CHECK ((created_by <> ''::text)),
    CONSTRAINT workflows_owner_scope_chk CHECK (((tenant_id IS NOT NULL) AND (company_id IS NOT NULL)))
);

ALTER TABLE ONLY automation.workflows FORCE ROW LEVEL SECURITY;

CREATE TABLE automation.workflows_tags_mapping (
    workflow_id text NOT NULL,
    tag_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE analytics.import_file_metrics_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE analytics.import_rejections_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE analytics.import_file_metrics_id_seq OWNED BY analytics.import_file_metrics.id;

ALTER SEQUENCE analytics.import_rejections_id_seq OWNED BY analytics.import_rejections.id;

ALTER TABLE ONLY analytics.import_file_metrics ALTER COLUMN id SET DEFAULT nextval('analytics.import_file_metrics_id_seq'::regclass);

ALTER TABLE ONLY analytics.import_rejections ALTER COLUMN id SET DEFAULT nextval('analytics.import_rejections_id_seq'::regclass);

ALTER TABLE ONLY kernel.approval_chains
    ADD CONSTRAINT approval_chains_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.approval_token_nonces
    ADD CONSTRAINT approval_token_nonces_pkey PRIMARY KEY (nonce);

ALTER TABLE ONLY kernel.approval_workflows
    ADD CONSTRAINT approval_workflows_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.auth_tokens
    ADD CONSTRAINT auth_tokens_pkey PRIMARY KEY (token_hash);

ALTER TABLE ONLY kernel.auth_totp_used_steps
    ADD CONSTRAINT auth_totp_used_steps_pkey PRIMARY KEY (user_id, step);

ALTER TABLE ONLY kernel.code_revisions
    ADD CONSTRAINT code_revisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.code_revisions
    ADD CONSTRAINT code_revisions_tenant_id_company_id_resource_type_resource__key UNIQUE (tenant_id, company_id, resource_type, resource_id, revision_number);

ALTER TABLE ONLY kernel.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.company_api_keys
    ADD CONSTRAINT company_api_keys_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.company_invitations
    ADD CONSTRAINT company_invitations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.company_invitations
    ADD CONSTRAINT company_invitations_token_hash_key UNIQUE (token_hash);

ALTER TABLE ONLY kernel.company_settings
    ADD CONSTRAINT company_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.document_locks
    ADD CONSTRAINT document_locks_pkey PRIMARY KEY (tenant_id, document_type, document_id);

ALTER TABLE ONLY kernel.document_sequences
    ADD CONSTRAINT document_sequences_pkey PRIMARY KEY (tenant_id, company_id, series);

ALTER TABLE ONLY kernel.entity_revisions
    ADD CONSTRAINT entity_revisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.event_outbox
    ADD CONSTRAINT event_outbox_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.event_outbox
    ADD CONSTRAINT event_outbox_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE ONLY kernel.event_outbox_dead
    ADD CONSTRAINT event_outbox_dead_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.event_outbox_dead
    ADD CONSTRAINT event_outbox_dead_source_id_key UNIQUE (source_id);

ALTER TABLE ONLY kernel.event_outbox_deliveries
    ADD CONSTRAINT event_outbox_deliveries_pkey PRIMARY KEY (outbox_id, subscriber);

ALTER TABLE ONLY kernel.idempotency_records
    ADD CONSTRAINT idempotency_records_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.modules
    ADD CONSTRAINT modules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.platform_announcements
    ADD CONSTRAINT platform_announcements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.platform_demo_requests
    ADD CONSTRAINT platform_demo_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.platform_feature_flag_bundles
    ADD CONSTRAINT platform_feature_flag_bundles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.platform_plans
    ADD CONSTRAINT platform_plans_pkey PRIMARY KEY (code);

ALTER TABLE ONLY kernel.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.role_permissions
    ADD CONSTRAINT role_permissions_role_id_resource_action_key UNIQUE (role_id, resource, action);

ALTER TABLE ONLY kernel.role_templates
    ADD CONSTRAINT role_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.stripe_customers
    ADD CONSTRAINT stripe_customers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.stripe_customers
    ADD CONSTRAINT uq_stripe_customers_tenant UNIQUE (tenant_id);

ALTER TABLE ONLY kernel.stripe_invoices
    ADD CONSTRAINT stripe_invoices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.stripe_payment_methods
    ADD CONSTRAINT stripe_payment_methods_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.stripe_subscriptions
    ADD CONSTRAINT stripe_subscriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.system_settings
    ADD CONSTRAINT system_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.tenant_erp_security
    ADD CONSTRAINT tenant_erp_security_pkey PRIMARY KEY (tenant_id);

ALTER TABLE ONLY kernel.tenant_modules
    ADD CONSTRAINT tenant_modules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.tenant_plugin_settings
    ADD CONSTRAINT tenant_plugin_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.tenant_plugin_settings
    ADD CONSTRAINT tenant_plugin_settings_tenant_id_plugin_id_key UNIQUE (tenant_id, plugin_id);

ALTER TABLE ONLY kernel.tenant_settings
    ADD CONSTRAINT tenant_settings_pkey PRIMARY KEY (tenant_id);

ALTER TABLE ONLY kernel.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.user_preferences
    ADD CONSTRAINT user_preferences_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.user_preferences
    ADD CONSTRAINT user_preferences_tenant_id_user_id_key UNIQUE (tenant_id, user_id);

ALTER TABLE ONLY kernel.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.user_sessions
    ADD CONSTRAINT user_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT b2b_contracts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.b2b_tiers
    ADD CONSTRAINT b2b_tiers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.brands
    ADD CONSTRAINT brands_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.cash_transaction_reasons
    ADD CONSTRAINT cash_transaction_reasons_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.coupons
    ADD CONSTRAINT coupons_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT gift_card_pins_pkey PRIMARY KEY (gift_card_id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.gift_cards
    ADD CONSTRAINT gift_cards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT loyalty_ledgers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.loyalty_programs
    ADD CONSTRAINT loyalty_programs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.loyalty_rewards
    ADD CONSTRAINT loyalty_rewards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.migration_000093_coupon_discount_type_backup
    ADD CONSTRAINT migration_000093_coupon_discount_type_backup_pkey PRIMARY KEY (coupon_id);

ALTER TABLE ONLY commerce.migration_000094_promotion_rows_backup
    ADD CONSTRAINT migration_000094_promotion_rows_backup_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.migration_000094_promotion_schema_state
    ADD CONSTRAINT migration_000094_promotion_schema_state_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY commerce.migration_000097_pricing_graph_backup
    ADD CONSTRAINT migration_000097_pricing_graph_backup_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.noor_product_thumbnail_backups
    ADD CONSTRAINT noor_product_thumbnail_backups_pkey PRIMARY KEY (product_id);

ALTER TABLE ONLY commerce.packages
    ADD CONSTRAINT packages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.pos_audit_log
    ADD CONSTRAINT pos_audit_log_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.pos_currency_relabel_000342
    ADD CONSTRAINT pos_currency_relabel_000342_pkey PRIMARY KEY (table_name, row_id);

ALTER TABLE ONLY commerce.pos_devices
    ADD CONSTRAINT pos_devices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.pos_tenant_security
    ADD CONSTRAINT pos_tenant_security_pkey PRIMARY KEY (tenant_id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.pos_user_activity
    ADD CONSTRAINT pos_user_activity_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT price_histories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.price_lists
    ADD CONSTRAINT price_lists_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.product_attributes
    ADD CONSTRAINT product_attributes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.product_barcodes
    ADD CONSTRAINT product_barcodes_pkey PRIMARY KEY (tenant_id, company_id, barcode);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.promotions
    ADD CONSTRAINT promotions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT quotations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.receipt_templates
    ADD CONSTRAINT receipt_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT registers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.rma_items
    ADD CONSTRAINT rma_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.rma_requests
    ADD CONSTRAINT rma_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.sale_promotion_claims
    ADD CONSTRAINT sale_promotion_claims_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_tip_cashier_scope_key UNIQUE (tenant_id, company_id, id, cashier_id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_tip_session_scope_key UNIQUE (tenant_id, company_id, id, session_id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_pkey PRIMARY KEY (id);

ALTER TABLE ONLY commerce.unit_of_measures
    ADD CONSTRAINT unit_of_measures_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.batches
    ADD CONSTRAINT batches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.invoice_stock_documents
    ADD CONSTRAINT invoice_stock_documents_key UNIQUE (tenant_id, company_id, document_kind, document_id);

ALTER TABLE ONLY supply.invoice_stock_documents
    ADD CONSTRAINT invoice_stock_documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.landed_costs
    ADD CONSTRAINT landed_costs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.rfqs
    ADD CONSTRAINT rfqs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_counts
    ADD CONSTRAINT stock_counts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.vendor_contracts
    ADD CONSTRAINT vendor_contracts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT vendor_quotations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.vendors
    ADD CONSTRAINT vendors_pkey PRIMARY KEY (id);

ALTER TABLE ONLY supply.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.asset_categories
    ADD CONSTRAINT asset_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.budgets
    ADD CONSTRAINT budgets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.cost_centers
    ADD CONSTRAINT cost_centers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.currencies
    ADD CONSTRAINT currencies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.depreciation_entries
    ADD CONSTRAINT depreciation_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.depreciation_schedules
    ADD CONSTRAINT depreciation_schedules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.exchange_rates
    ADD CONSTRAINT exchange_rates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.fiscal_periods
    ADD CONSTRAINT fiscal_periods_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.fixed_assets
    ADD CONSTRAINT fixed_assets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.invoice_allocations
    ADD CONSTRAINT invoice_allocations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.journal_post_requests
    ADD CONSTRAINT journal_post_requests_key UNIQUE (tenant_id, company_id, dedupe_key);

ALTER TABLE ONLY finance.journal_post_requests
    ADD CONSTRAINT journal_post_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.journals
    ADD CONSTRAINT journals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.migration_000096_invoice_metadata_state
    ADD CONSTRAINT migration_000096_invoice_metadata_state_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT posting_accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT posting_accounts_tenant_id_company_id_symbol_key UNIQUE (tenant_id, company_id, symbol);

ALTER TABLE ONLY finance.tax_entries
    ADD CONSTRAINT tax_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.tax_reports
    ADD CONSTRAINT tax_reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.tax_rules
    ADD CONSTRAINT tax_rules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.tax_zones
    ADD CONSTRAINT tax_zones_pkey PRIMARY KEY (id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT attendance_employee_id_work_date_key UNIQUE (employee_id, work_date);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT attendance_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.benefit_plans
    ADD CONSTRAINT benefit_plans_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.commission_rules
    ADD CONSTRAINT commission_rules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.company_holidays
    ADD CONSTRAINT company_holidays_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT departments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE ONLY people.interview_canvas_sessions
    ADD CONSTRAINT interview_canvas_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.job_postings
    ADD CONSTRAINT job_postings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_employee_no_overlap EXCLUDE USING gist (employee_id WITH =, daterange(start_date, end_date, '[]'::text) WITH &&) WHERE (((status = ANY (ARRAY['pending'::text, 'approved'::text])) AND (deleted_at IS NULL)));

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.leave_types
    ADD CONSTRAINT leave_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payroll_liabilities
    ADD CONSTRAINT payroll_liabilities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payroll_liabilities
    ADD CONSTRAINT payroll_liabilities_tenant_id_company_id_liability_key UNIQUE (tenant_id, company_id, liability);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT payroll_remittances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payroll_runs
    ADD CONSTRAINT payroll_runs_no_overlap EXCLUDE USING gist (tenant_id WITH =, company_id WITH =, daterange(period_start, period_end, '[]'::text) WITH &&) WHERE (((status <> ALL (ARRAY['cancelled'::text, 'error'::text])) AND (deleted_at IS NULL)));

ALTER TABLE ONLY people.payroll_runs
    ADD CONSTRAINT payroll_runs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payroll_tax_brackets
    ADD CONSTRAINT payroll_tax_brackets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT payslip_lines_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT payslips_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.performance_goals
    ADD CONSTRAINT performance_goals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.salary_components
    ADD CONSTRAINT salary_components_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.schedules
    ADD CONSTRAINT schedules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_employee_no_overlap EXCLUDE USING gist (employee_id WITH =, tstzrange(shift_start, shift_end, '[)'::text) WITH &&) WHERE ((status <> 'cancelled'::text));

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.timesheets
    ADD CONSTRAINT timesheets_employee_no_overlap EXCLUDE USING gist (employee_id WITH =, daterange(period_start, period_end, '[]'::text) WITH &&) WHERE (((period_start IS NOT NULL) AND (period_end IS NOT NULL) AND (status <> 'archived'::text) AND (archived IS NOT TRUE) AND (voided IS NOT TRUE)));

ALTER TABLE ONLY people.timesheets
    ADD CONSTRAINT timesheets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.training_courses
    ADD CONSTRAINT training_courses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.appointments
    ADD CONSTRAINT appointments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.booking_services
    ADD CONSTRAINT booking_services_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.comments
    ADD CONSTRAINT comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customer_balance_split_log
    ADD CONSTRAINT customer_balance_split_log_pkey PRIMARY KEY (customer_id);

ALTER TABLE ONLY crm_ops.customer_balance_split_review
    ADD CONSTRAINT customer_balance_split_review_pkey PRIMARY KEY (customer_id);

ALTER TABLE ONLY crm_ops.customer_groups
    ADD CONSTRAINT customer_groups_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customer_interactions
    ADD CONSTRAINT customer_interactions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customer_segments
    ADD CONSTRAINT customer_segments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customer_transactions
    ADD CONSTRAINT customer_transactions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE ONLY crm_ops.document_versions
    ADD CONSTRAINT document_versions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.event_sessions
    ADD CONSTRAINT event_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT issued_tickets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.kb_bookmarks
    ADD CONSTRAINT kb_bookmarks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.membership_tiers
    ADD CONSTRAINT membership_tiers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.reservations
    ADD CONSTRAINT reservations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.subscription_plans
    ADD CONSTRAINT subscription_plans_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.support_articles
    ADD CONSTRAINT support_articles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.support_cases
    ADD CONSTRAINT support_cases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.table_layouts
    ADD CONSTRAINT table_layouts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.task_templates
    ADD CONSTRAINT task_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.ticket_comments
    ADD CONSTRAINT ticket_comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.ticket_types
    ADD CONSTRAINT ticket_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY crm_ops.tickets
    ADD CONSTRAINT tickets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY analytics.dashboard_definitions
    ADD CONSTRAINT dashboard_definitions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY analytics.dashboard_widget_instances
    ADD CONSTRAINT dashboard_widget_instances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY analytics.dashboards
    ADD CONSTRAINT dashboards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY analytics.import_file_metrics
    ADD CONSTRAINT import_file_metrics_pkey PRIMARY KEY (id);

ALTER TABLE ONLY analytics.import_histories
    ADD CONSTRAINT import_histories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY analytics.import_rejections
    ADD CONSTRAINT import_rejections_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.ai_tenant_quotas
    ADD CONSTRAINT ai_tenant_quotas_pkey PRIMARY KEY (tenant_id);

ALTER TABLE ONLY automation.ai_usage_monthly
    ADD CONSTRAINT ai_usage_monthly_pkey PRIMARY KEY (tenant_id, period);

ALTER TABLE ONLY automation.decision_tables
    ADD CONSTRAINT decision_tables_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.logic_bundle_templates
    ADD CONSTRAINT logic_bundle_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.logic_executions
    ADD CONSTRAINT logic_executions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.logic_marketplace_templates
    ADD CONSTRAINT logic_marketplace_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.logic_process_runs
    ADD CONSTRAINT logic_process_runs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.platform_logic_templates
    ADD CONSTRAINT platform_logic_templates_logic_key_variant_key_key UNIQUE (logic_key, variant_key);

ALTER TABLE ONLY automation.platform_logic_templates
    ADD CONSTRAINT platform_logic_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.platform_workflow_templates
    ADD CONSTRAINT platform_workflow_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.platform_workflow_templates
    ADD CONSTRAINT platform_workflow_templates_template_key_key UNIQUE (template_key);

ALTER TABLE ONLY automation.plugin_webhook_dead_letters
    ADD CONSTRAINT plugin_webhook_dead_letters_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.serverless_functions
    ADD CONSTRAINT serverless_functions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.template_partials
    ADD CONSTRAINT template_partials_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.template_partials
    ADD CONSTRAINT template_partials_tenant_id_company_id_name_key UNIQUE (tenant_id, company_id, name);

ALTER TABLE ONLY automation.templates
    ADD CONSTRAINT templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.tenant_logic_templates
    ADD CONSTRAINT tenant_logic_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.tenant_logic_templates
    ADD CONSTRAINT tenant_logic_templates_tenant_id_logic_key_variant_key_key UNIQUE NULLS NOT DISTINCT (tenant_id, logic_key, variant_key);

ALTER TABLE ONLY automation.tenant_workflow_templates
    ADD CONSTRAINT tenant_workflow_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.tenant_workflow_templates
    ADD CONSTRAINT tenant_workflow_templates_tenant_id_template_key_key UNIQUE (tenant_id, template_key);

ALTER TABLE ONLY automation.webhook_delivery_queue
    ADD CONSTRAINT webhook_delivery_queue_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.webhook_logs
    ADD CONSTRAINT webhook_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.webhooks
    ADD CONSTRAINT webhooks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_bot_triggers
    ADD CONSTRAINT workflow_bot_triggers_pkey PRIMARY KEY (workflow_id);

ALTER TABLE ONLY automation.workflow_bots
    ADD CONSTRAINT workflow_bots_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_collaborators
    ADD CONSTRAINT workflow_collaborators_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_collaborators
    ADD CONSTRAINT workflow_collaborators_workflow_scope_key UNIQUE (workflow_id, user_id, tenant_id, company_id);

ALTER TABLE ONLY automation.workflow_credential_types
    ADD CONSTRAINT workflow_credential_types_pkey PRIMARY KEY (name);

ALTER TABLE ONLY automation.workflow_credentials
    ADD CONSTRAINT workflow_credentials_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_databases
    ADD CONSTRAINT workflow_databases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_dataset_items
    ADD CONSTRAINT workflow_dataset_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_datasets
    ADD CONSTRAINT workflow_datasets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_email_triggers
    ADD CONSTRAINT workflow_email_triggers_pkey PRIMARY KEY (workflow_id);

ALTER TABLE ONLY automation.workflow_emails
    ADD CONSTRAINT workflow_emails_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_endpoint_triggers
    ADD CONSTRAINT workflow_endpoint_triggers_pkey PRIMARY KEY (workflow_id);

ALTER TABLE ONLY automation.workflow_endpoints
    ADD CONSTRAINT workflow_endpoints_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_execution_data
    ADD CONSTRAINT workflow_execution_data_pkey PRIMARY KEY (execution_id);

ALTER TABLE ONLY automation.workflow_executions
    ADD CONSTRAINT workflow_executions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_feedback
    ADD CONSTRAINT workflow_feedback_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_feedback_criteria
    ADD CONSTRAINT workflow_feedback_criteria_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_integrations
    ADD CONSTRAINT workflow_integrations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_queues
    ADD CONSTRAINT workflow_queues_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_run_waits
    ADD CONSTRAINT workflow_run_waits_pkey PRIMARY KEY (execution_id);

ALTER TABLE ONLY automation.workflow_scheduled_triggers
    ADD CONSTRAINT workflow_scheduled_triggers_pkey PRIMARY KEY (workflow_id);

ALTER TABLE ONLY automation.workflow_schemas
    ADD CONSTRAINT workflow_schemas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_secrets
    ADD CONSTRAINT workflow_secrets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_shares
    ADD CONSTRAINT workflow_shares_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_shares
    ADD CONSTRAINT workflow_shares_workflow_scope_key UNIQUE (workflow_id, tenant_id, company_id);

ALTER TABLE ONLY automation.workflow_tags
    ADD CONSTRAINT workflow_tags_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflow_templates
    ADD CONSTRAINT workflow_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflows
    ADD CONSTRAINT workflows_pkey PRIMARY KEY (id);

ALTER TABLE ONLY automation.workflows_tags_mapping
    ADD CONSTRAINT workflows_tags_mapping_pkey PRIMARY KEY (workflow_id, tag_id);

CREATE UNIQUE INDEX approval_chains_name_key ON kernel.approval_chains USING btree (tenant_id, company_id, lower(btrim(name)));

CREATE INDEX audit_logs_plugin_id_idx ON kernel.audit_logs USING btree (plugin_id) WHERE (plugin_id IS NOT NULL);

CREATE UNIQUE INDEX code_revisions_owner_scope_uidx ON kernel.code_revisions USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX companies_tenant_id_scope_uidx ON kernel.companies USING btree (tenant_id, id);

CREATE UNIQUE INDEX entity_revisions_owner_scope_uidx ON kernel.entity_revisions USING btree (tenant_id, company_id, id);

CREATE INDEX event_outbox_dead_acknowledged ON kernel.event_outbox_dead USING btree (acknowledged_at) WHERE (acknowledged_at IS NULL);

CREATE INDEX event_outbox_dead_source_id ON kernel.event_outbox_dead USING btree (source_id);

CREATE INDEX event_outbox_dead_tenant_id ON kernel.event_outbox_dead USING btree (tenant_id);

CREATE UNIQUE INDEX event_outbox_dedup_tenant_uidx ON kernel.event_outbox USING btree (tenant_id, dedup_key) WHERE (dedup_key IS NOT NULL);

CREATE INDEX event_outbox_tenant_created ON kernel.event_outbox USING btree (tenant_id, created_at) WHERE (delivered_at IS NULL);

CREATE INDEX event_outbox_undelivered_created_at ON kernel.event_outbox USING btree (created_at) WHERE (delivered_at IS NULL);

CREATE INDEX idx_approval_chains_record_type ON kernel.approval_chains USING btree (tenant_id, company_id, record_type);

CREATE INDEX idx_approval_token_nonces_expires_at ON kernel.approval_token_nonces USING btree (expires_at);

CREATE INDEX idx_approval_workflows_archived ON kernel.approval_workflows USING btree (tenant_id, company_id) WHERE ((archived = false) AND (deleted_at IS NULL));

CREATE INDEX idx_approval_workflows_entity ON kernel.approval_workflows USING btree (entity_type, entity_id);

CREATE UNIQUE INDEX idx_approval_workflows_one_pending_per_record ON kernel.approval_workflows USING btree (tenant_id, company_id, entity_type, entity_id) WHERE ((status = 'pending'::text) AND (deleted_at IS NULL));

CREATE INDEX idx_approval_workflows_status ON kernel.approval_workflows USING btree (status);

CREATE INDEX idx_approval_workflows_tenant_company ON kernel.approval_workflows USING btree (tenant_id, company_id);

CREATE INDEX idx_audit_logs_company_action_created ON kernel.audit_logs USING btree (company_id, action, created_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_audit_logs_company_id ON kernel.audit_logs USING btree (company_id);

CREATE INDEX idx_audit_logs_company_severity_created ON kernel.audit_logs USING btree (company_id, severity, created_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_audit_logs_company_status_created ON kernel.audit_logs USING btree (company_id, status, created_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_audit_logs_company_time ON kernel.audit_logs USING btree (company_id, created_at DESC);

CREATE INDEX idx_audit_logs_created ON kernel.audit_logs USING btree (created_at DESC);

CREATE INDEX idx_audit_logs_entity ON kernel.audit_logs USING btree (entity_name, entity_id);

CREATE INDEX idx_audit_logs_entity_id ON kernel.audit_logs USING btree (entity_id);

CREATE INDEX idx_audit_logs_metadata_gin ON kernel.audit_logs USING gin (metadata jsonb_path_ops);

CREATE INDEX idx_audit_logs_tenant_company_created ON kernel.audit_logs USING btree (tenant_id, company_id, created_at DESC);

CREATE INDEX idx_audit_logs_tenant_id ON kernel.audit_logs USING btree (tenant_id);

CREATE INDEX idx_audit_logs_tenant_id_id ON kernel.audit_logs USING btree (tenant_id, id);

CREATE INDEX idx_audit_logs_tenant_time ON kernel.audit_logs USING btree (tenant_id, created_at DESC);

CREATE INDEX idx_audit_logs_user_id ON kernel.audit_logs USING btree (user_id, created_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_auth_tokens_expiry ON kernel.auth_tokens USING btree (expires_at);

CREATE INDEX idx_auth_tokens_user ON kernel.auth_tokens USING btree (user_id, token_type);

CREATE INDEX idx_auth_totp_used_steps_used_at ON kernel.auth_totp_used_steps USING btree (used_at);

CREATE UNIQUE INDEX idx_code_revisions_one_pending ON kernel.code_revisions USING btree (COALESCE((tenant_id)::text, ''::text), COALESCE(company_id, ''::text), resource_type, resource_id) WHERE (status = 'pending_approval'::text);

CREATE INDEX idx_code_revisions_resource ON kernel.code_revisions USING btree (tenant_id, company_id, resource_type, resource_id, revision_number DESC);

CREATE INDEX idx_code_revisions_status ON kernel.code_revisions USING btree (status, resource_type, resource_id);

CREATE UNIQUE INDEX idx_code_revisions_unique_number ON kernel.code_revisions USING btree (COALESCE((tenant_id)::text, ''::text), COALESCE(company_id, ''::text), resource_type, resource_id, revision_number);

CREATE INDEX idx_companies_tenant ON kernel.companies USING btree (tenant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_companies_tenant_deleted_archived ON kernel.companies USING btree (tenant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_company_api_keys_company ON kernel.company_api_keys USING btree (company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_company_api_keys_hash ON kernel.company_api_keys USING btree (key_hash) WHERE (deleted_at IS NULL);

CREATE INDEX idx_company_invitations_company ON kernel.company_invitations USING btree (company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_company_invitations_email ON kernel.company_invitations USING btree (email) WHERE (deleted_at IS NULL);

CREATE INDEX idx_company_invitations_status ON kernel.company_invitations USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_company_settings_company_key ON kernel.company_settings USING btree (company_id, key);

CREATE INDEX idx_entity_revisions_entity ON kernel.entity_revisions USING btree (entity_name, entity_id);

CREATE INDEX idx_entity_revisions_entity_id ON kernel.entity_revisions USING btree (entity_id);

CREATE INDEX idx_entity_revisions_metadata_gin ON kernel.entity_revisions USING gin (metadata jsonb_path_ops);

CREATE INDEX idx_entity_revisions_metadata_product_id ON kernel.entity_revisions USING btree (((metadata ->> 'product_id'::text)));

CREATE INDEX idx_entity_revisions_tenant ON kernel.entity_revisions USING btree (tenant_id, company_id);

CREATE INDEX idx_entity_revisions_tenant_id ON kernel.entity_revisions USING btree (tenant_id);

CREATE INDEX idx_entity_revisions_tenant_id_id ON kernel.entity_revisions USING btree (tenant_id, id);

CREATE INDEX idx_event_outbox_tenant_id ON kernel.event_outbox USING btree (tenant_id);

CREATE INDEX idx_event_outbox_tenant_id_id ON kernel.event_outbox USING btree (tenant_id, id);

CREATE UNIQUE INDEX idx_idempotency_records_tenant_company_key ON kernel.idempotency_records USING btree (tenant_id, company_id, key) WHERE ((key IS NOT NULL) AND (key <> ''::text) AND (company_id IS NOT NULL) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_idempotency_records_tenant_key_no_company ON kernel.idempotency_records USING btree (tenant_id, key) WHERE ((key IS NOT NULL) AND (key <> ''::text) AND (company_id IS NULL) AND (deleted_at IS NULL));

CREATE INDEX idx_notifications_auth_user_id ON kernel.notifications USING btree (auth_user_id) WHERE (auth_user_id IS NOT NULL);

CREATE INDEX idx_notifications_metadata_gin ON kernel.notifications USING gin (metadata jsonb_path_ops);

CREATE INDEX idx_notifications_tenant_company ON kernel.notifications USING btree (tenant_id, company_id);

CREATE INDEX idx_notifications_tenant_company_created ON kernel.notifications USING btree (tenant_id, company_id, created_at DESC);

CREATE INDEX idx_notifications_tenant_id_id ON kernel.notifications USING btree (tenant_id, id);

CREATE INDEX idx_notifications_unread_scope ON kernel.notifications USING btree (tenant_id, company_id, auth_user_id, created_at DESC) WHERE ((deleted_at IS NULL) AND (is_read = false));

CREATE INDEX idx_permissions_tenant_company ON kernel.permissions USING btree (tenant_id, company_id);

CREATE INDEX idx_platform_announcements_window ON kernel.platform_announcements USING btree (starts_at, ends_at);

CREATE INDEX idx_platform_demo_requests_open ON kernel.platform_demo_requests USING btree (created_at DESC) WHERE (handled_at IS NULL);

CREATE INDEX idx_role_permissions_resource ON kernel.role_permissions USING btree (resource, action);

CREATE INDEX idx_role_permissions_role_id ON kernel.role_permissions USING btree (role_id);

CREATE INDEX idx_role_templates_company ON kernel.role_templates USING btree (company_id);

CREATE INDEX idx_role_templates_tenant ON kernel.role_templates USING btree (tenant_id);

CREATE INDEX idx_roles_field_permissions_gin ON kernel.roles USING gin (field_permissions jsonb_path_ops);

CREATE INDEX idx_roles_permissions_gin ON kernel.roles USING gin (permissions jsonb_path_ops);

CREATE INDEX idx_roles_tenant_company ON kernel.roles USING btree (tenant_id, company_id);

CREATE INDEX idx_stripe_customers_stripe_id ON kernel.stripe_customers USING btree (stripe_customer_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_customers_tenant ON kernel.stripe_customers USING btree (tenant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_invoices_status ON kernel.stripe_invoices USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_invoices_stripe_id ON kernel.stripe_invoices USING btree (stripe_invoice_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_invoices_subscription ON kernel.stripe_invoices USING btree (stripe_subscription_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_invoices_tenant ON kernel.stripe_invoices USING btree (tenant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_payment_methods_customer ON kernel.stripe_payment_methods USING btree (stripe_customer_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_payment_methods_tenant ON kernel.stripe_payment_methods USING btree (tenant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_subscriptions_status ON kernel.stripe_subscriptions USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_subscriptions_stripe_id ON kernel.stripe_subscriptions USING btree (stripe_subscription_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stripe_subscriptions_tenant ON kernel.stripe_subscriptions USING btree (tenant_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_system_settings_active_scope_category_key ON kernel.system_settings USING btree (COALESCE((tenant_id)::text, ''::text), COALESCE(company_id, ''::text), category, setting_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_system_settings_api_key_prefix ON kernel.system_settings USING btree (((setting_value ->> 'key_prefix'::text))) WHERE (setting_key ~~ 'api_key:%'::text);

CREATE INDEX idx_system_settings_lookup ON kernel.system_settings USING btree (tenant_id, company_id, setting_key) WHERE (setting_key IS NOT NULL);

CREATE INDEX idx_tenant_erp_security_updated ON kernel.tenant_erp_security USING btree (updated_at);

CREATE INDEX idx_tenant_modules_company ON kernel.tenant_modules USING btree (company_id);

CREATE INDEX idx_tenant_modules_module ON kernel.tenant_modules USING btree (module_id);

CREATE INDEX idx_tenant_modules_tenant ON kernel.tenant_modules USING btree (tenant_id);

CREATE INDEX idx_tenant_plugin_settings_tenant ON kernel.tenant_plugin_settings USING btree (tenant_id, plugin_id);

CREATE UNIQUE INDEX idx_tenants_host_unique ON kernel.tenants USING btree (lower(host)) WHERE ((host IS NOT NULL) AND (host <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_user_preferences_user ON kernel.user_preferences USING btree (tenant_id, user_id);

CREATE UNIQUE INDEX idx_user_roles_active_auth_user_company_unique ON kernel.user_roles USING btree (auth_user_id, company_id) WHERE ((auth_user_id IS NOT NULL) AND (auth_user_id <> ''::text) AND (company_id IS NOT NULL) AND (deleted_at IS NULL) AND (COALESCE(is_active, true) = true));

CREATE UNIQUE INDEX idx_user_roles_active_auth_user_global_unique ON kernel.user_roles USING btree (auth_user_id) WHERE ((auth_user_id IS NOT NULL) AND (auth_user_id <> ''::text) AND (tenant_id IS NULL) AND (company_id IS NULL) AND (deleted_at IS NULL) AND (COALESCE(is_active, true) = true));

CREATE UNIQUE INDEX idx_user_roles_active_auth_user_tenant_unique ON kernel.user_roles USING btree (auth_user_id, tenant_id) WHERE ((auth_user_id IS NOT NULL) AND (auth_user_id <> ''::text) AND (tenant_id IS NOT NULL) AND (company_id IS NULL) AND (deleted_at IS NULL) AND (COALESCE(is_active, true) = true));

CREATE INDEX idx_user_roles_auth_user_active ON kernel.user_roles USING btree (auth_user_id, is_active) WHERE ((auth_user_id IS NOT NULL) AND (deleted_at IS NULL));

CREATE INDEX idx_user_roles_auth_user_id ON kernel.user_roles USING btree (auth_user_id) WHERE (auth_user_id IS NOT NULL);

CREATE UNIQUE INDEX idx_user_roles_default_auth_user_global_unique ON kernel.user_roles USING btree (auth_user_id) WHERE ((auth_user_id IS NOT NULL) AND (auth_user_id <> ''::text) AND (tenant_id IS NULL) AND (deleted_at IS NULL) AND (COALESCE(is_default, false) = true));

CREATE UNIQUE INDEX idx_user_roles_default_auth_user_tenant_unique ON kernel.user_roles USING btree (auth_user_id, tenant_id) WHERE ((auth_user_id IS NOT NULL) AND (auth_user_id <> ''::text) AND (tenant_id IS NOT NULL) AND (deleted_at IS NULL) AND (COALESCE(is_default, false) = true));

CREATE INDEX idx_user_roles_permissions_gin ON kernel.user_roles USING gin (permissions jsonb_path_ops);

CREATE INDEX idx_user_roles_role ON kernel.user_roles USING btree (role_id);

CREATE INDEX idx_user_sessions_active_list ON kernel.user_sessions USING btree (tenant_id, company_id, updated_at DESC NULLS LAST, id);

CREATE INDEX idx_users_badge_id ON kernel.users USING btree (badge_id);

CREATE INDEX idx_users_barcode ON kernel.users USING btree (barcode);

CREATE UNIQUE INDEX idx_users_customer_id_active_unique ON kernel.users USING btree (customer_id) WHERE ((customer_id IS NOT NULL) AND (customer_id <> ''::text) AND (COALESCE(status, 'active'::text) <> 'deleted'::text));

CREATE INDEX idx_users_default_tenant_id ON kernel.users USING btree (default_tenant_id);

CREATE INDEX idx_users_email ON kernel.users USING btree (email);

CREATE UNIQUE INDEX idx_users_email_unique ON kernel.users USING btree (tenant_id, email) WHERE ((email IS NOT NULL) AND (email <> ''::text));

CREATE UNIQUE INDEX idx_users_employee_id_active_unique ON kernel.users USING btree (employee_id) WHERE ((employee_id IS NOT NULL) AND (employee_id <> ''::text) AND (COALESCE(status, 'active'::text) <> 'deleted'::text));

CREATE INDEX idx_users_employee_number ON kernel.users USING btree (employee_number);

CREATE INDEX idx_users_invitation_token ON kernel.users USING btree (invitation_token);

CREATE INDEX idx_users_manager_id ON kernel.users USING btree (manager_id);

CREATE UNIQUE INDEX idx_users_oidc_issuer_subject ON kernel.users USING btree (oidc_issuer, oidc_subject) WHERE ((oidc_issuer IS NOT NULL) AND (oidc_issuer <> ''::text) AND (oidc_subject IS NOT NULL) AND (oidc_subject <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_users_status ON kernel.users USING btree (status);

CREATE INDEX idx_users_tenant ON kernel.users USING btree (tenant_id);

CREATE INDEX idx_users_tenant_email ON kernel.users USING btree (tenant_id, email) WHERE ((email IS NOT NULL) AND (email <> ''::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_users_tenant_email_unique ON kernel.users USING btree (tenant_id, lower(email)) WHERE (status <> 'duplicate_merged'::text);

CREATE INDEX idx_users_tenant_id ON kernel.users USING btree (tenant_id);

CREATE UNIQUE INDEX uq_company_invitations_pending_email ON kernel.company_invitations USING btree (tenant_id, company_id, lower(email)) WHERE ((status = 'pending'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX uq_roles_custom_name ON kernel.roles USING btree (tenant_id, COALESCE(company_id, ''::text), lower(btrim(name))) WHERE ((tenant_id IS NOT NULL) AND (deleted_at IS NULL) AND (COALESCE(is_system_role, false) = false) AND (btrim(COALESCE(name, ''::text)) <> ''::text));

CREATE UNIQUE INDEX uq_stripe_customers_tenant_stripe_id ON kernel.stripe_customers USING btree (tenant_id, stripe_customer_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX uq_stripe_invoices_tenant_stripe_id ON kernel.stripe_invoices USING btree (tenant_id, stripe_invoice_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX uq_stripe_payment_methods_tenant_stripe_id ON kernel.stripe_payment_methods USING btree (tenant_id, stripe_payment_method_id);

CREATE UNIQUE INDEX uq_stripe_subscriptions_tenant_stripe_id ON kernel.stripe_subscriptions USING btree (tenant_id, stripe_subscription_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX uq_tenant_modules_tenant_module ON kernel.tenant_modules USING btree (tenant_id, module_id) WHERE ((deleted_at IS NULL) AND (company_id IS NULL));

CREATE UNIQUE INDEX users_email_key ON kernel.users USING btree (email) WHERE (NOT linearbits_member);

CREATE UNIQUE INDEX users_linearbits_member_unjoined_email_key ON kernel.users USING btree (lower(email)) WHERE (linearbits_member AND (NOT is_platform_operator) AND (tenant_id IS NULL) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX users_pad_platform_operator_email_key ON kernel.users USING btree (lower(email)) WHERE (is_platform_operator AND (tenant_id IS NULL) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX users_pad_profile_tenant_key ON kernel.users USING btree (pad_profile_id, COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid)) WHERE ((pad_profile_id IS NOT NULL) AND (NOT is_platform_operator) AND (deleted_at IS NULL));

CREATE INDEX users_pos_role_tier_idx ON kernel.users USING btree (tenant_id, pos_role_tier) WHERE (pos_role_tier IS NOT NULL);

CREATE UNIQUE INDEX users_tenant_id_scope_uidx ON kernel.users USING btree (tenant_id, id);

CREATE UNIQUE INDEX ux_company_settings_scope_key_active ON kernel.company_settings USING btree (tenant_id, COALESCE(company_id, ''::text), key) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_modules_code ON kernel.modules USING btree (code) WHERE ((code IS NOT NULL) AND (code <> ''::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX b2b_tiers_owner_scope_uidx ON commerce.b2b_tiers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX brands_tenant_company_id_scope_uidx ON commerce.brands USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX cashier_sessions_register_scope_uidx ON commerce.cashier_sessions USING btree (tenant_id, company_id, register_id, id);

CREATE UNIQUE INDEX categories_tenant_company_id_scope_uidx ON commerce.categories USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX coupons_owner_scope_uidx ON commerce.coupons USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX gift_cards_owner_scope_uidx ON commerce.gift_cards USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX gift_cards_tenant_id_scope_uidx ON commerce.gift_cards USING btree (tenant_id, id);

CREATE UNIQUE INDEX idx_b2b_contracts_company_number_unique ON commerce.b2b_contracts USING btree (tenant_id, company_id, upper(btrim(contract_number))) WHERE ((contract_number IS NOT NULL) AND (btrim(contract_number) <> ''::text));

CREATE INDEX idx_b2b_contracts_customer ON commerce.b2b_contracts USING btree (customer_id);

CREATE INDEX idx_b2b_contracts_tenant_company ON commerce.b2b_contracts USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_b2b_tiers_company_code_unique ON commerce.b2b_tiers USING btree (tenant_id, company_id, upper(btrim(tier_code))) WHERE ((tier_code IS NOT NULL) AND (btrim(tier_code) <> ''::text));

CREATE INDEX idx_b2b_tiers_tenant_company ON commerce.b2b_tiers USING btree (tenant_id, company_id);

CREATE INDEX idx_brands_tenant_company ON commerce.brands USING btree (company_id);

CREATE INDEX idx_cash_movements_cashier_id ON commerce.cash_movements USING btree (cashier_id) WHERE ((deleted_at IS NULL) AND (cashier_id IS NOT NULL));

CREATE UNIQUE INDEX idx_cash_movements_company_document_idempotency ON commerce.cash_movements USING btree (tenant_id, company_id, idempotency_key) WHERE ((deleted_at IS NULL) AND (idempotency_key IS NOT NULL) AND (btrim(idempotency_key) <> ''::text) AND (movement_type = ANY (ARRAY['pay_in'::text, 'refund'::text, 'expense'::text, 'tip_payout'::text])));

CREATE UNIQUE INDEX idx_cash_movements_register_idempotency ON commerce.cash_movements USING btree (tenant_id, company_id, register_id, idempotency_key) WHERE ((deleted_at IS NULL) AND (idempotency_key IS NOT NULL) AND (TRIM(BOTH FROM idempotency_key) <> ''::text));

CREATE INDEX idx_cash_movements_register_reference ON commerce.cash_movements USING btree (tenant_id, company_id, register_id, reference_id) WHERE ((deleted_at IS NULL) AND (reference_id IS NOT NULL) AND (TRIM(BOTH FROM reference_id) <> ''::text));

CREATE INDEX idx_cash_movements_session_id ON commerce.cash_movements USING btree (session_id) WHERE ((deleted_at IS NULL) AND (session_id IS NOT NULL));

CREATE INDEX idx_cash_movements_tenant_company ON commerce.cash_movements USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_cash_movements_tenant_company_session ON commerce.cash_movements USING btree (tenant_id, company_id, session_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_cashier_ledgers_session ON commerce.cashier_ledgers USING btree (session_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_cashier_ledgers_tenant_company ON commerce.cashier_ledgers USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_cashier_sessions_cashier ON commerce.cashier_sessions USING btree (cashier_id);

CREATE INDEX idx_cashier_sessions_open ON commerce.cashier_sessions USING btree (tenant_id, company_id, status) WHERE ((deleted_at IS NULL) AND (status = 'open'::text));

CREATE INDEX idx_cashier_sessions_register ON commerce.cashier_sessions USING btree (register_id);

CREATE INDEX idx_cashier_sessions_status ON commerce.cashier_sessions USING btree (status);

CREATE INDEX idx_cashier_sessions_tenant_company ON commerce.cashier_sessions USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_categories_company_name_unique ON commerce.categories USING btree (tenant_id, company_id, COALESCE(parent_id, ''::text), lower(btrim(name))) WHERE (deleted_at IS NULL);

CREATE INDEX idx_categories_parent ON commerce.categories USING btree (parent_id) WHERE (parent_id IS NOT NULL);

CREATE INDEX idx_categories_tenant_company ON commerce.categories USING btree (company_id);

CREATE INDEX idx_categories_tenant_company_deleted_archived ON commerce.categories USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_coupon_redemptions_coupon_sale ON commerce.coupon_redemptions USING btree (tenant_id, coupon_id, sale_id);

CREATE INDEX idx_coupon_redemptions_sale ON commerce.coupon_redemptions USING btree (tenant_id, sale_id);

CREATE INDEX idx_coupons_code ON commerce.coupons USING btree (code);

CREATE UNIQUE INDEX idx_coupons_code_unique ON commerce.coupons USING btree (tenant_id, company_id, code) WHERE ((code IS NOT NULL) AND (code <> ''::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_end_of_day_snapshots_session ON commerce.end_of_day_snapshots USING btree (session_id) WHERE ((session_id IS NOT NULL) AND (deleted_at IS NULL));

CREATE INDEX idx_gift_card_pins_tenant ON commerce.gift_card_pins USING btree (tenant_id);

CREATE INDEX idx_gift_card_transactions_company_reference ON commerce.gift_card_transactions USING btree (tenant_id, company_id, reference_type, reference_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_gift_card_transactions_gift_card ON commerce.gift_card_transactions USING btree (gift_card_id);

CREATE INDEX idx_gift_card_transactions_reference ON commerce.gift_card_transactions USING btree (reference_type, reference_id) WHERE (reference_type IS NOT NULL);

CREATE UNIQUE INDEX idx_gift_card_transactions_reference_unique ON commerce.gift_card_transactions USING btree (tenant_id, gift_card_id, transaction_type, reference_type, reference_id) WHERE ((deleted_at IS NULL) AND (reference_type IS NOT NULL) AND (TRIM(BOTH FROM reference_type) <> ''::text) AND (reference_id IS NOT NULL) AND (TRIM(BOTH FROM reference_id) <> ''::text));

CREATE INDEX idx_gift_card_transactions_tenant_company ON commerce.gift_card_transactions USING btree (tenant_id, company_id);

CREATE INDEX idx_gift_card_transactions_type ON commerce.gift_card_transactions USING btree (transaction_type);

CREATE INDEX idx_gift_cards_card_number_tenant ON commerce.gift_cards USING btree (card_number, tenant_id);

CREATE UNIQUE INDEX idx_gift_cards_code_company_unique ON commerce.gift_cards USING btree (tenant_id, company_id, card_number) WHERE (deleted_at IS NULL);

CREATE INDEX idx_loyalty_accounts_customer ON commerce.loyalty_accounts USING btree (customer_id);

CREATE INDEX idx_loyalty_accounts_tenant_company ON commerce.loyalty_accounts USING btree (tenant_id, company_id);

CREATE INDEX idx_loyalty_ledgers_account ON commerce.loyalty_ledgers USING btree (account_id);

CREATE UNIQUE INDEX idx_loyalty_ledgers_reference_unique ON commerce.loyalty_ledgers USING btree (tenant_id, company_id, customer_id, transaction_type, upper(btrim(reference_type)), btrim(reference_id)) WHERE ((btrim(reference_type) <> ''::text) AND (btrim(reference_id) <> ''::text));

CREATE INDEX idx_loyalty_ledgers_tenant_company ON commerce.loyalty_ledgers USING btree (tenant_id, company_id);

CREATE INDEX idx_loyalty_rewards_tenant_company_status ON commerce.loyalty_rewards USING btree (tenant_id, company_id, status);

CREATE INDEX idx_parked_orders_scope_status ON commerce.parked_orders USING btree (tenant_id, company_id, status, register_id, parked_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_parked_orders_session ON commerce.parked_orders USING btree (session_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_pos_user_activity_tenant_company_created ON commerce.pos_user_activity USING btree (tenant_id, company_id, created_at DESC);

CREATE INDEX idx_price_histories_tenant_company_product_created_id ON commerce.price_histories USING btree (tenant_id, company_id, product_id, created_at DESC, id);

CREATE INDEX idx_price_lists_tenant_company_status ON commerce.price_lists USING btree (tenant_id, company_id, status, created_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_product_barcodes_owner ON commerce.product_barcodes USING btree (product_id, product_variant_id);

CREATE INDEX idx_product_variants_barcode ON commerce.product_variants USING btree (barcode) WHERE ((barcode IS NOT NULL) AND (barcode <> ''::text));

CREATE UNIQUE INDEX idx_product_variants_barcode_unique ON commerce.product_variants USING btree (tenant_id, company_id, barcode) WHERE ((barcode IS NOT NULL) AND (barcode <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_product_variants_pos_list ON commerce.product_variants USING btree (tenant_id, company_id, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_product_variants_product ON commerce.product_variants USING btree (product_id);

CREATE INDEX idx_product_variants_product_id ON commerce.product_variants USING btree (product_id);

CREATE INDEX idx_product_variants_sku ON commerce.product_variants USING btree (sku) WHERE ((sku IS NOT NULL) AND (sku <> ''::text));

CREATE UNIQUE INDEX idx_product_variants_sku_unique ON commerce.product_variants USING btree (tenant_id, company_id, sku) WHERE ((sku IS NOT NULL) AND (sku <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_product_variants_tenant_company ON commerce.product_variants USING btree (tenant_id, company_id);

CREATE INDEX idx_product_variants_warehouse ON commerce.product_variants USING btree (warehouse_id) WHERE (warehouse_id IS NOT NULL);

CREATE INDEX idx_products_barcode ON commerce.products USING btree (barcode) WHERE ((barcode IS NOT NULL) AND (barcode <> ''::text));

CREATE UNIQUE INDEX idx_products_barcode_unique ON commerce.products USING btree (tenant_id, company_id, barcode) WHERE ((barcode IS NOT NULL) AND (barcode <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_products_brand ON commerce.products USING btree (brand_id) WHERE (brand_id IS NOT NULL);

CREATE INDEX idx_products_category ON commerce.products USING btree (category_id) WHERE (category_id IS NOT NULL);

CREATE INDEX idx_products_category_ids_gin ON commerce.products USING gin (category_ids jsonb_path_ops) WHERE (deleted_at IS NULL);

CREATE INDEX idx_products_company_id ON commerce.products USING btree (company_id);

CREATE INDEX idx_products_fts_barcode ON commerce.products USING gin (to_tsvector('simple'::regconfig, COALESCE(barcode, ''::text)));

CREATE INDEX idx_products_fts_name ON commerce.products USING gin (to_tsvector('simple'::regconfig, COALESCE(name, ''::text)));

CREATE INDEX idx_products_fts_sku ON commerce.products USING gin (to_tsvector('simple'::regconfig, COALESCE(sku, ''::text)));

CREATE INDEX idx_products_fulltext ON commerce.products USING gin (to_tsvector('simple'::regconfig, ((COALESCE(name, ''::text) || ' '::text) || COALESCE(description, ''::text))));

CREATE INDEX idx_products_name_trgm ON commerce.products USING gin (name public.gin_trgm_ops);

CREATE INDEX idx_products_pos_list ON commerce.products USING btree (tenant_id, company_id, created_at DESC, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_products_sku ON commerce.products USING btree (sku) WHERE ((sku IS NOT NULL) AND (sku <> ''::text));

CREATE UNIQUE INDEX idx_products_sku_unique ON commerce.products USING btree (tenant_id, company_id, sku) WHERE ((sku IS NOT NULL) AND (sku <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_products_supplier ON commerce.products USING btree (supplier_id) WHERE (supplier_id IS NOT NULL);

CREATE INDEX idx_products_tenant ON commerce.products USING btree (tenant_id);

CREATE INDEX idx_products_tenant_company ON commerce.products USING btree (tenant_id, company_id);

CREATE INDEX idx_products_tenant_company_deleted ON commerce.products USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_products_tenant_company_deleted_archived ON commerce.products USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_products_tenant_id_id ON commerce.products USING btree (tenant_id, id);

CREATE INDEX idx_promotions_tenant_company_status ON commerce.promotions USING btree (tenant_id, company_id, status);

CREATE INDEX idx_quotations_customer ON commerce.quotations USING btree (customer_id);

CREATE INDEX idx_quotations_status ON commerce.quotations USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_quotations_tenant_company ON commerce.quotations USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_receipt_templates_active ON commerce.receipt_templates USING btree (tenant_id, company_id, is_active) WHERE (deleted_at IS NULL);

CREATE INDEX idx_receipts_sale_id ON commerce.receipts USING btree (sale_id);

CREATE INDEX idx_registers_tenant_company ON commerce.registers USING btree (tenant_id, company_id);

CREATE INDEX idx_registers_warehouse ON commerce.registers USING btree (warehouse_id);

CREATE INDEX idx_returns_sale_id ON commerce.returns USING btree (sale_id);

CREATE INDEX idx_returns_status ON commerce.returns USING btree (status);

CREATE INDEX idx_returns_tenant_company ON commerce.returns USING btree (tenant_id, company_id);

CREATE INDEX idx_returns_tenant_company_deleted ON commerce.returns USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_rma_items_request ON commerce.rma_items USING btree (rma_request_id);

CREATE INDEX idx_rma_items_tenant_company ON commerce.rma_items USING btree (tenant_id, company_id);

CREATE INDEX idx_rma_requests_tenant_company ON commerce.rma_requests USING btree (tenant_id, company_id);

CREATE INDEX idx_sale_items_product ON commerce.sale_items USING btree (product_id);

CREATE INDEX idx_sale_items_product_variant_id ON commerce.sale_items USING btree (product_variant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_sale_items_sale_id ON commerce.sale_items USING btree (sale_id);

CREATE INDEX idx_sale_promotion_claims_customer ON commerce.sale_promotion_claims USING btree (tenant_id, promotion_id, customer_id) WHERE (customer_id IS NOT NULL);

CREATE INDEX idx_sale_promotion_claims_sale ON commerce.sale_promotion_claims USING btree (tenant_id, sale_id);

CREATE UNIQUE INDEX idx_sale_promotion_claims_unique ON commerce.sale_promotion_claims USING btree (tenant_id, sale_id, promotion_id);

CREATE INDEX idx_sales_cashier ON commerce.sales USING btree (cashier_id);

CREATE INDEX idx_sales_company_id ON commerce.sales USING btree (company_id);

CREATE INDEX idx_sales_company_sale_date ON commerce.sales USING btree (tenant_id, company_id, sale_date DESC);

CREATE INDEX idx_sales_customer ON commerce.sales USING btree (customer_id) WHERE (customer_id IS NOT NULL);

CREATE INDEX idx_sales_customer_id ON commerce.sales USING btree (customer_id);

CREATE INDEX idx_sales_entity_list ON commerce.sales USING btree (tenant_id, company_id, created_at DESC, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_sales_fts_number ON commerce.sales USING gin (to_tsvector('simple'::regconfig, COALESCE(sale_number, ''::text)));

CREATE UNIQUE INDEX idx_sales_idempotency_key ON commerce.sales USING btree (tenant_id, company_id, idempotency_key) WHERE ((idempotency_key IS NOT NULL) AND ((idempotency_key)::text <> ''::text));

CREATE INDEX idx_sales_items_product_id ON commerce.sale_items USING btree (product_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_sales_orders_customer_id ON commerce.sales_orders USING btree (customer_id);

CREATE INDEX idx_sales_orders_tenant_company ON commerce.sales_orders USING btree (tenant_id, company_id);

CREATE INDEX idx_sales_register ON commerce.sales USING btree (register_id);

CREATE INDEX idx_sales_sale_date ON commerce.sales USING btree (sale_date DESC NULLS LAST);

CREATE INDEX idx_sales_session ON commerce.sales USING btree (session_id) WHERE (session_id IS NOT NULL);

CREATE INDEX idx_sales_status ON commerce.sales USING btree (status);

CREATE INDEX idx_sales_tenant_company ON commerce.sales USING btree (tenant_id, company_id);

CREATE INDEX idx_sales_tenant_company_customer ON commerce.sales USING btree (tenant_id, company_id, customer_id) WHERE (customer_id IS NOT NULL);

CREATE INDEX idx_sales_tenant_company_deleted ON commerce.sales USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_sales_tenant_company_deleted_voided ON commerce.sales USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_sales_tenant_company_session ON commerce.sales USING btree (tenant_id, company_id, session_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_sales_tenant_company_status ON commerce.sales USING btree (tenant_id, company_id, status);

CREATE INDEX idx_sales_tenant_id_id ON commerce.sales USING btree (tenant_id, id);

CREATE UNIQUE INDEX loyalty_accounts_owner_customer_uidx ON commerce.loyalty_accounts USING btree (tenant_id, company_id, customer_id, id);

CREATE UNIQUE INDEX loyalty_programs_one_active_company_uidx ON commerce.loyalty_programs USING btree (tenant_id, company_id) WHERE ((status = 'active'::text) AND (deleted_at IS NULL) AND (archived = false));

CREATE INDEX pos_audit_log_device_idx ON commerce.pos_audit_log USING btree (device_id) WHERE (device_id IS NOT NULL);

CREATE INDEX pos_audit_log_event_type_idx ON commerce.pos_audit_log USING btree (event_type);

CREATE INDEX pos_audit_log_tenant_idx ON commerce.pos_audit_log USING btree (tenant_id, created_at DESC);

CREATE UNIQUE INDEX pos_devices_owner_scope_uidx ON commerce.pos_devices USING btree (tenant_id, company_id, id);

CREATE INDEX pos_devices_register_idx ON commerce.pos_devices USING btree (tenant_id, register_id);

CREATE UNIQUE INDEX pos_devices_register_scope_uidx ON commerce.pos_devices USING btree (tenant_id, company_id, register_id, id);

CREATE INDEX pos_devices_status_idx ON commerce.pos_devices USING btree (status);

CREATE INDEX pos_devices_tenant_idx ON commerce.pos_devices USING btree (tenant_id);

CREATE INDEX pos_user_activity_product_idx ON commerce.pos_user_activity USING btree (product_id) WHERE (product_id IS NOT NULL);

CREATE INDEX pos_user_activity_tenant_company_idx ON commerce.pos_user_activity USING btree (tenant_id, company_id, activity_type);

CREATE UNIQUE INDEX price_lists_owner_scope_uidx ON commerce.price_lists USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX product_variants_owner_scope_uidx ON commerce.product_variants USING btree (tenant_id, company_id, product_id, id);

CREATE UNIQUE INDEX products_tenant_company_id_scope_uidx ON commerce.products USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX promotions_owner_scope_uidx ON commerce.promotions USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX quotations_owner_scope_uidx ON commerce.quotations USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX registers_tenant_company_id_scope_uidx ON commerce.registers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX returns_owner_scope_uidx ON commerce.returns USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX rma_requests_owner_scope_uidx ON commerce.rma_requests USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX sales_orders_owner_scope_uidx ON commerce.sales_orders USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX sales_orders_quotation_scope_uidx ON commerce.sales_orders USING btree (tenant_id, company_id, quotation_id, id);

CREATE UNIQUE INDEX sales_tenant_company_id_scope_uidx ON commerce.sales USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX uq_cashier_sessions_one_open_per_register ON commerce.cashier_sessions USING btree (tenant_id, company_id, register_id) WHERE ((status = 'open'::text) AND (deleted_at IS NULL) AND (register_id IS NOT NULL) AND (register_id <> ''::text));

CREATE UNIQUE INDEX uq_loyalty_accounts_tenant_company_customer_active ON commerce.loyalty_accounts USING btree (tenant_id, company_id, customer_id) WHERE ((voided = false) AND (archived = false) AND (customer_id IS NOT NULL) AND (company_id IS NOT NULL));

CREATE UNIQUE INDEX uq_receipts_sale_copy_number ON commerce.receipts USING btree (tenant_id, sale_id, reprint_count) WHERE ((receipt_type = 'copy'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX uq_receipts_sale_original ON commerce.receipts USING btree (tenant_id, sale_id, format) WHERE ((receipt_type = 'original'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX ux_pos_terminal_configs_register_active ON commerce.pos_terminal_configs USING btree (tenant_id, company_id, register_id) WHERE ((deleted_at IS NULL) AND (COALESCE(archived, false) = false) AND (COALESCE(is_active, true) = true) AND (register_id IS NOT NULL) AND (btrim(register_id) <> ''::text));

CREATE UNIQUE INDEX ux_quotations_company_number ON commerce.quotations USING btree (tenant_id, company_id, quotation_number) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_sales_company_sale_number ON commerce.sales USING btree (company_id, sale_number) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX batches_owner_product_scope_uidx ON supply.batches USING btree (tenant_id, company_id, product_id, id);

CREATE UNIQUE INDEX forecast_models_owner_scope_uidx ON supply.forecast_models USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX forecast_predictions_model_period_key ON supply.forecast_predictions USING btree (model_id, period_start) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX goods_receipts_owner_scope_uidx ON supply.goods_receipts USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX goods_receipts_owner_supplier_uidx ON supply.goods_receipts USING btree (tenant_id, company_id, supplier_id, id);

CREATE UNIQUE INDEX idx_batches_company_product_number ON supply.batches USING btree (tenant_id, company_id, product_id, batch_number) WHERE (deleted_at IS NULL);

CREATE INDEX idx_batches_expiry_date ON supply.batches USING btree (expiry_date) WHERE (expiry_date IS NOT NULL);

CREATE INDEX idx_batches_product ON supply.batches USING btree (product_id);

CREATE INDEX idx_forecast_models_product ON supply.forecast_models USING btree (product_id);

CREATE INDEX idx_forecast_models_tenant_company ON supply.forecast_models USING btree (tenant_id, company_id);

CREATE INDEX idx_forecast_predictions_model ON supply.forecast_predictions USING btree (model_id);

CREATE INDEX idx_forecast_predictions_tenant_company ON supply.forecast_predictions USING btree (tenant_id, company_id);

CREATE INDEX idx_goods_receipts_tenant_company ON supply.goods_receipts USING btree (tenant_id, company_id);

CREATE INDEX idx_landed_costs_goods_receipt ON supply.landed_costs USING btree (goods_receipt_id);

CREATE INDEX idx_po_items_product ON supply.purchase_order_items USING btree (product_id);

CREATE INDEX idx_po_items_purchase_order ON supply.purchase_order_items USING btree (purchase_order_id);

CREATE INDEX idx_po_items_tenant_company_po_created_id_active ON supply.purchase_order_items USING btree (tenant_id, company_id, purchase_order_id, created_at DESC, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_purchase_order_items_product_variant_id ON supply.purchase_order_items USING btree (product_variant_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_purchase_orders_fts_number ON supply.purchase_orders USING gin (to_tsvector('simple'::regconfig, COALESCE(order_number, ''::text)));

CREATE INDEX idx_purchase_orders_order_number ON supply.purchase_orders USING btree (tenant_id, order_number);

CREATE INDEX idx_purchase_orders_status ON supply.purchase_orders USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_purchase_orders_supplier ON supply.purchase_orders USING btree (supplier_id);

CREATE INDEX idx_purchase_orders_tenant_company ON supply.purchase_orders USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_purchase_orders_tenant_company_status ON supply.purchase_orders USING btree (tenant_id, company_id, status);

CREATE INDEX idx_rfqs_status ON supply.rfqs USING btree (status);

CREATE INDEX idx_rfqs_tenant_company ON supply.rfqs USING btree (tenant_id, company_id);

CREATE INDEX idx_sc_items_count ON supply.stock_count_items USING btree (stock_count_id);

CREATE INDEX idx_sc_items_product ON supply.stock_count_items USING btree (product_id);

CREATE INDEX idx_serial_numbers_product ON supply.serial_numbers USING btree (product_id);

CREATE INDEX idx_serial_numbers_serial ON supply.serial_numbers USING btree (tenant_id, serial);

CREATE UNIQUE INDEX idx_serial_numbers_serial_unique ON supply.serial_numbers USING btree (tenant_id, company_id, serial) WHERE (deleted_at IS NULL);

CREATE INDEX idx_serial_numbers_status ON supply.serial_numbers USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_serial_numbers_tenant_company ON supply.serial_numbers USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_serial_numbers_tenant_company_created_id_active ON supply.serial_numbers USING btree (tenant_id, company_id, created_at DESC, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_serial_numbers_warehouse ON supply.serial_numbers USING btree (warehouse_id);

CREATE INDEX idx_st_items_product ON supply.stock_transfer_items USING btree (product_id);

CREATE INDEX idx_st_items_transfer ON supply.stock_transfer_items USING btree (stock_transfer_id);

CREATE INDEX idx_stock_adjustments_product_warehouse ON supply.stock_adjustments USING btree (tenant_id, company_id, product_id, warehouse_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stock_counts_status ON supply.stock_counts USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stock_counts_warehouse ON supply.stock_counts USING btree (warehouse_id);

CREATE INDEX idx_stock_levels_product ON supply.stock_levels USING btree (product_id);

CREATE INDEX idx_stock_levels_tenant_company ON supply.stock_levels USING btree (tenant_id, company_id);

CREATE INDEX idx_stock_levels_tenant_company_deleted ON supply.stock_levels USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_stock_levels_tenant_company_product ON supply.stock_levels USING btree (tenant_id, company_id, product_id);

CREATE INDEX idx_stock_levels_variant ON supply.stock_levels USING btree (product_variant_id) WHERE (product_variant_id IS NOT NULL);

CREATE INDEX idx_stock_levels_variant_warehouse ON supply.stock_levels USING btree (product_variant_id, warehouse_id);

CREATE INDEX idx_stock_levels_warehouse ON supply.stock_levels USING btree (warehouse_id);

CREATE INDEX idx_stock_movements_moved_at ON supply.stock_movements USING btree (moved_at);

CREATE INDEX idx_stock_movements_product ON supply.stock_movements USING btree (product_id);

CREATE INDEX idx_stock_movements_product_id ON supply.stock_movements USING btree (product_id);

CREATE INDEX idx_stock_movements_reference ON supply.stock_movements USING btree (reference_type, reference_id) WHERE (reference_type IS NOT NULL);

CREATE UNIQUE INDEX idx_stock_movements_reference_idempotent ON supply.stock_movements USING btree (tenant_id, reference_type, reference_id, product_id, warehouse_id, COALESCE(product_variant_id, ''::text)) WHERE ((deleted_at IS NULL) AND (reference_type IS NOT NULL) AND (TRIM(BOTH FROM reference_type) <> ''::text) AND (reference_id IS NOT NULL) AND (TRIM(BOTH FROM reference_id) <> ''::text));

CREATE INDEX idx_stock_movements_tenant_company ON supply.stock_movements USING btree (tenant_id, company_id);

CREATE INDEX idx_stock_movements_tenant_company_product ON supply.stock_movements USING btree (tenant_id, company_id, product_id);

CREATE INDEX idx_stock_movements_variant ON supply.stock_movements USING btree (product_variant_id) WHERE (product_variant_id IS NOT NULL);

CREATE INDEX idx_stock_movements_warehouse ON supply.stock_movements USING btree (warehouse_id);

CREATE INDEX idx_stock_movements_warehouse_id ON supply.stock_movements USING btree (warehouse_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stock_reservations_active ON supply.stock_reservations USING btree (tenant_id, company_id, product_id, warehouse_id) WHERE ((status = 'active'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_stock_reservations_active_reference ON supply.stock_reservations USING btree (tenant_id, company_id, reference_id, product_id, warehouse_id, COALESCE(product_variant_id, ''::text)) WHERE ((status = 'active'::text) AND (deleted_at IS NULL) AND (reference_id IS NOT NULL) AND (btrim(reference_id) <> ''::text));

CREATE INDEX idx_stock_reservations_expires ON supply.stock_reservations USING btree (expires_at) WHERE ((status = 'active'::text) AND (deleted_at IS NULL));

CREATE INDEX idx_stock_reservations_product ON supply.stock_reservations USING btree (product_id);

CREATE INDEX idx_stock_reservations_reference ON supply.stock_reservations USING btree (reference_type, reference_id) WHERE (reference_type IS NOT NULL);

CREATE INDEX idx_stock_reservations_scope ON supply.stock_reservations USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stock_reservations_warehouse ON supply.stock_reservations USING btree (warehouse_id);

CREATE INDEX idx_stock_transfers_from_warehouse ON supply.stock_transfers USING btree (from_warehouse_id);

CREATE INDEX idx_stock_transfers_status ON supply.stock_transfers USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_stock_transfers_to_warehouse ON supply.stock_transfers USING btree (to_warehouse_id);

CREATE INDEX idx_vendor_contracts_tenant_company ON supply.vendor_contracts USING btree (tenant_id, company_id);

CREATE INDEX idx_vendor_quotations_rfq ON supply.vendor_quotations USING btree (rfq_id);

CREATE INDEX idx_vendor_quotations_status ON supply.vendor_quotations USING btree (status);

CREATE INDEX idx_vendor_quotations_tenant_company ON supply.vendor_quotations USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_vendors_company_code_unique ON supply.vendors USING btree (tenant_id, company_id, lower(btrim(vendor_code))) WHERE ((vendor_code IS NOT NULL) AND (btrim(vendor_code) <> ''::text));

CREATE UNIQUE INDEX idx_vendors_company_name_unique ON supply.vendors USING btree (tenant_id, company_id, lower(btrim(name))) WHERE ((archived IS NOT TRUE) AND (btrim(COALESCE(name, ''::text)) <> ''::text));

CREATE INDEX idx_vendors_tenant_company ON supply.vendors USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_warehouses_company_code_unique ON supply.warehouses USING btree (tenant_id, company_id, lower(btrim(code))) WHERE ((deleted_at IS NULL) AND (code IS NOT NULL) AND (btrim(code) <> ''::text));

CREATE INDEX idx_warehouses_tenant_company ON supply.warehouses USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX purchase_orders_owner_supplier_uidx ON supply.purchase_orders USING btree (tenant_id, company_id, supplier_id, id);

CREATE UNIQUE INDEX purchase_orders_tenant_company_id_scope_uidx ON supply.purchase_orders USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX rfqs_owner_scope_uidx ON supply.rfqs USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX stock_counts_owner_scope_uidx ON supply.stock_counts USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX stock_transfers_owner_scope_uidx ON supply.stock_transfers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX uq_stock_adjustments_scope_number ON supply.stock_adjustments USING btree (tenant_id, company_id, adjustment_number) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_purchase_orders_company_number ON supply.purchase_orders USING btree (tenant_id, company_id, order_number) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_rfqs_company_number ON supply.rfqs USING btree (tenant_id, company_id, rfq_number) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_stock_levels_integrity ON supply.stock_levels USING btree (tenant_id, company_id, product_id, product_variant_id, warehouse_id) NULLS NOT DISTINCT WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX vendor_quotations_rfq_supplier_scope_uidx ON supply.vendor_quotations USING btree (tenant_id, company_id, rfq_id, supplier_id, id);

CREATE UNIQUE INDEX vendors_tenant_company_id_scope_uidx ON supply.vendors USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX warehouses_owner_scope_uidx ON supply.warehouses USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX budgets_owner_scope_uidx ON finance.budgets USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX chart_of_accounts_owner_scope_uidx ON finance.chart_of_accounts USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX cost_centers_owner_scope_uidx ON finance.cost_centers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX depreciation_schedules_asset_scope_uidx ON finance.depreciation_schedules USING btree (tenant_id, company_id, asset_id, id);

CREATE UNIQUE INDEX fixed_assets_owner_scope_uidx ON finance.fixed_assets USING btree (tenant_id, company_id, id);

CREATE INDEX idx_asset_categories_tenant_company ON finance.asset_categories USING btree (tenant_id, company_id);

CREATE INDEX idx_bank_statement_lines_account_date ON finance.bank_statement_lines USING btree (tenant_id, company_id, account_id, statement_date);

CREATE INDEX idx_budget_lines_account ON finance.budget_lines USING btree (tenant_id, company_id, account_id);

CREATE INDEX idx_budget_lines_budget ON finance.budget_lines USING btree (budget_id);

CREATE INDEX idx_budget_lines_tenant_company ON finance.budget_lines USING btree (tenant_id, company_id);

CREATE INDEX idx_budgets_status ON finance.budgets USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_budgets_tenant_company ON finance.budgets USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_chart_of_accounts_parent ON finance.chart_of_accounts USING btree (parent_id) WHERE (parent_id IS NOT NULL);

CREATE INDEX idx_chart_of_accounts_tenant_company ON finance.chart_of_accounts USING btree (tenant_id, company_id);

CREATE INDEX idx_chart_of_accounts_type ON finance.chart_of_accounts USING btree (account_type);

CREATE INDEX idx_cost_centers_parent ON finance.cost_centers USING btree (parent_id) WHERE (parent_id IS NOT NULL);

CREATE INDEX idx_cost_centers_tenant_company ON finance.cost_centers USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_depreciation_entries_tenant_company ON finance.depreciation_entries USING btree (tenant_id, company_id);

CREATE INDEX idx_depreciation_schedules_asset ON finance.depreciation_schedules USING btree (asset_id);

CREATE INDEX idx_depreciation_schedules_tenant_company ON finance.depreciation_schedules USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_exchange_rates_pair_date ON finance.exchange_rates USING btree (tenant_id, company_id, from_currency, to_currency, effective_date) WHERE (deleted_at IS NULL);

CREATE INDEX idx_expenses_expense_date ON finance.expenses USING btree (expense_date) WHERE (expense_date IS NOT NULL);

CREATE INDEX idx_expenses_status ON finance.expenses USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_expenses_status_scope ON finance.expenses USING btree (tenant_id, company_id, status, expense_date DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_expenses_tenant_company ON finance.expenses USING btree (tenant_id, company_id);

CREATE INDEX idx_fiscal_periods_dates ON finance.fiscal_periods USING btree (start_date, end_date);

CREATE INDEX idx_fiscal_periods_fiscal_year ON finance.fiscal_periods USING btree (fiscal_year);

CREATE INDEX idx_fiscal_periods_status ON finance.fiscal_periods USING btree (status);

CREATE INDEX idx_fiscal_periods_tenant_company ON finance.fiscal_periods USING btree (tenant_id, company_id);

CREATE INDEX idx_fixed_assets_status ON finance.fixed_assets USING btree (status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_fixed_assets_tenant_company ON finance.fixed_assets USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_invoice_allocations_idempotency_key ON finance.invoice_allocations USING btree (tenant_id, company_id, idempotency_key) WHERE ((idempotency_key IS NOT NULL) AND (voided_at IS NULL));

CREATE INDEX idx_invoice_allocations_invoice ON finance.invoice_allocations USING btree (tenant_id, company_id, invoice_id);

CREATE INDEX idx_invoice_allocations_live_source ON finance.invoice_allocations USING btree (tenant_id, company_id, source_type, source_id, invoice_id) WHERE (voided_at IS NULL);

CREATE INDEX idx_invoice_allocations_source ON finance.invoice_allocations USING btree (tenant_id, company_id, source_type, source_id);

CREATE INDEX idx_invoices_credited_invoice ON finance.invoices USING btree (tenant_id, company_id, credited_invoice_id) WHERE (credited_invoice_id IS NOT NULL);

CREATE INDEX idx_invoices_customer ON finance.invoices USING btree (customer_id) WHERE (customer_id IS NOT NULL);

CREATE INDEX idx_invoices_customer_id ON finance.invoices USING btree (customer_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_invoices_direct_recent ON finance.invoices USING btree (tenant_id, company_id, COALESCE(invoice_date, created_at) DESC) WHERE ((deleted_at IS NULL) AND (sale_id IS NULL));

CREATE INDEX idx_invoices_due_at ON finance.invoices USING btree (due_at) WHERE (due_at IS NOT NULL);

CREATE INDEX idx_invoices_fts_number ON finance.invoices USING gin (to_tsvector('simple'::regconfig, COALESCE(invoice_number, ''::text)));

CREATE INDEX idx_invoices_issued_at ON finance.invoices USING btree (issued_at) WHERE (issued_at IS NOT NULL);

CREATE INDEX idx_invoices_list_scope ON finance.invoices USING btree (tenant_id, company_id, created_at DESC, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_invoices_sale ON finance.invoices USING btree (sale_id) WHERE (sale_id IS NOT NULL);

CREATE INDEX idx_invoices_status ON finance.invoices USING btree (status);

CREATE INDEX idx_invoices_status_due_at ON finance.invoices USING btree (tenant_id, company_id, status, due_at) WHERE (deleted_at IS NULL);

CREATE INDEX idx_invoices_subscription ON finance.invoices USING btree (tenant_id, company_id, subscription_id) WHERE ((subscription_id IS NOT NULL) AND (deleted_at IS NULL));

CREATE INDEX idx_invoices_supplier ON finance.invoices USING btree (supplier_id) WHERE (supplier_id IS NOT NULL);

CREATE INDEX idx_invoices_tenant_company ON finance.invoices USING btree (tenant_id, company_id);

CREATE INDEX idx_invoices_tenant_company_customer ON finance.invoices USING btree (tenant_id, company_id, customer_id) WHERE (customer_id IS NOT NULL);

CREATE INDEX idx_invoices_tenant_company_deleted ON finance.invoices USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_invoices_tenant_company_deleted_voided ON finance.invoices USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_invoices_tenant_company_payment_status ON finance.invoices USING btree (tenant_id, company_id, payment_status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_invoices_tenant_company_status ON finance.invoices USING btree (tenant_id, company_id, status);

CREATE INDEX idx_invoices_tenant_id_id ON finance.invoices USING btree (tenant_id, id);

CREATE INDEX idx_journal_post_requests_pending ON finance.journal_post_requests USING btree (tenant_id, company_id, created_at) WHERE (status = 'pending'::text);

CREATE INDEX idx_journal_post_requests_source ON finance.journal_post_requests USING btree (tenant_id, company_id, source_type, status, created_at);

CREATE INDEX idx_journals_company_date ON finance.journals USING btree (tenant_id, company_id, journal_date) WHERE (deleted_at IS NULL);

CREATE INDEX idx_journals_recurring_due ON finance.journals USING btree (recurring_next_date) WHERE (is_recurring AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_journals_recurring_source_period ON finance.journals USING btree (tenant_id, company_id, recurring_source_id, recurring_period) WHERE ((recurring_source_id IS NOT NULL) AND (deleted_at IS NULL));

CREATE INDEX idx_journals_reference ON finance.journals USING btree (tenant_id, company_id, reference_type, reference_id) WHERE ((deleted_at IS NULL) AND (reference_id IS NOT NULL));

CREATE INDEX idx_journals_status ON finance.journals USING btree (status);

CREATE INDEX idx_journals_tenant_company ON finance.journals USING btree (tenant_id, company_id);

CREATE INDEX idx_journals_tenant_company_deleted ON finance.journals USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_journals_tenant_id_id ON finance.journals USING btree (tenant_id, id);

CREATE INDEX idx_payments_customer ON finance.payments USING btree (customer_id) WHERE (customer_id IS NOT NULL);

CREATE INDEX idx_payments_invoice_reference ON finance.payments USING btree (reference_id) WHERE ((deleted_at IS NULL) AND (reference_type = 'invoice'::text));

CREATE INDEX idx_payments_list_scope ON finance.payments USING btree (tenant_id, company_id, paid_at DESC NULLS LAST, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_payments_open_gateway_refunds ON finance.payments USING btree (tenant_id, company_id) WHERE ((payment_type = ANY (ARRAY['void_reversal'::text, 'return_refund'::text])) AND (status = 'pending'::text) AND (deleted_at IS NULL));

CREATE INDEX idx_payments_paid_at ON finance.payments USING btree (paid_at) WHERE (paid_at IS NOT NULL);

CREATE INDEX idx_payments_reference ON finance.payments USING btree (reference_type, reference_id);

CREATE INDEX idx_payments_return_refunds_by_sale ON finance.payments USING btree (tenant_id, company_id, reference_id) WHERE ((payment_type = 'return_refund'::text) AND (deleted_at IS NULL));

CREATE INDEX idx_payments_status ON finance.payments USING btree (status) WHERE (status IS NOT NULL);

CREATE INDEX idx_payments_supplier ON finance.payments USING btree (supplier_id) WHERE (supplier_id IS NOT NULL);

CREATE INDEX idx_payments_tenant_company ON finance.payments USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_tax_entries_document_rule_unique ON finance.tax_entries USING btree (tenant_id, COALESCE(company_id, ''::text), entity_type, entity_id, tax_rule_id) WHERE ((status <> 'voided'::text) AND (tax_rule_id IS NOT NULL));

CREATE INDEX idx_tax_entries_entity ON finance.tax_entries USING btree (entity_type, entity_id);

CREATE INDEX idx_tax_entries_entity_created ON finance.tax_entries USING btree (tenant_id, entity_type, entity_id, created_at DESC);

CREATE INDEX idx_tax_entries_status ON finance.tax_entries USING btree (tenant_id, status) WHERE (voided_at IS NULL);

CREATE INDEX idx_tax_entries_tax_rule_id ON finance.tax_entries USING btree (tax_rule_id) WHERE (tax_rule_id IS NOT NULL);

CREATE INDEX idx_tax_entries_tenant ON finance.tax_entries USING btree (tenant_id);

CREATE INDEX idx_tax_entries_tenant_company ON finance.tax_entries USING btree (tenant_id, company_id);

CREATE INDEX idx_tax_reports_tenant_company ON finance.tax_reports USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_tax_rules_tenant_company ON finance.tax_rules USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_tax_zones_tenant_company ON finance.tax_zones USING btree (tenant_id, company_id);

CREATE INDEX idx_transaction_ledgers_account ON finance.transaction_ledgers USING btree (account_id);

CREATE INDEX idx_transaction_ledgers_account_scope ON finance.transaction_ledgers USING btree (account_id, tenant_id, company_id, transaction_date DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_transaction_ledgers_journal ON finance.transaction_ledgers USING btree (journal_id);

CREATE INDEX idx_transaction_ledgers_tenant_company_date ON finance.transaction_ledgers USING btree (tenant_id, company_id, transaction_date DESC) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX invoices_owner_scope_uidx ON finance.invoices USING btree (tenant_id, company_id, id);

CREATE INDEX invoices_sales_order_id_idx ON finance.invoices USING btree (sales_order_id) WHERE (sales_order_id IS NOT NULL);

CREATE UNIQUE INDEX invoices_sales_order_scope_uidx ON finance.invoices USING btree (tenant_id, company_id, sales_order_id, id);

CREATE UNIQUE INDEX journals_owner_scope_uidx ON finance.journals USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX tax_rules_owner_scope_uidx ON finance.tax_rules USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX tax_zones_owner_scope_uidx ON finance.tax_zones USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX transaction_ledgers_owner_scope_uidx ON finance.transaction_ledgers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX uq_bank_statement_lines_hash ON finance.bank_statement_lines USING btree (tenant_id, company_id, account_id, line_hash);

CREATE UNIQUE INDEX uq_bank_statement_lines_ledger ON finance.bank_statement_lines USING btree (tenant_id, ledger_id) WHERE (ledger_id IS NOT NULL);

CREATE UNIQUE INDEX uq_depreciation_entries_schedule_period ON finance.depreciation_entries USING btree (tenant_id, schedule_id, period_label) WHERE (status = 'posted'::text);

CREATE UNIQUE INDEX uq_depreciation_schedules_active_asset ON finance.depreciation_schedules USING btree (tenant_id, company_id, asset_id) WHERE (status = 'active'::text);

CREATE UNIQUE INDEX uq_tax_reports_period ON finance.tax_reports USING btree (tenant_id, company_id, report_type, period_start, period_end) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX uq_tax_zones_default_per_company ON finance.tax_zones USING btree (tenant_id, COALESCE(company_id, ''::text)) WHERE (is_default AND (NOT COALESCE(archived, false)));

CREATE UNIQUE INDEX ux_chart_of_accounts_company_code ON finance.chart_of_accounts USING btree (tenant_id, company_id, account_code) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_cost_centers_company_code ON finance.cost_centers USING btree (tenant_id, company_id, lower(btrim(code))) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_currencies_tenant_code ON finance.currencies USING btree (tenant_id, code) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_fixed_assets_company_code ON finance.fixed_assets USING btree (tenant_id, company_id, lower(btrim(asset_code))) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_invoices_company_invoice_number ON finance.invoices USING btree (company_id, invoice_number) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_invoices_external_ref ON finance.invoices USING btree (tenant_id, company_id, external_source, external_ref) WHERE (external_ref IS NOT NULL);

CREATE UNIQUE INDEX ux_journals_dedupe_key ON finance.journals USING btree (tenant_id, company_id, dedupe_key) WHERE ((deleted_at IS NULL) AND (dedupe_key IS NOT NULL));

CREATE UNIQUE INDEX ux_tax_rules_zone_name ON finance.tax_rules USING btree (tenant_id, company_id, tax_zone_id, lower(btrim(name))) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX ux_tax_zones_company_name ON finance.tax_zones USING btree (tenant_id, COALESCE(company_id, ''::text), lower(btrim(name)));

CREATE UNIQUE INDEX benefit_plans_owner_scope_uidx ON people.benefit_plans USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX commission_entries_owner_scope_uidx ON people.commission_entries USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX commission_rules_owner_scope_uidx ON people.commission_rules USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX departments_owner_scope_uidx ON people.departments USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX employees_tenant_company_id_scope_uidx ON people.employees USING btree (tenant_id, company_id, id);

CREATE INDEX idx_attendance_archived ON people.attendance USING btree (tenant_id, company_id) WHERE ((archived = false) AND (deleted_at IS NULL));

CREATE INDEX idx_attendance_company_date ON people.attendance USING btree (company_id, work_date);

CREATE INDEX idx_attendance_employee_date ON people.attendance USING btree (employee_id, work_date);

CREATE INDEX idx_attendance_employee_status ON people.attendance USING btree (tenant_id, company_id, employee_id, status) WHERE (deleted_at IS NULL);

CREATE INDEX idx_benefit_enrollments_employee ON people.benefit_enrollments USING btree (employee_id);

CREATE INDEX idx_benefit_enrollments_plan ON people.benefit_enrollments USING btree (benefit_plan_id);

CREATE INDEX idx_benefit_enrollments_tenant_company ON people.benefit_enrollments USING btree (tenant_id, company_id);

CREATE INDEX idx_benefit_plans_tenant_company ON people.benefit_plans USING btree (tenant_id, company_id);

CREATE INDEX idx_commission_entries_sale ON people.commission_entries USING btree (tenant_id, company_id, sale_id) WHERE (sale_id IS NOT NULL);

CREATE INDEX idx_commission_entries_tenant_company ON people.commission_entries USING btree (tenant_id, company_id);

CREATE INDEX idx_commission_rules_tenant_company ON people.commission_rules USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_company_holidays_company_date ON people.company_holidays USING btree (tenant_id, company_id, holiday_date) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_departments_company_code_unique ON people.departments USING btree (tenant_id, company_id, lower(btrim(code))) WHERE ((code IS NOT NULL) AND (btrim(code) <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_departments_tenant_company ON people.departments USING btree (tenant_id, company_id);

CREATE INDEX idx_employee_salary_components_employee ON people.employee_salary_components USING btree (employee_id);

CREATE INDEX idx_employee_salary_components_tenant_company ON people.employee_salary_components USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_employee_salary_components_unique ON people.employee_salary_components USING btree (salary_component_id, employee_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_employees_badge_id_company_active ON people.employees USING btree (tenant_id, company_id, badge_id) WHERE ((badge_id IS NOT NULL) AND (badge_id <> ''::text) AND (company_id IS NOT NULL));

CREATE UNIQUE INDEX idx_employees_company_email_unique ON people.employees USING btree (tenant_id, company_id, lower(btrim(email))) WHERE ((email IS NOT NULL) AND (btrim(email) <> ''::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_employees_company_number_unique ON people.employees USING btree (tenant_id, company_id, lower(btrim(employee_number))) WHERE ((employee_number IS NOT NULL) AND (btrim(employee_number) <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_employees_fts_email ON people.employees USING gin (to_tsvector('simple'::regconfig, COALESCE(email, ''::text)));

CREATE INDEX idx_employees_fts_name ON people.employees USING gin (to_tsvector('simple'::regconfig, ((COALESCE(first_name, ''::text) || ' '::text) || COALESCE(last_name, ''::text))));

CREATE INDEX idx_employees_manager ON people.employees USING btree (manager_id) WHERE (manager_id IS NOT NULL);

CREATE INDEX idx_employees_tenant_company ON people.employees USING btree (tenant_id, company_id);

CREATE INDEX idx_employees_tenant_company_deleted ON people.employees USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_employees_tenant_id_id ON people.employees USING btree (tenant_id, id);

CREATE INDEX idx_employees_user_id ON people.employees USING btree (user_id) WHERE ((deleted_at IS NULL) AND (user_id IS NOT NULL));

CREATE UNIQUE INDEX idx_interview_canvas_sessions_guest_token ON people.interview_canvas_sessions USING btree (guest_token);

CREATE INDEX idx_interview_canvas_sessions_tenant ON people.interview_canvas_sessions USING btree (tenant_id, created_at DESC);

CREATE INDEX idx_job_applications_posting ON people.job_applications USING btree (job_posting_id);

CREATE INDEX idx_job_applications_tenant_company ON people.job_applications USING btree (tenant_id, company_id);

CREATE INDEX idx_job_postings_tenant_company ON people.job_postings USING btree (tenant_id, company_id);

CREATE INDEX idx_leave_balance_adjustments_balance ON people.leave_balance_adjustments USING btree (tenant_id, leave_balance_id, created_at);

CREATE INDEX idx_leave_balance_adjustments_employee ON people.leave_balance_adjustments USING btree (tenant_id, company_id, employee_id);

CREATE INDEX idx_leave_balances_employee ON people.leave_balances USING btree (employee_id);

CREATE UNIQUE INDEX idx_leave_balances_employee_type_year ON people.leave_balances USING btree (tenant_id, company_id, employee_id, leave_type_id, year) WHERE (deleted_at IS NULL);

CREATE INDEX idx_leave_balances_tenant_company ON people.leave_balances USING btree (tenant_id, company_id);

CREATE INDEX idx_leave_requests_archived ON people.leave_requests USING btree (tenant_id, company_id) WHERE ((archived = false) AND (deleted_at IS NULL));

CREATE INDEX idx_leave_requests_employee ON people.leave_requests USING btree (employee_id);

CREATE INDEX idx_leave_requests_employee_id ON people.leave_requests USING btree (employee_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_leave_requests_status ON people.leave_requests USING btree (status);

CREATE INDEX idx_leave_types_archived ON people.leave_types USING btree (tenant_id, company_id) WHERE ((archived = false) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX idx_leave_types_company_name_unique ON people.leave_types USING btree (tenant_id, company_id, lower(btrim(name))) WHERE (deleted_at IS NULL);

CREATE INDEX idx_payroll_leave_days_company ON people.payroll_leave_days USING btree (tenant_id, company_id, status);

CREATE INDEX idx_payroll_leave_days_refund_run ON people.payroll_leave_days USING btree (refunded_in_run_id);

CREATE INDEX idx_payroll_leave_days_run ON people.payroll_leave_days USING btree (payroll_run_id);

CREATE INDEX idx_payroll_remittances_company ON people.payroll_remittances USING btree (tenant_id, company_id, payment_date);

CREATE INDEX idx_payroll_runs_status ON people.payroll_runs USING btree (status);

CREATE INDEX idx_payroll_runs_tenant_company ON people.payroll_runs USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_payroll_tax_brackets_company_open_top ON people.payroll_tax_brackets USING btree (tenant_id, company_id) WHERE ((deleted_at IS NULL) AND is_active AND (up_to IS NULL));

CREATE UNIQUE INDEX idx_payroll_tax_brackets_company_up_to ON people.payroll_tax_brackets USING btree (tenant_id, company_id, up_to) WHERE ((deleted_at IS NULL) AND is_active AND (up_to IS NOT NULL));

CREATE INDEX idx_payroll_tax_brackets_tenant_company ON people.payroll_tax_brackets USING btree (tenant_id, company_id);

CREATE INDEX idx_payslip_lines_payslip ON people.payslip_lines USING btree (tenant_id, payslip_id, sort_order);

CREATE INDEX idx_payslips_employee ON people.payslips USING btree (employee_id);

CREATE UNIQUE INDEX idx_payslips_employee_run_unique ON people.payslips USING btree (employee_id, payroll_run_id);

CREATE INDEX idx_payslips_payroll_run_id ON people.payslips USING btree (payroll_run_id);

CREATE INDEX idx_payslips_run ON people.payslips USING btree (payroll_run_id);

CREATE INDEX idx_payslips_tenant_company ON people.payslips USING btree (tenant_id, company_id);

CREATE INDEX idx_performance_goals_employee ON people.performance_goals USING btree (employee_id);

CREATE INDEX idx_performance_goals_tenant_company ON people.performance_goals USING btree (tenant_id, company_id);

CREATE INDEX idx_performance_reviews_employee ON people.performance_reviews USING btree (employee_id);

CREATE INDEX idx_performance_reviews_tenant_company ON people.performance_reviews USING btree (tenant_id, company_id);

CREATE INDEX idx_projects_owner ON people.projects USING btree (owner_id);

CREATE INDEX idx_projects_tenant_company ON people.projects USING btree (tenant_id, company_id);

CREATE INDEX idx_salary_components_active ON people.salary_components USING btree (is_active);

CREATE INDEX idx_salary_components_tenant_company ON people.salary_components USING btree (tenant_id, company_id);

CREATE INDEX idx_schedules_tenant_company ON people.schedules USING btree (tenant_id, company_id);

CREATE INDEX idx_shifts_schedule ON people.shifts USING btree (schedule_id);

CREATE INDEX idx_shifts_tenant_company ON people.shifts USING btree (tenant_id, company_id);

CREATE INDEX idx_time_logs_employee ON people.time_logs USING btree (employee_id);

CREATE INDEX idx_time_logs_task ON people.time_logs USING btree (task_id);

CREATE INDEX idx_time_logs_tenant_company ON people.time_logs USING btree (tenant_id, company_id);

CREATE INDEX idx_timesheet_entries_employee ON people.timesheet_entries USING btree (employee_id);

CREATE INDEX idx_timesheet_entries_tenant_company ON people.timesheet_entries USING btree (tenant_id, company_id);

CREATE INDEX idx_timesheet_entries_timesheet ON people.timesheet_entries USING btree (timesheet_id);

CREATE INDEX idx_timesheet_entries_unpaid ON people.timesheet_entries USING btree (tenant_id, company_id, employee_id) WHERE (paid_in_run_id IS NULL);

CREATE INDEX idx_timesheets_tenant_company ON people.timesheets USING btree (tenant_id, company_id);

CREATE INDEX idx_tip_entries_employee ON people.tip_entries USING btree (employee_id);

CREATE INDEX idx_tip_entries_payout ON people.tip_entries USING btree (tenant_id, company_id, payout_id) WHERE (payout_id IS NOT NULL);

CREATE UNIQUE INDEX idx_tip_entries_sale ON people.tip_entries USING btree (tenant_id, company_id, sale_id) WHERE (sale_id IS NOT NULL);

CREATE INDEX idx_tip_entries_tenant_company ON people.tip_entries USING btree (tenant_id, company_id);

CREATE INDEX idx_tip_entries_unpaid ON people.tip_entries USING btree (tenant_id, company_id, employee_id, tip_date) WHERE (status = 'unpaid'::text);

CREATE INDEX idx_training_courses_tenant_company ON people.training_courses USING btree (tenant_id, company_id);

CREATE INDEX idx_training_enrollments_employee ON people.training_enrollments USING btree (employee_id);

CREATE INDEX idx_training_enrollments_tenant_company ON people.training_enrollments USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX job_applications_external_ref_uidx ON people.job_applications USING btree (tenant_id, external_source, external_id) WHERE ((external_source IS NOT NULL) AND (external_id IS NOT NULL));

CREATE UNIQUE INDEX job_applications_owner_scope_uidx ON people.job_applications USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX job_postings_external_ref_uidx ON people.job_postings USING btree (tenant_id, external_source, external_id) WHERE ((external_source IS NOT NULL) AND (external_id IS NOT NULL));

CREATE UNIQUE INDEX job_postings_owner_scope_uidx ON people.job_postings USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX leave_balances_employee_type_scope_uidx ON people.leave_balances USING btree (tenant_id, company_id, employee_id, leave_type_id, id);

CREATE UNIQUE INDEX leave_balances_owner_scope_uidx ON people.leave_balances USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX leave_requests_employee_scope_uidx ON people.leave_requests USING btree (tenant_id, company_id, employee_id, id);

CREATE UNIQUE INDEX leave_requests_owner_scope_uidx ON people.leave_requests USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX leave_types_owner_scope_uidx ON people.leave_types USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX payroll_runs_owner_scope_uidx ON people.payroll_runs USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX payslips_employee_run_scope_uidx ON people.payslips USING btree (tenant_id, company_id, employee_id, payroll_run_id, id);

CREATE UNIQUE INDEX payslips_owner_scope_uidx ON people.payslips USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX projects_owner_scope_uidx ON people.projects USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX salary_components_owner_scope_uidx ON people.salary_components USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX schedules_owner_scope_uidx ON people.schedules USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX timesheets_employee_scope_uidx ON people.timesheets USING btree (tenant_id, company_id, employee_id, id);

CREATE UNIQUE INDEX timesheets_owner_scope_uidx ON people.timesheets USING btree (tenant_id, company_id, id);

CREATE INDEX tip_entries_cashier_session_scope_idx ON people.tip_entries USING btree (tenant_id, company_id, cashier_session_id) WHERE (cashier_session_id IS NOT NULL);

CREATE INDEX tip_entries_payout_journal_scope_idx ON people.tip_entries USING btree (tenant_id, company_id, payout_journal_id) WHERE (payout_journal_id IS NOT NULL);

CREATE UNIQUE INDEX training_courses_owner_scope_uidx ON people.training_courses USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX uq_benefit_enrollments_active ON people.benefit_enrollments USING btree (benefit_plan_id, employee_id) WHERE ((status = 'active'::text) AND (voided IS NOT TRUE));

CREATE UNIQUE INDEX uq_benefit_plans_company_code ON people.benefit_plans USING btree (tenant_id, company_id, lower(plan_code));

CREATE UNIQUE INDEX uq_commission_entries_return_clawback ON people.commission_entries USING btree (tenant_id, company_id, return_id, source_entry_id) WHERE ((entry_type = 'return_clawback'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX uq_commission_entries_sale_employee_primary ON people.commission_entries USING btree (tenant_id, company_id, sale_id, employee_id) WHERE ((sale_id IS NOT NULL) AND (sale_id <> ''::text) AND (deleted_at IS NULL) AND (entry_type = 'sale'::text));

CREATE UNIQUE INDEX uq_commission_entries_void_clawback ON people.commission_entries USING btree (tenant_id, company_id, source_entry_id) WHERE ((entry_type = 'void_clawback'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX uq_job_applications_employee ON people.job_applications USING btree (employee_id) WHERE (employee_id IS NOT NULL);

CREATE UNIQUE INDEX uq_payroll_leave_days_deducted ON people.payroll_leave_days USING btree (employee_id, leave_day) WHERE (status = 'deducted'::text);

CREATE UNIQUE INDEX uq_payroll_runs_run_number ON people.payroll_runs USING btree (tenant_id, company_id, run_number) WHERE ((status <> 'cancelled'::text) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX uq_training_courses_company_code ON people.training_courses USING btree (tenant_id, company_id, lower(course_code));

CREATE UNIQUE INDEX uq_training_enrollments_open ON people.training_enrollments USING btree (course_id, employee_id) WHERE ((status = ANY (ARRAY['assigned'::text, 'in_progress'::text])) AND (voided IS NOT TRUE));

CREATE UNIQUE INDEX booking_services_owner_scope_uidx ON crm_ops.booking_services USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX comments_owner_scope_uidx ON crm_ops.comments USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX customer_groups_owner_scope_uidx ON crm_ops.customer_groups USING btree (tenant_id, company_id, id);

CREATE INDEX customer_interactions_customer_target_idx ON crm_ops.customer_interactions USING btree (tenant_id, company_id, customer_target_id) WHERE (customer_target_id IS NOT NULL);

CREATE INDEX customer_interactions_employee_target_idx ON crm_ops.customer_interactions USING btree (tenant_id, company_id, employee_target_id) WHERE (employee_target_id IS NOT NULL);

CREATE INDEX customer_interactions_vendor_target_idx ON crm_ops.customer_interactions USING btree (tenant_id, company_id, vendor_target_id) WHERE (vendor_target_id IS NOT NULL);

CREATE UNIQUE INDEX customer_subscriptions_owner_scope_uidx ON crm_ops.customer_subscriptions USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX customers_tenant_company_id_scope_uidx ON crm_ops.customers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX documents_owner_scope_uidx ON crm_ops.documents USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX events_owner_scope_uidx ON crm_ops.events USING btree (tenant_id, company_id, id);

CREATE INDEX idx_appointments_active_service_slot ON crm_ops.appointments USING btree (tenant_id, company_id, btrim(COALESCE(service_id, ''::text)), appointment_start) WHERE (status = ANY (ARRAY['scheduled'::text, 'confirmed'::text]));

CREATE INDEX idx_appointments_active_staff_slot ON crm_ops.appointments USING btree (tenant_id, company_id, btrim(COALESCE(staff_id, ''::text)), appointment_start) WHERE (status = ANY (ARRAY['scheduled'::text, 'confirmed'::text]));

CREATE INDEX idx_appointments_service ON crm_ops.appointments USING btree (service_id);

CREATE INDEX idx_appointments_tenant_company ON crm_ops.appointments USING btree (tenant_id, company_id);

CREATE INDEX idx_booking_services_tenant_company ON crm_ops.booking_services USING btree (tenant_id, company_id);

CREATE INDEX idx_comments_entity ON crm_ops.comments USING btree (entity_type, entity_id);

CREATE INDEX idx_comments_linked_entity ON crm_ops.comments USING btree (linked_entity_type, linked_entity_id);

CREATE INDEX idx_comments_tenant_company ON crm_ops.comments USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_customer_groups_company_name_unique ON crm_ops.customer_groups USING btree (tenant_id, company_id, lower(btrim(name))) WHERE ((name IS NOT NULL) AND (btrim(name) <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_customer_interactions_archived ON crm_ops.customer_interactions USING btree (tenant_id, company_id) WHERE ((archived = false) AND (deleted_at IS NULL));

CREATE INDEX idx_customer_interactions_entity ON crm_ops.customer_interactions USING btree (tenant_id, company_id, entity_type, entity_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_customer_interactions_follow_up ON crm_ops.customer_interactions USING btree (tenant_id, follow_up_at) WHERE ((deleted_at IS NULL) AND (follow_up_at IS NOT NULL));

CREATE INDEX idx_customer_interactions_metadata_gin ON crm_ops.customer_interactions USING gin (metadata jsonb_path_ops);

CREATE INDEX idx_customer_interactions_performed_by ON crm_ops.customer_interactions USING btree (tenant_id, performed_by) WHERE (deleted_at IS NULL);

CREATE INDEX idx_customer_interactions_tenant_company ON crm_ops.customer_interactions USING btree (tenant_id, company_id, created_at DESC) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_customer_segments_company_code_unique ON crm_ops.customer_segments USING btree (tenant_id, company_id, code) WHERE ((code IS NOT NULL) AND (code <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_customer_segments_tenant_company ON crm_ops.customer_segments USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_customer_subscriptions_company_number_unique ON crm_ops.customer_subscriptions USING btree (tenant_id, company_id, upper(btrim(subscription_number))) WHERE ((subscription_number IS NOT NULL) AND (btrim(subscription_number) <> ''::text));

CREATE INDEX idx_customer_subscriptions_cust ON crm_ops.customer_subscriptions USING btree (customer_id);

CREATE INDEX idx_customer_subscriptions_plan ON crm_ops.customer_subscriptions USING btree (plan_id);

CREATE INDEX idx_customer_subscriptions_renewal_scan ON crm_ops.customer_subscriptions USING btree (status, next_billing_date) WHERE (status = ANY (ARRAY['active'::text, 'overdue'::text]));

CREATE INDEX idx_customer_subscriptions_tenant_company ON crm_ops.customer_subscriptions USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_customer_transactions_reference_unique ON crm_ops.customer_transactions USING btree (tenant_id, company_id, ((raw_payload ->> 'reference_type'::text)), ((raw_payload ->> 'reference_id'::text))) WHERE ((deleted_at IS NULL) AND (COALESCE((raw_payload ->> 'reference_id'::text), ''::text) <> ''::text) AND (COALESCE((raw_payload ->> 'reference_type'::text), ''::text) <> ''::text));

CREATE INDEX idx_customer_transactions_tenant_company ON crm_ops.customer_transactions USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_customers_company_phone_unique ON crm_ops.customers USING btree (tenant_id, company_id, phone) WHERE ((phone IS NOT NULL) AND (phone <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_customers_email ON crm_ops.customers USING btree (email) WHERE ((email IS NOT NULL) AND (email <> ''::text));

CREATE INDEX idx_customers_email_trgm ON crm_ops.customers USING gin (email public.gin_trgm_ops) WHERE ((deleted_at IS NULL) AND (email IS NOT NULL) AND (TRIM(BOTH FROM email) <> ''::text));

CREATE INDEX idx_customers_entity_list ON crm_ops.customers USING btree (tenant_id, company_id, created_at DESC, id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_customers_fts_email ON crm_ops.customers USING gin (to_tsvector('simple'::regconfig, COALESCE(email, ''::text)));

CREATE INDEX idx_customers_fts_name ON crm_ops.customers USING gin (to_tsvector('simple'::regconfig, COALESCE(full_name, ''::text)));

CREATE INDEX idx_customers_fts_phone ON crm_ops.customers USING gin (to_tsvector('simple'::regconfig, COALESCE(phone, ''::text)));

CREATE INDEX idx_customers_fullname_trgm ON crm_ops.customers USING gin (full_name public.gin_trgm_ops);

CREATE INDEX idx_customers_fulltext ON crm_ops.customers USING gin (to_tsvector('simple'::regconfig, ((COALESCE(full_name, ''::text) || ' '::text) || COALESCE(email, ''::text))));

CREATE INDEX idx_customers_phone ON crm_ops.customers USING btree (phone) WHERE ((phone IS NOT NULL) AND (phone <> ''::text));

CREATE INDEX idx_customers_phone_trgm ON crm_ops.customers USING gin (phone public.gin_trgm_ops) WHERE ((deleted_at IS NULL) AND (phone IS NOT NULL) AND (TRIM(BOTH FROM phone) <> ''::text));

CREATE INDEX idx_customers_tenant_company ON crm_ops.customers USING btree (tenant_id, company_id);

CREATE INDEX idx_customers_tenant_company_deleted ON crm_ops.customers USING btree (tenant_id, company_id, deleted_at);

CREATE INDEX idx_customers_tenant_company_deleted_archived ON crm_ops.customers USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_customers_tenant_email ON crm_ops.customers USING btree (tenant_id, email) WHERE ((email IS NOT NULL) AND (email <> ''::text) AND (deleted_at IS NULL));

CREATE INDEX idx_customers_tenant_id_id ON crm_ops.customers USING btree (tenant_id, id);

CREATE UNIQUE INDEX idx_customers_user_id_active_unique ON crm_ops.customers USING btree (user_id) WHERE ((user_id IS NOT NULL) AND (user_id <> ''::text) AND (COALESCE(deleted_at) IS NULL));

CREATE INDEX idx_document_versions_document_id ON crm_ops.document_versions USING btree (document_id);

CREATE INDEX idx_documents_polymorphic_link ON crm_ops.documents USING btree (entity_type, entity_id) WHERE ((entity_type IS NOT NULL) AND (entity_id IS NOT NULL));

CREATE INDEX idx_event_sessions_event ON crm_ops.event_sessions USING btree (event_id);

CREATE UNIQUE INDEX idx_event_sessions_event_code_unique ON crm_ops.event_sessions USING btree (tenant_id, company_id, event_id, upper(btrim(session_code))) WHERE ((session_code IS NOT NULL) AND (btrim(session_code) <> ''::text));

CREATE INDEX idx_event_sessions_tenant_company ON crm_ops.event_sessions USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_events_company_code_unique ON crm_ops.events USING btree (tenant_id, company_id, upper(btrim(event_code))) WHERE ((event_code IS NOT NULL) AND (btrim(event_code) <> ''::text));

CREATE INDEX idx_events_tenant_company ON crm_ops.events USING btree (tenant_id, company_id);

CREATE INDEX idx_issued_tickets_event ON crm_ops.issued_tickets USING btree (event_id);

CREATE UNIQUE INDEX idx_issued_tickets_event_code_unique ON crm_ops.issued_tickets USING btree (tenant_id, event_id, btrim(ticket_code)) WHERE (NULLIF(btrim(COALESCE(ticket_code, ''::text)), ''::text) IS NOT NULL);

CREATE INDEX idx_issued_tickets_tenant_company ON crm_ops.issued_tickets USING btree (tenant_id, company_id);

CREATE INDEX idx_issued_tickets_type ON crm_ops.issued_tickets USING btree (ticket_type_id);

CREATE INDEX idx_members_customer ON crm_ops.members USING btree (customer_id);

CREATE INDEX idx_members_tenant_company ON crm_ops.members USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_membership_tiers_company_code_unique ON crm_ops.membership_tiers USING btree (tenant_id, company_id, upper(btrim(tier_code))) WHERE ((tier_code IS NOT NULL) AND (btrim(tier_code) <> ''::text));

CREATE INDEX idx_membership_tiers_tenant_company ON crm_ops.membership_tiers USING btree (tenant_id, company_id);

CREATE INDEX idx_reservations_tenant_company ON crm_ops.reservations USING btree (tenant_id, company_id);

CREATE INDEX idx_reservations_time ON crm_ops.reservations USING btree (reservation_time);

CREATE INDEX idx_subscription_plans_company ON crm_ops.subscription_plans USING btree (company_id);

CREATE INDEX idx_subscription_plans_tenant ON crm_ops.subscription_plans USING btree (tenant_id);

CREATE UNIQUE INDEX idx_support_articles_company_slug_unique ON crm_ops.support_articles USING btree (tenant_id, company_id, lower(btrim(slug))) WHERE ((slug IS NOT NULL) AND (btrim(slug) <> ''::text));

CREATE INDEX idx_support_articles_tenant_company ON crm_ops.support_articles USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_support_cases_company_number_unique ON crm_ops.support_cases USING btree (tenant_id, company_id, upper(btrim(case_number))) WHERE ((case_number IS NOT NULL) AND (btrim(case_number) <> ''::text));

CREATE INDEX idx_support_cases_customer ON crm_ops.support_cases USING btree (customer_id);

CREATE INDEX idx_support_cases_tenant_company ON crm_ops.support_cases USING btree (tenant_id, company_id);

CREATE INDEX idx_table_layouts_tenant_company ON crm_ops.table_layouts USING btree (tenant_id, company_id);

CREATE INDEX idx_tasks_assignee_id ON crm_ops.tasks USING btree (assignee_id);

CREATE INDEX idx_tasks_company_status ON crm_ops.tasks USING btree (tenant_id, company_id, status, created_at DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_tasks_open_scope ON crm_ops.tasks USING btree (tenant_id, company_id, assignee_id, due_at) WHERE ((deleted_at IS NULL) AND (status <> ALL (ARRAY['done'::text, 'cancelled'::text, 'completed'::text])));

CREATE INDEX idx_tasks_severity ON crm_ops.tasks USING btree (tenant_id, severity);

CREATE INDEX idx_ticket_comments_tenant_company ON crm_ops.ticket_comments USING btree (tenant_id, company_id);

CREATE INDEX idx_ticket_comments_ticket ON crm_ops.ticket_comments USING btree (ticket_id);

CREATE INDEX idx_ticket_types_event ON crm_ops.ticket_types USING btree (event_id);

CREATE INDEX idx_ticket_types_tenant_company ON crm_ops.ticket_types USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX idx_tickets_company_number_unique ON crm_ops.tickets USING btree (tenant_id, company_id, upper(btrim(ticket_number))) WHERE ((ticket_number IS NOT NULL) AND (btrim(ticket_number) <> ''::text));

CREATE INDEX idx_tickets_customer ON crm_ops.tickets USING btree (customer_id);

CREATE INDEX idx_tickets_open_list ON crm_ops.tickets USING btree (tenant_id, company_id, status, updated_at DESC) WHERE ((voided IS NOT TRUE) AND (archived IS NOT TRUE));

CREATE INDEX idx_tickets_tenant_company ON crm_ops.tickets USING btree (tenant_id, company_id);

CREATE UNIQUE INDEX kb_bookmarks_scope_document_list_uidx ON crm_ops.kb_bookmarks USING btree (tenant_id, company_id, document_id, list_id);

CREATE INDEX kb_bookmarks_scope_list_created_idx ON crm_ops.kb_bookmarks USING btree (tenant_id, company_id, list_id, created_at DESC);

CREATE UNIQUE INDEX members_member_number_scope_uidx ON crm_ops.members USING btree (tenant_id, company_id, upper(btrim(member_number))) WHERE ((member_number IS NOT NULL) AND (btrim(member_number) <> ''::text));

CREATE UNIQUE INDEX membership_tiers_owner_scope_uidx ON crm_ops.membership_tiers USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX subscription_plans_tenant_id_scope_uidx ON crm_ops.subscription_plans USING btree (tenant_id, id);

CREATE UNIQUE INDEX table_layouts_owner_scope_uidx ON crm_ops.table_layouts USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX tasks_owner_scope_uidx ON crm_ops.tasks USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX ticket_types_event_scope_uidx ON crm_ops.ticket_types USING btree (tenant_id, company_id, event_id, id);

CREATE UNIQUE INDEX tickets_owner_scope_uidx ON crm_ops.tickets USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX dashboard_definitions_owner_scope_uidx ON analytics.dashboard_definitions USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX dashboard_definitions_tenant_id_uidx ON analytics.dashboard_definitions USING btree (tenant_id, id);

CREATE UNIQUE INDEX idx_dashboard_definitions_default_per_owner_key ON analytics.dashboard_definitions USING btree (tenant_id, COALESCE(company_id, ''::text), dashboard_key, COALESCE(role_id, ''::text), COALESCE(user_id, ''::text)) WHERE ((deleted_at IS NULL) AND (is_default = true));

CREATE INDEX idx_dashboard_definitions_role ON analytics.dashboard_definitions USING btree (tenant_id, role_id, dashboard_key) WHERE ((deleted_at IS NULL) AND (role_id IS NOT NULL));

CREATE INDEX idx_dashboard_definitions_tenant_key ON analytics.dashboard_definitions USING btree (tenant_id, dashboard_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_dashboard_widget_instances_definition ON analytics.dashboard_widget_instances USING btree (dashboard_definition_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_dashboard_widget_instances_tenant_key ON analytics.dashboard_widget_instances USING btree (tenant_id, dashboard_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_dashboards_key ON analytics.dashboards USING btree (dashboard_key);

CREATE INDEX idx_dashboards_tenant_company ON analytics.dashboards USING btree (tenant_id, company_id);

CREATE INDEX idx_import_file_metrics_tenant_company_completed ON analytics.import_file_metrics USING btree (tenant_id, company_id, completed_at DESC);

CREATE INDEX idx_import_rejections_tenant_company_created ON analytics.import_rejections USING btree (tenant_id, company_id, created_at DESC);

CREATE INDEX idx_decision_tables_scope ON automation.decision_tables USING btree (tenant_id, company_id, logic_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_logic_bundle_templates_scope ON automation.logic_bundle_templates USING btree (tenant_id, company_id, logic_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_logic_executions_scope ON automation.logic_executions USING btree (tenant_id, company_id, logic_key, created_at DESC);

CREATE INDEX idx_logic_marketplace_templates_key ON automation.logic_marketplace_templates USING btree (logic_key) WHERE ((deleted_at IS NULL) AND (visibility = 'public'::text));

CREATE INDEX idx_logic_process_runs_active_id ON automation.logic_process_runs USING btree (id) WHERE (status = ANY (ARRAY['pending'::text, 'running'::text]));

CREATE UNIQUE INDEX idx_logic_process_runs_idempotency ON automation.logic_process_runs USING btree (tenant_id, company_id, logic_key, idempotency_key) WHERE ((idempotency_key IS NOT NULL) AND (idempotency_key <> ''::text) AND (status = ANY (ARRAY['pending'::text, 'running'::text, 'waiting'::text])));

CREATE INDEX idx_logic_process_runs_scope ON automation.logic_process_runs USING btree (tenant_id, company_id, logic_key, created_at DESC);

CREATE INDEX idx_logic_process_runs_wait_deadline ON automation.logic_process_runs USING btree (wait_deadline) WHERE ((status = 'waiting'::text) AND (wait_deadline IS NOT NULL));

CREATE INDEX idx_platform_logic_templates_logic_key ON automation.platform_logic_templates USING btree (logic_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_platform_workflow_templates_key ON automation.platform_workflow_templates USING btree (template_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_plugin_webhook_dlq_plugin_failed ON automation.plugin_webhook_dead_letters USING btree (plugin_id, failed_at DESC);

CREATE INDEX idx_plugin_webhook_dlq_tenant_failed ON automation.plugin_webhook_dead_letters USING btree (tenant_id, failed_at DESC);

CREATE UNIQUE INDEX idx_serverless_functions_tenant_name ON automation.serverless_functions USING btree (tenant_id, name);

CREATE INDEX idx_template_partials_tenant_company ON automation.template_partials USING btree (tenant_id, company_id);

CREATE INDEX idx_templates_company_category ON automation.templates USING btree (tenant_id, company_id, category);

CREATE INDEX idx_tenant_logic_templates_scope ON automation.tenant_logic_templates USING btree (tenant_id, logic_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_tenant_workflow_templates_scope ON automation.tenant_workflow_templates USING btree (tenant_id, template_key) WHERE (deleted_at IS NULL);

CREATE INDEX idx_webhook_delivery_queue_status_retry ON automation.webhook_delivery_queue USING btree (status, next_retry_at);

CREATE INDEX idx_webhook_logs_tenant_id ON automation.webhook_logs USING btree (tenant_id);

CREATE INDEX idx_webhook_logs_webhook_id ON automation.webhook_logs USING btree (webhook_id);

CREATE INDEX idx_webhook_queue_polling ON automation.webhook_delivery_queue USING btree (status, next_retry_at) WHERE (deleted_at IS NULL);

CREATE INDEX idx_webhooks_tenant_id ON automation.webhooks USING btree (tenant_id);

CREATE INDEX idx_workflow_bot_triggers_bot ON automation.workflow_bot_triggers USING btree (bot_id);

CREATE INDEX idx_workflow_bot_triggers_provider ON automation.workflow_bot_triggers USING btree (provider);

CREATE INDEX idx_workflow_bots_provider ON automation.workflow_bots USING btree (provider) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_bots_scope ON automation.workflow_bots USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_collaborators_scope ON automation.workflow_collaborators USING btree (tenant_id, company_id);

CREATE INDEX idx_workflow_collaborators_workflow ON automation.workflow_collaborators USING btree (workflow_id);

CREATE INDEX idx_workflow_credentials_scope ON automation.workflow_credentials USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_credentials_type ON automation.workflow_credentials USING btree (type) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_databases_scope ON automation.workflow_databases USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_dataset_items_dataset ON automation.workflow_dataset_items USING btree (dataset_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_dataset_items_fts ON automation.workflow_dataset_items USING gin (search_vector);

CREATE INDEX idx_workflow_dataset_items_scope ON automation.workflow_dataset_items USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_datasets_scope ON automation.workflow_datasets USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_email_triggers_email ON automation.workflow_email_triggers USING btree (email_id);

CREATE UNIQUE INDEX idx_workflow_emails_handle ON automation.workflow_emails USING btree (handle) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_emails_scope ON automation.workflow_emails USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_endpoint_triggers_endpoint ON automation.workflow_endpoint_triggers USING btree (endpoint_id);

CREATE INDEX idx_workflow_endpoints_scope ON automation.workflow_endpoints USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_event_trigger_interrupted ON automation.workflow_executions USING btree (updated_at) WHERE ((deleted_at IS NULL) AND (status = 'executing'::text) AND (input_params ? '_erp_event_trigger'::text));

CREATE INDEX idx_workflow_event_trigger_pending ON automation.workflow_executions USING btree (created_at, id) WHERE ((deleted_at IS NULL) AND (status = 'submitted'::text) AND (input_params ? '_erp_event_trigger'::text));

CREATE UNIQUE INDEX idx_workflow_executions_dedup_tenant_company_uidx ON automation.workflow_executions USING btree (tenant_id, company_id, deduplication_key) WHERE (deduplication_key IS NOT NULL);

CREATE INDEX idx_workflow_executions_entity_recent ON automation.workflow_executions USING btree (tenant_id, company_id, entity_type, entity_id, created_at DESC, id DESC) WHERE ((deleted_at IS NULL) AND (entity_type IS NOT NULL));

CREATE INDEX idx_workflow_executions_live_updated ON automation.workflow_executions USING btree (updated_at) WHERE ((deleted_at IS NULL) AND (status = ANY (ARRAY['submitted'::text, 'executing'::text])));

CREATE INDEX idx_workflow_executions_scope_recent ON automation.workflow_executions USING btree (tenant_id, company_id, created_at DESC, id DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_executions_workflow_recent ON automation.workflow_executions USING btree (workflow_id, created_at DESC, id DESC);

CREATE INDEX idx_workflow_feedback_criteria_scope ON automation.workflow_feedback_criteria USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_feedback_criteria_workflow ON automation.workflow_feedback_criteria USING btree (workflow_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_feedback_execution ON automation.workflow_feedback USING btree (execution_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_workflow_feedback_execution_criterion ON automation.workflow_feedback USING btree (execution_id, criterion_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_feedback_execution_id ON automation.workflow_feedback USING btree (execution_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_feedback_scope ON automation.workflow_feedback USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_workflow_integrations_name_provider ON automation.workflow_integrations USING btree (tenant_id, company_id, name, provider) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_integrations_scope ON automation.workflow_integrations USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_queues_scope ON automation.workflow_queues USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_workflow_run_waits_approval ON automation.workflow_run_waits USING btree (approval_id) WHERE (approval_id IS NOT NULL);

CREATE INDEX idx_workflow_run_waits_due ON automation.workflow_run_waits USING btree (resume_at) WHERE (resume_at IS NOT NULL);

CREATE INDEX idx_workflow_scheduled_triggers_active ON automation.workflow_scheduled_triggers USING btree (active) WHERE (active = true);

CREATE INDEX idx_workflow_scheduled_triggers_scope ON automation.workflow_scheduled_triggers USING btree (tenant_id, company_id);

CREATE INDEX idx_workflow_schemas_scope ON automation.workflow_schemas USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX idx_workflow_secrets_name ON automation.workflow_secrets USING btree (tenant_id, company_id, name) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_secrets_scope ON automation.workflow_secrets USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_shares_link_token ON automation.workflow_shares USING btree (link_token) WHERE ((link_enabled = true) AND (visibility = 'public'::text));

CREATE INDEX idx_workflow_shares_scope ON automation.workflow_shares USING btree (tenant_id, company_id);

CREATE INDEX idx_workflow_shares_workflow ON automation.workflow_shares USING btree (workflow_id);

CREATE UNIQUE INDEX idx_workflow_tags_name ON automation.workflow_tags USING btree (tenant_id, company_id, name) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_tags_scope ON automation.workflow_tags USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflow_templates_scope ON automation.workflow_templates USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflows_created_by ON automation.workflows USING btree (tenant_id, created_by) WHERE ((deleted_at IS NULL) AND (created_by IS NOT NULL));

CREATE INDEX idx_workflows_enabled ON automation.workflows USING btree (enabled) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflows_logic_key ON automation.workflows USING btree (tenant_id, company_id, logic_key) WHERE ((deleted_at IS NULL) AND (logic_key IS NOT NULL));

CREATE INDEX idx_workflows_name ON automation.workflows USING btree (name) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflows_runtime ON automation.workflows USING btree (runtime) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflows_scope ON automation.workflows USING btree (tenant_id, company_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_workflows_template_key ON automation.workflows USING btree (tenant_id, company_id, template_key) WHERE ((deleted_at IS NULL) AND (template_key IS NOT NULL));

CREATE INDEX idx_workflows_trigger ON automation.workflows USING btree (trigger) WHERE (deleted_at IS NULL);

CREATE UNIQUE INDEX platform_logic_templates_logic_key_no_variant_uidx ON automation.platform_logic_templates USING btree (logic_key) WHERE ((variant_key IS NULL) AND (deleted_at IS NULL));

CREATE UNIQUE INDEX uq_templates_default ON automation.templates USING btree (tenant_id, company_id, category) WHERE (is_default AND (deleted_at IS NULL));

CREATE UNIQUE INDEX webhooks_owner_scope_uidx ON automation.webhooks USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX workflow_bots_owner_scope_uidx ON automation.workflow_bots USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX workflow_datasets_owner_scope_uidx ON automation.workflow_datasets USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX workflow_emails_owner_scope_uidx ON automation.workflow_emails USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX workflow_endpoints_owner_scope_uidx ON automation.workflow_endpoints USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX workflow_executions_workflow_scope_uidx ON automation.workflow_executions USING btree (tenant_id, company_id, workflow_id, id);

CREATE UNIQUE INDEX workflow_feedback_criteria_workflow_scope_uidx ON automation.workflow_feedback_criteria USING btree (tenant_id, company_id, workflow_id, id);

CREATE UNIQUE INDEX workflow_queues_owner_scope_uidx ON automation.workflow_queues USING btree (tenant_id, company_id, id);

CREATE UNIQUE INDEX workflows_owner_scope_uidx ON automation.workflows USING btree (tenant_id, company_id, id);

ALTER TABLE ONLY kernel.approval_chains
    ADD CONSTRAINT approval_chains_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.approval_chains
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.approval_token_nonces
    ADD CONSTRAINT approval_token_nonces_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.approval_token_nonces
    ADD CONSTRAINT approval_token_nonces_tenant_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.approval_workflows
    ADD CONSTRAINT approval_workflows_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.approval_workflows
    ADD CONSTRAINT approval_workflows_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.approval_workflows
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.audit_logs
    ADD CONSTRAINT audit_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.audit_logs
    ADD CONSTRAINT audit_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.audit_logs
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.auth_tokens
    ADD CONSTRAINT auth_tokens_tenant_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.auth_tokens
    ADD CONSTRAINT auth_tokens_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.auth_tokens
    ADD CONSTRAINT fk_auth_tokens_user_id FOREIGN KEY (user_id) REFERENCES kernel.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.auth_totp_used_steps
    ADD CONSTRAINT auth_totp_used_steps_user_fkey FOREIGN KEY (user_id) REFERENCES kernel.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.auth_totp_used_steps
    ADD CONSTRAINT auth_totp_used_steps_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.code_revisions
    ADD CONSTRAINT code_revisions_approved_by_user_fkey FOREIGN KEY (approved_by_id) REFERENCES kernel.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY kernel.code_revisions
    ADD CONSTRAINT code_revisions_parent_revision_id_fkey FOREIGN KEY (parent_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY kernel.code_revisions
    ADD CONSTRAINT code_revisions_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_revision_id) REFERENCES kernel.code_revisions(tenant_id, company_id, id);

ALTER TABLE ONLY kernel.code_revisions
    ADD CONSTRAINT code_revisions_submitted_by_user_fkey FOREIGN KEY (submitted_by_id) REFERENCES kernel.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY kernel.companies
    ADD CONSTRAINT companies_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.company_api_keys
    ADD CONSTRAINT company_api_keys_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.company_api_keys
    ADD CONSTRAINT company_api_keys_created_by_fkey FOREIGN KEY (created_by) REFERENCES kernel.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.company_api_keys
    ADD CONSTRAINT company_api_keys_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.company_api_keys
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.company_invitations
    ADD CONSTRAINT company_invitations_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.company_invitations
    ADD CONSTRAINT company_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES kernel.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.company_invitations
    ADD CONSTRAINT company_invitations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.company_invitations
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.company_settings
    ADD CONSTRAINT company_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.company_settings
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.company_settings
    ADD CONSTRAINT fk_company_settings_company_id FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.document_locks
    ADD CONSTRAINT document_locks_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.document_sequences
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.document_sequences
    ADD CONSTRAINT document_sequences_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.document_sequences
    ADD CONSTRAINT document_sequences_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.entity_revisions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.entity_revisions
    ADD CONSTRAINT entity_revisions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.entity_revisions
    ADD CONSTRAINT entity_revisions_rollback_from_id_fkey FOREIGN KEY (rollback_from_id) REFERENCES kernel.entity_revisions(id);

ALTER TABLE ONLY kernel.entity_revisions
    ADD CONSTRAINT entity_revisions_rollback_scope_fkey FOREIGN KEY (tenant_id, company_id, rollback_from_id) REFERENCES kernel.entity_revisions(tenant_id, company_id, id);

ALTER TABLE ONLY kernel.entity_revisions
    ADD CONSTRAINT entity_revisions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.event_outbox_deliveries
    ADD CONSTRAINT event_outbox_deliveries_outbox_id_fkey FOREIGN KEY (outbox_id) REFERENCES kernel.event_outbox(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.event_outbox_deliveries
    ADD CONSTRAINT event_outbox_deliveries_parent_scope_fkey FOREIGN KEY (tenant_id, outbox_id) REFERENCES kernel.event_outbox(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.idempotency_records
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.idempotency_records
    ADD CONSTRAINT idempotency_records_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.idempotency_records
    ADD CONSTRAINT idempotency_records_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.notifications
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.notifications
    ADD CONSTRAINT notifications_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.notifications
    ADD CONSTRAINT notifications_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.permissions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.permissions
    ADD CONSTRAINT permissions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.permissions
    ADD CONSTRAINT permissions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.platform_feature_flag_bundles
    ADD CONSTRAINT platform_feature_flag_bundles_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY kernel.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES kernel.roles(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.role_permissions
    ADD CONSTRAINT role_permissions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.role_templates
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.role_templates
    ADD CONSTRAINT role_templates_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.role_templates
    ADD CONSTRAINT role_templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.roles
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.roles
    ADD CONSTRAINT roles_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.roles
    ADD CONSTRAINT roles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.stripe_customers
    ADD CONSTRAINT stripe_customers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.stripe_invoices
    ADD CONSTRAINT stripe_invoices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.stripe_payment_methods
    ADD CONSTRAINT stripe_payment_methods_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.stripe_subscriptions
    ADD CONSTRAINT stripe_subscriptions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.system_settings
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.system_settings
    ADD CONSTRAINT system_settings_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.system_settings
    ADD CONSTRAINT system_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.tenant_erp_security
    ADD CONSTRAINT tenant_erp_security_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.tenant_modules
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.tenant_modules
    ADD CONSTRAINT tenant_modules_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.tenant_modules
    ADD CONSTRAINT tenant_modules_module_id_fkey FOREIGN KEY (module_id) REFERENCES kernel.modules(id);

ALTER TABLE ONLY kernel.tenant_modules
    ADD CONSTRAINT tenant_modules_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.tenant_plugin_settings
    ADD CONSTRAINT tenant_plugin_settings_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY kernel.tenant_plugin_settings
    ADD CONSTRAINT tenant_plugin_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.tenant_settings
    ADD CONSTRAINT tenant_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.user_preferences
    ADD CONSTRAINT fk_user_preferences_user_id FOREIGN KEY (user_id) REFERENCES kernel.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.user_preferences
    ADD CONSTRAINT user_preferences_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.user_roles
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.user_roles
    ADD CONSTRAINT user_roles_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES kernel.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY kernel.user_roles
    ADD CONSTRAINT user_roles_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES kernel.roles(id);

ALTER TABLE ONLY kernel.user_roles
    ADD CONSTRAINT user_roles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.user_sessions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.user_sessions
    ADD CONSTRAINT user_sessions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY kernel.user_sessions
    ADD CONSTRAINT user_sessions_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, user_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY kernel.user_sessions
    ADD CONSTRAINT user_sessions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.user_sessions
    ADD CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES people.employees(id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT fk_users_customer_id FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id) ON DELETE SET NULL;

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_customer_tenant_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_ops.customers(tenant_id, id) ON DELETE SET NULL (customer_id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_default_company_scope_fkey FOREIGN KEY (default_tenant_id, default_company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_default_tenant_fkey FOREIGN KEY (default_tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_employee_tenant_fkey FOREIGN KEY (tenant_id, employee_id) REFERENCES people.employees(tenant_id, id);

ALTER TABLE ONLY kernel.users
    ADD CONSTRAINT users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT b2b_contracts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT b2b_contracts_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT b2b_contracts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT b2b_contracts_tier_scope_fkey FOREIGN KEY (tenant_id, company_id, tier_id) REFERENCES commerce.b2b_tiers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT fk_b2b_contracts_customer FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.b2b_contracts
    ADD CONSTRAINT fk_b2b_contracts_tier FOREIGN KEY (tier_id) REFERENCES commerce.b2b_tiers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.b2b_tiers
    ADD CONSTRAINT b2b_tiers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.b2b_tiers
    ADD CONSTRAINT b2b_tiers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.b2b_tiers
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.brands
    ADD CONSTRAINT brands_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.brands
    ADD CONSTRAINT brands_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.brands
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, cashier_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_reason_id_fkey FOREIGN KEY (reason_id) REFERENCES commerce.cash_transaction_reasons(id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_register_id_fkey FOREIGN KEY (register_id) REFERENCES commerce.registers(id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_session_id_fkey FOREIGN KEY (session_id) REFERENCES commerce.cashier_sessions(id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT cash_movements_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.cash_movements
    ADD CONSTRAINT fk_cash_movements_cashier_id FOREIGN KEY (cashier_id) REFERENCES people.employees(id);

ALTER TABLE ONLY commerce.cash_transaction_reasons
    ADD CONSTRAINT cash_transaction_reasons_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.cash_transaction_reasons
    ADD CONSTRAINT cash_transaction_reasons_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.cash_transaction_reasons
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_cashier_id_fkey FOREIGN KEY (cashier_id) REFERENCES people.employees(id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, cashier_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_session_id_fkey FOREIGN KEY (session_id) REFERENCES commerce.cashier_sessions(id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT cashier_ledgers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.cashier_ledgers
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_cashier_id_fkey FOREIGN KEY (cashier_id) REFERENCES people.employees(id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, cashier_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_register_id_fkey FOREIGN KEY (register_id) REFERENCES commerce.registers(id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT cashier_sessions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.cashier_sessions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.categories
    ADD CONSTRAINT categories_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.categories
    ADD CONSTRAINT categories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES commerce.categories(id);

ALTER TABLE ONLY commerce.categories
    ADD CONSTRAINT categories_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_id) REFERENCES commerce.categories(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.categories
    ADD CONSTRAINT categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.categories
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_coupon_scope_fkey FOREIGN KEY (tenant_id, company_id, coupon_id) REFERENCES commerce.coupons(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.coupons
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.coupons
    ADD CONSTRAINT coupons_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.coupons
    ADD CONSTRAINT coupons_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_register_id_fkey FOREIGN KEY (register_id) REFERENCES commerce.registers(id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_session_id_fkey FOREIGN KEY (session_id) REFERENCES commerce.cashier_sessions(id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.end_of_day_snapshots
    ADD CONSTRAINT end_of_day_snapshots_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT gift_card_pins_card_company_fkey FOREIGN KEY (tenant_id, company_id, gift_card_id) REFERENCES commerce.gift_cards(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT gift_card_pins_card_tenant_fkey FOREIGN KEY (tenant_id, gift_card_id) REFERENCES commerce.gift_cards(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT gift_card_pins_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT gift_card_pins_gift_card_id_fkey FOREIGN KEY (gift_card_id) REFERENCES commerce.gift_cards(id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.gift_card_pins
    ADD CONSTRAINT gift_card_pins_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_card_scope_fkey FOREIGN KEY (tenant_id, company_id, gift_card_id) REFERENCES commerce.gift_cards(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_gift_card_id_fkey FOREIGN KEY (gift_card_id) REFERENCES commerce.gift_cards(id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.gift_cards
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.gift_cards
    ADD CONSTRAINT gift_cards_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.gift_cards
    ADD CONSTRAINT gift_cards_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY commerce.gift_cards
    ADD CONSTRAINT gift_cards_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.gift_cards
    ADD CONSTRAINT gift_cards_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT fk_loyalty_accounts_customer FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT fk_loyalty_accounts_tier FOREIGN KEY (tier_id) REFERENCES crm_ops.membership_tiers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.loyalty_accounts
    ADD CONSTRAINT loyalty_accounts_tier_scope_fkey FOREIGN KEY (tenant_id, company_id, tier_id) REFERENCES crm_ops.membership_tiers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT fk_loyalty_ledgers_account FOREIGN KEY (account_id) REFERENCES commerce.loyalty_accounts(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT fk_loyalty_ledgers_customer FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT loyalty_ledgers_account_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id, account_id) REFERENCES commerce.loyalty_accounts(tenant_id, company_id, customer_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT loyalty_ledgers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT loyalty_ledgers_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT loyalty_ledgers_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY commerce.loyalty_ledgers
    ADD CONSTRAINT loyalty_ledgers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.loyalty_programs
    ADD CONSTRAINT loyalty_programs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.loyalty_programs
    ADD CONSTRAINT loyalty_programs_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.loyalty_programs
    ADD CONSTRAINT loyalty_programs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.loyalty_rewards
    ADD CONSTRAINT loyalty_rewards_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.loyalty_rewards
    ADD CONSTRAINT loyalty_rewards_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.loyalty_rewards
    ADD CONSTRAINT loyalty_rewards_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.migration_000093_coupon_discount_type_backup
    ADD CONSTRAINT migration_000093_coupon_discount_type_backup_coupon_id_fkey FOREIGN KEY (coupon_id) REFERENCES commerce.coupons(id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.packages
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.packages
    ADD CONSTRAINT packages_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.packages
    ADD CONSTRAINT packages_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_cashier_tenant_fkey FOREIGN KEY (tenant_id, cashier_id) REFERENCES kernel.users(tenant_id, id) ON DELETE SET NULL (cashier_id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_recalled_by_register_id_fkey FOREIGN KEY (recalled_by_register_id) REFERENCES commerce.registers(id) ON DELETE SET NULL;

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_recalled_register_scope_fkey FOREIGN KEY (tenant_id, company_id, recalled_by_register_id) REFERENCES commerce.registers(tenant_id, company_id, id) ON DELETE SET NULL (recalled_by_register_id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_register_id_fkey FOREIGN KEY (register_id) REFERENCES commerce.registers(id) ON DELETE SET NULL;

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id) ON DELETE SET NULL (register_id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_session_id_fkey FOREIGN KEY (session_id) REFERENCES commerce.cashier_sessions(id) ON DELETE SET NULL;

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id) ON DELETE SET NULL (session_id);

ALTER TABLE ONLY commerce.parked_orders
    ADD CONSTRAINT parked_orders_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.pos_audit_log
    ADD CONSTRAINT pos_audit_log_device_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, device_id) REFERENCES commerce.pos_devices(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.pos_audit_log
    ADD CONSTRAINT pos_audit_log_device_scope_fkey FOREIGN KEY (tenant_id, company_id, device_id) REFERENCES commerce.pos_devices(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_audit_log
    ADD CONSTRAINT pos_audit_log_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_devices
    ADD CONSTRAINT pos_devices_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_tenant_security
    ADD CONSTRAINT pos_tenant_security_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_default_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, default_customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_last_register_scope_fkey FOREIGN KEY (tenant_id, company_id, last_used_register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_register_id_fkey FOREIGN KEY (register_id) REFERENCES commerce.registers(id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_terminal_configs
    ADD CONSTRAINT pos_terminal_configs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.pos_user_activity
    ADD CONSTRAINT pos_user_activity_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.pos_user_activity
    ADD CONSTRAINT pos_user_activity_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT price_histories_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT price_histories_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT price_histories_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT price_histories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.price_histories
    ADD CONSTRAINT price_histories_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY commerce.price_lists
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.price_lists
    ADD CONSTRAINT price_lists_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.price_lists
    ADD CONSTRAINT price_lists_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.product_attributes
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.product_attributes
    ADD CONSTRAINT product_attributes_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.product_attributes
    ADD CONSTRAINT product_attributes_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY commerce.product_attributes
    ADD CONSTRAINT product_attributes_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.product_attributes
    ADD CONSTRAINT product_attributes_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.product_barcodes
    ADD CONSTRAINT product_barcodes_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.product_barcodes
    ADD CONSTRAINT product_barcodes_variant_owner_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT fk_product_variants_warehouse FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.product_variants
    ADD CONSTRAINT product_variants_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES commerce.brands(id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_brand_scope_fkey FOREIGN KEY (tenant_id, company_id, brand_id) REFERENCES commerce.brands(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES commerce.categories(id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_category_scope_fkey FOREIGN KEY (tenant_id, company_id, category_id) REFERENCES commerce.categories(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_default_price_list_scope_fkey FOREIGN KEY (tenant_id, company_id, default_price_list_id) REFERENCES commerce.price_lists(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.products
    ADD CONSTRAINT products_vendor_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.promotions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.promotions
    ADD CONSTRAINT promotions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.promotions
    ADD CONSTRAINT promotions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT quotations_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT quotations_converted_order_scope_fkey FOREIGN KEY (tenant_id, company_id, id, sales_order_id) REFERENCES commerce.sales_orders(tenant_id, company_id, quotation_id, id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT quotations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT quotations_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.quotations
    ADD CONSTRAINT quotations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.receipt_templates
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.receipt_templates
    ADD CONSTRAINT receipt_templates_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.receipt_templates
    ADD CONSTRAINT receipt_templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.receipts
    ADD CONSTRAINT receipts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT registers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT registers_device_binding_scope_fkey FOREIGN KEY (tenant_id, company_id, id, device_id) REFERENCES commerce.pos_devices(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT registers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT registers_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY commerce.registers
    ADD CONSTRAINT registers_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, cashier_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.returns
    ADD CONSTRAINT returns_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.rma_items
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.rma_items
    ADD CONSTRAINT rma_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.rma_items
    ADD CONSTRAINT rma_items_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.rma_items
    ADD CONSTRAINT rma_items_request_scope_fkey FOREIGN KEY (tenant_id, company_id, rma_request_id) REFERENCES commerce.rma_requests(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.rma_items
    ADD CONSTRAINT rma_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.rma_requests
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.rma_requests
    ADD CONSTRAINT rma_requests_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.rma_requests
    ADD CONSTRAINT rma_requests_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.rma_requests
    ADD CONSTRAINT rma_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.sale_items
    ADD CONSTRAINT sale_items_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY commerce.sale_promotion_claims
    ADD CONSTRAINT sale_promotion_claims_promotion_scope_fkey FOREIGN KEY (tenant_id, company_id, promotion_id) REFERENCES commerce.promotions(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sale_promotion_claims
    ADD CONSTRAINT sale_promotion_claims_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_cashier_id_fkey FOREIGN KEY (cashier_id) REFERENCES people.employees(id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, cashier_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_register_id_fkey FOREIGN KEY (register_id) REFERENCES commerce.registers(id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_session_id_fkey FOREIGN KEY (session_id) REFERENCES commerce.cashier_sessions(id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY commerce.sales
    ADD CONSTRAINT sales_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_converted_invoice_scope_fkey FOREIGN KEY (tenant_id, company_id, id, converted_invoice_id) REFERENCES finance.invoices(tenant_id, company_id, sales_order_id, id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_quotation_scope_fkey FOREIGN KEY (tenant_id, company_id, quotation_id) REFERENCES commerce.quotations(tenant_id, company_id, id);

ALTER TABLE ONLY commerce.sales_orders
    ADD CONSTRAINT sales_orders_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY commerce.unit_of_measures
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY commerce.unit_of_measures
    ADD CONSTRAINT unit_of_measures_base_unit_fkey FOREIGN KEY (base_unit_id) REFERENCES commerce.unit_of_measures(id);

ALTER TABLE ONLY commerce.unit_of_measures
    ADD CONSTRAINT unit_of_measures_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY commerce.unit_of_measures
    ADD CONSTRAINT unit_of_measures_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.batches
    ADD CONSTRAINT batches_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.batches
    ADD CONSTRAINT batches_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.batches
    ADD CONSTRAINT batches_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.batches
    ADD CONSTRAINT batches_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.batches
    ADD CONSTRAINT batches_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.forecast_models
    ADD CONSTRAINT forecast_models_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_model_id_fkey FOREIGN KEY (model_id) REFERENCES supply.forecast_models(id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_model_scope_fkey FOREIGN KEY (tenant_id, company_id, model_id) REFERENCES supply.forecast_models(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.forecast_predictions
    ADD CONSTRAINT forecast_predictions_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_order_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id, purchase_order_id) REFERENCES supply.purchase_orders(tenant_id, company_id, supplier_id, id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.goods_receipts
    ADD CONSTRAINT goods_receipts_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.invoice_stock_documents
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.invoice_stock_documents
    ADD CONSTRAINT invoice_stock_documents_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.landed_costs
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.landed_costs
    ADD CONSTRAINT landed_costs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.landed_costs
    ADD CONSTRAINT landed_costs_goods_receipt_id_fkey FOREIGN KEY (goods_receipt_id) REFERENCES supply.goods_receipts(id);

ALTER TABLE ONLY supply.landed_costs
    ADD CONSTRAINT landed_costs_receipt_scope_fkey FOREIGN KEY (tenant_id, company_id, goods_receipt_id) REFERENCES supply.goods_receipts(tenant_id, company_id, id);

ALTER TABLE ONLY supply.landed_costs
    ADD CONSTRAINT landed_costs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_order_scope_fkey FOREIGN KEY (tenant_id, company_id, purchase_order_id) REFERENCES supply.purchase_orders(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES supply.purchase_orders(id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.purchase_order_items
    ADD CONSTRAINT purchase_order_items_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.purchase_orders
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.purchase_orders
    ADD CONSTRAINT purchase_orders_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.purchase_orders
    ADD CONSTRAINT purchase_orders_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY supply.purchase_orders
    ADD CONSTRAINT purchase_orders_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.purchase_orders
    ADD CONSTRAINT purchase_orders_vendor_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY supply.rfqs
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.rfqs
    ADD CONSTRAINT rfqs_awarded_quotation_scope_fkey FOREIGN KEY (tenant_id, company_id, id, awarded_supplier_id, awarded_quotation_id) REFERENCES supply.vendor_quotations(tenant_id, company_id, rfq_id, supplier_id, id) DEFERRABLE;

ALTER TABLE ONLY supply.rfqs
    ADD CONSTRAINT rfqs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.rfqs
    ADD CONSTRAINT rfqs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES supply.batches(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_batch_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, batch_id) REFERENCES supply.batches(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES supply.purchase_orders(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_purchase_order_scope_fkey FOREIGN KEY (tenant_id, company_id, purchase_order_id) REFERENCES supply.purchase_orders(tenant_id, company_id, id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.serial_numbers
    ADD CONSTRAINT serial_numbers_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_adjustments
    ADD CONSTRAINT stock_adjustments_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES supply.batches(id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_batch_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, batch_id) REFERENCES supply.batches(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_count_scope_fkey FOREIGN KEY (tenant_id, company_id, stock_count_id) REFERENCES supply.stock_counts(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_stock_count_id_fkey FOREIGN KEY (stock_count_id) REFERENCES supply.stock_counts(id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_count_items
    ADD CONSTRAINT stock_count_items_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_counts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_counts
    ADD CONSTRAINT stock_counts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_counts
    ADD CONSTRAINT stock_counts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_counts
    ADD CONSTRAINT stock_counts_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_counts
    ADD CONSTRAINT stock_counts_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_levels
    ADD CONSTRAINT stock_levels_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_batch_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, batch_id) REFERENCES supply.batches(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_to_warehouse_id_fkey FOREIGN KEY (to_warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_to_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, to_warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_movements
    ADD CONSTRAINT stock_movements_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_reservations
    ADD CONSTRAINT stock_reservations_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES supply.batches(id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_batch_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, batch_id) REFERENCES supply.batches(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES commerce.products(id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES commerce.products(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES commerce.product_variants(id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_stock_transfer_id_fkey FOREIGN KEY (stock_transfer_id) REFERENCES supply.stock_transfers(id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_transfer_scope_fkey FOREIGN KEY (tenant_id, company_id, stock_transfer_id) REFERENCES supply.stock_transfers(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id) REFERENCES commerce.product_variants(tenant_id, company_id, product_id, id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_from_warehouse_id_fkey FOREIGN KEY (from_warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_from_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, from_warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_to_warehouse_id_fkey FOREIGN KEY (to_warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY supply.stock_transfers
    ADD CONSTRAINT stock_transfers_to_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, to_warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY supply.vendor_contracts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.vendor_contracts
    ADD CONSTRAINT vendor_contracts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.vendor_contracts
    ADD CONSTRAINT vendor_contracts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.vendor_contracts
    ADD CONSTRAINT vendor_contracts_vendor_scope_fkey FOREIGN KEY (tenant_id, company_id, vendor_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT fk_vendor_quotations_rfq_id FOREIGN KEY (rfq_id) REFERENCES supply.rfqs(id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT vendor_quotations_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT vendor_quotations_rfq_scope_fkey FOREIGN KEY (tenant_id, company_id, rfq_id) REFERENCES supply.rfqs(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT vendor_quotations_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT vendor_quotations_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY supply.vendor_quotations
    ADD CONSTRAINT vendor_quotations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.vendors
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.vendors
    ADD CONSTRAINT vendors_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.vendors
    ADD CONSTRAINT vendors_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY supply.warehouses
    ADD CONSTRAINT warehouses_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY supply.warehouses
    ADD CONSTRAINT warehouses_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY supply.warehouses
    ADD CONSTRAINT warehouses_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.asset_categories
    ADD CONSTRAINT asset_categories_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.asset_categories
    ADD CONSTRAINT asset_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.asset_categories
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_account_id_fkey FOREIGN KEY (account_id) REFERENCES finance.chart_of_accounts(id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_account_scope_fkey FOREIGN KEY (tenant_id, company_id, account_id) REFERENCES finance.chart_of_accounts(tenant_id, company_id, id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_ledger_id_fkey FOREIGN KEY (ledger_id) REFERENCES finance.transaction_ledgers(id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_ledger_scope_fkey FOREIGN KEY (tenant_id, company_id, ledger_id) REFERENCES finance.transaction_ledgers(tenant_id, company_id, id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT bank_statement_lines_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.bank_statement_lines
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_account_id_fkey FOREIGN KEY (account_id) REFERENCES finance.chart_of_accounts(id);

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_account_scope_fkey FOREIGN KEY (tenant_id, company_id, account_id) REFERENCES finance.chart_of_accounts(tenant_id, company_id, id);

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_budget_id_fkey FOREIGN KEY (budget_id) REFERENCES finance.budgets(id) ON DELETE CASCADE;

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_budget_scope_fkey FOREIGN KEY (tenant_id, company_id, budget_id) REFERENCES finance.budgets(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT budget_lines_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.budget_lines
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.budgets
    ADD CONSTRAINT budgets_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.budgets
    ADD CONSTRAINT budgets_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.budgets
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES finance.chart_of_accounts(id);

ALTER TABLE ONLY finance.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_id) REFERENCES finance.chart_of_accounts(tenant_id, company_id, id);

ALTER TABLE ONLY finance.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.chart_of_accounts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.cost_centers
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.cost_centers
    ADD CONSTRAINT cost_centers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.cost_centers
    ADD CONSTRAINT cost_centers_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES finance.cost_centers(id);

ALTER TABLE ONLY finance.cost_centers
    ADD CONSTRAINT cost_centers_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_id) REFERENCES finance.cost_centers(tenant_id, company_id, id);

ALTER TABLE ONLY finance.cost_centers
    ADD CONSTRAINT cost_centers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.currencies
    ADD CONSTRAINT currencies_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.currencies
    ADD CONSTRAINT currencies_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.depreciation_entries
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.depreciation_entries
    ADD CONSTRAINT depreciation_entries_asset_scope_fkey FOREIGN KEY (tenant_id, company_id, asset_id) REFERENCES finance.fixed_assets(tenant_id, company_id, id);

ALTER TABLE ONLY finance.depreciation_entries
    ADD CONSTRAINT depreciation_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.depreciation_entries
    ADD CONSTRAINT depreciation_entries_schedule_asset_scope_fkey FOREIGN KEY (tenant_id, company_id, asset_id, schedule_id) REFERENCES finance.depreciation_schedules(tenant_id, company_id, asset_id, id);

ALTER TABLE ONLY finance.depreciation_entries
    ADD CONSTRAINT depreciation_entries_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.depreciation_schedules
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.depreciation_schedules
    ADD CONSTRAINT depreciation_schedules_asset_scope_fkey FOREIGN KEY (tenant_id, company_id, asset_id) REFERENCES finance.fixed_assets(tenant_id, company_id, id);

ALTER TABLE ONLY finance.depreciation_schedules
    ADD CONSTRAINT depreciation_schedules_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.depreciation_schedules
    ADD CONSTRAINT depreciation_schedules_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.exchange_rates
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.exchange_rates
    ADD CONSTRAINT exchange_rates_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.exchange_rates
    ADD CONSTRAINT exchange_rates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.expenses
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.expenses
    ADD CONSTRAINT expenses_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.expenses
    ADD CONSTRAINT expenses_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.fiscal_periods
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.fiscal_periods
    ADD CONSTRAINT fiscal_periods_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.fiscal_periods
    ADD CONSTRAINT fiscal_periods_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.fixed_assets
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.fixed_assets
    ADD CONSTRAINT fixed_assets_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.fixed_assets
    ADD CONSTRAINT fixed_assets_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.invoice_allocations
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.invoice_allocations
    ADD CONSTRAINT invoice_allocations_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.invoice_allocations
    ADD CONSTRAINT invoice_allocations_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES finance.invoices(id);

ALTER TABLE ONLY finance.invoice_allocations
    ADD CONSTRAINT invoice_allocations_invoice_scope_fkey FOREIGN KEY (tenant_id, company_id, invoice_id) REFERENCES finance.invoices(tenant_id, company_id, id);

ALTER TABLE ONLY finance.invoice_allocations
    ADD CONSTRAINT invoice_allocations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_credited_invoice_id_fkey FOREIGN KEY (credited_invoice_id) REFERENCES finance.invoices(id) ON DELETE RESTRICT;

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_receipt_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id, goods_receipt_id) REFERENCES supply.goods_receipts(tenant_id, company_id, supplier_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_sales_order_scope_fkey FOREIGN KEY (tenant_id, company_id, sales_order_id) REFERENCES commerce.sales_orders(tenant_id, company_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_subscription_scope_fkey FOREIGN KEY (tenant_id, company_id, subscription_id) REFERENCES crm_ops.customer_subscriptions(tenant_id, company_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES supply.warehouses(id);

ALTER TABLE ONLY finance.invoices
    ADD CONSTRAINT invoices_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES supply.warehouses(tenant_id, company_id, id);

ALTER TABLE ONLY finance.journal_post_requests
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.journal_post_requests
    ADD CONSTRAINT journal_post_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.journals
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.journals
    ADD CONSTRAINT journals_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.journals
    ADD CONSTRAINT journals_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY finance.payments
    ADD CONSTRAINT payments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT posting_accounts_account_id_fkey FOREIGN KEY (account_id) REFERENCES finance.chart_of_accounts(id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT posting_accounts_account_scope_fkey FOREIGN KEY (tenant_id, company_id, account_id) REFERENCES finance.chart_of_accounts(tenant_id, company_id, id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT posting_accounts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.posting_accounts
    ADD CONSTRAINT posting_accounts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.tax_entries
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.tax_entries
    ADD CONSTRAINT tax_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.tax_entries
    ADD CONSTRAINT tax_entries_rule_scope_fkey FOREIGN KEY (tenant_id, company_id, tax_rule_id) REFERENCES finance.tax_rules(tenant_id, company_id, id);

ALTER TABLE ONLY finance.tax_entries
    ADD CONSTRAINT tax_entries_tax_rule_id_fkey FOREIGN KEY (tax_rule_id) REFERENCES finance.tax_rules(id);

ALTER TABLE ONLY finance.tax_entries
    ADD CONSTRAINT tax_entries_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.tax_reports
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.tax_reports
    ADD CONSTRAINT tax_reports_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.tax_reports
    ADD CONSTRAINT tax_reports_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.tax_rules
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.tax_rules
    ADD CONSTRAINT tax_rules_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.tax_rules
    ADD CONSTRAINT tax_rules_tax_zone_scope_fkey FOREIGN KEY (tenant_id, company_id, tax_zone_id) REFERENCES finance.tax_zones(tenant_id, company_id, id);

ALTER TABLE ONLY finance.tax_rules
    ADD CONSTRAINT tax_rules_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.tax_zones
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.tax_zones
    ADD CONSTRAINT tax_zones_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.tax_zones
    ADD CONSTRAINT tax_zones_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_account_id_fkey FOREIGN KEY (account_id) REFERENCES finance.chart_of_accounts(id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_account_scope_fkey FOREIGN KEY (tenant_id, company_id, account_id) REFERENCES finance.chart_of_accounts(tenant_id, company_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, cashier_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_journal_id_fkey FOREIGN KEY (journal_id) REFERENCES finance.journals(id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_journal_scope_fkey FOREIGN KEY (tenant_id, company_id, journal_id) REFERENCES finance.journals(tenant_id, company_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES commerce.registers(tenant_id, company_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_session_register_scope_fkey FOREIGN KEY (tenant_id, company_id, register_id, session_id) REFERENCES commerce.cashier_sessions(tenant_id, company_id, register_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supply.vendors(id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_supplier_scope_fkey FOREIGN KEY (tenant_id, company_id, supplier_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY finance.transaction_ledgers
    ADD CONSTRAINT transaction_ledgers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT attendance_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT attendance_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT attendance_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT attendance_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.attendance
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_benefit_plan_id_fkey FOREIGN KEY (benefit_plan_id) REFERENCES people.benefit_plans(id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_plan_scope_fkey FOREIGN KEY (tenant_id, company_id, benefit_plan_id) REFERENCES people.benefit_plans(tenant_id, company_id, id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT benefit_enrollments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.benefit_enrollments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.benefit_plans
    ADD CONSTRAINT benefit_plans_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.benefit_plans
    ADD CONSTRAINT benefit_plans_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.benefit_plans
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_return_scope_fkey FOREIGN KEY (tenant_id, company_id, return_id) REFERENCES commerce.returns(tenant_id, company_id, id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_rule_scope_fkey FOREIGN KEY (tenant_id, company_id, commission_rule_id) REFERENCES people.commission_rules(tenant_id, company_id, id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES commerce.sales(id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_sale_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES commerce.sales(tenant_id, company_id, id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_source_scope_fkey FOREIGN KEY (tenant_id, company_id, source_entry_id) REFERENCES people.commission_entries(tenant_id, company_id, id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT commission_entries_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.commission_entries
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.commission_rules
    ADD CONSTRAINT commission_rules_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.commission_rules
    ADD CONSTRAINT commission_rules_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.commission_rules
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.company_holidays
    ADD CONSTRAINT company_holidays_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.company_holidays
    ADD CONSTRAINT company_holidays_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.company_holidays
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT departments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT departments_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT departments_manager_scope_fkey FOREIGN KEY (tenant_id, company_id, manager_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT departments_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_department_id) REFERENCES people.departments(tenant_id, company_id, id);

ALTER TABLE ONLY people.departments
    ADD CONSTRAINT departments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_component_scope_fkey FOREIGN KEY (tenant_id, company_id, salary_component_id) REFERENCES people.salary_components(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_salary_component_id_fkey FOREIGN KEY (salary_component_id) REFERENCES people.salary_components(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.employee_salary_components
    ADD CONSTRAINT employee_salary_components_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_department_scope_fkey FOREIGN KEY (tenant_id, company_id, department_id) REFERENCES people.departments(tenant_id, company_id, id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_manager_scope_fkey FOREIGN KEY (tenant_id, company_id, manager_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_user_id_fkey FOREIGN KEY (user_id) REFERENCES kernel.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY people.employees
    ADD CONSTRAINT employees_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE SET NULL (user_id);

ALTER TABLE ONLY people.interview_canvas_sessions
    ADD CONSTRAINT interview_canvas_sessions_application_scope_fkey FOREIGN KEY (tenant_id, company_id, job_application_id) REFERENCES people.job_applications(tenant_id, company_id, id) ON DELETE SET NULL (job_application_id);

ALTER TABLE ONLY people.interview_canvas_sessions
    ADD CONSTRAINT interview_canvas_sessions_job_application_id_fkey FOREIGN KEY (job_application_id) REFERENCES people.job_applications(id) ON DELETE SET NULL;

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_job_posting_id_fkey FOREIGN KEY (job_posting_id) REFERENCES people.job_postings(id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_posting_scope_fkey FOREIGN KEY (tenant_id, company_id, job_posting_id) REFERENCES people.job_postings(tenant_id, company_id, id);

ALTER TABLE ONLY people.job_applications
    ADD CONSTRAINT job_applications_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.job_postings
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.job_postings
    ADD CONSTRAINT job_postings_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.job_postings
    ADD CONSTRAINT job_postings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_balance_pair_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, leave_type_id, leave_balance_id) REFERENCES people.leave_balances(tenant_id, company_id, employee_id, leave_type_id, id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_leave_balance_id_fkey FOREIGN KEY (leave_balance_id) REFERENCES people.leave_balances(id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_leave_type_id_fkey FOREIGN KEY (leave_type_id) REFERENCES people.leave_types(id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.leave_balance_adjustments
    ADD CONSTRAINT leave_balance_adjustments_type_scope_fkey FOREIGN KEY (tenant_id, company_id, leave_type_id) REFERENCES people.leave_types(tenant_id, company_id, id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_leave_type_id_fkey FOREIGN KEY (leave_type_id) REFERENCES people.leave_types(id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.leave_balances
    ADD CONSTRAINT leave_balances_type_scope_fkey FOREIGN KEY (tenant_id, company_id, leave_type_id) REFERENCES people.leave_types(tenant_id, company_id, id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_leave_type_id_fkey FOREIGN KEY (leave_type_id) REFERENCES people.leave_types(id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.leave_requests
    ADD CONSTRAINT leave_requests_type_scope_fkey FOREIGN KEY (tenant_id, company_id, leave_type_id) REFERENCES people.leave_types(tenant_id, company_id, id);

ALTER TABLE ONLY people.leave_types
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.leave_types
    ADD CONSTRAINT leave_types_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.leave_types
    ADD CONSTRAINT leave_types_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_leave_request_id_fkey FOREIGN KEY (leave_request_id) REFERENCES people.leave_requests(id) ON DELETE SET NULL;

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_payroll_run_id_fkey FOREIGN KEY (payroll_run_id) REFERENCES people.payroll_runs(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_payslip_employee_run_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, payroll_run_id, payslip_id) REFERENCES people.payslips(tenant_id, company_id, employee_id, payroll_run_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_payslip_id_fkey FOREIGN KEY (payslip_id) REFERENCES people.payslips(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_refund_run_scope_fkey FOREIGN KEY (tenant_id, company_id, refunded_in_run_id) REFERENCES people.payroll_runs(tenant_id, company_id, id) ON DELETE SET NULL (refunded_in_run_id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_refunded_in_run_id_fkey FOREIGN KEY (refunded_in_run_id) REFERENCES people.payroll_runs(id) ON DELETE SET NULL;

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_request_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, leave_request_id) REFERENCES people.leave_requests(tenant_id, company_id, employee_id, id) ON DELETE SET NULL (leave_request_id);

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_run_scope_fkey FOREIGN KEY (tenant_id, company_id, payroll_run_id) REFERENCES people.payroll_runs(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payroll_leave_days
    ADD CONSTRAINT payroll_leave_days_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payroll_liabilities
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payroll_liabilities
    ADD CONSTRAINT payroll_liabilities_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.payroll_liabilities
    ADD CONSTRAINT payroll_liabilities_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT payroll_remittances_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT payroll_remittances_journal_scope_fkey FOREIGN KEY (tenant_id, company_id, journal_id) REFERENCES finance.journals(tenant_id, company_id, id);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT payroll_remittances_payment_account_id_fkey FOREIGN KEY (payment_account_id) REFERENCES finance.chart_of_accounts(id);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT payroll_remittances_payment_account_scope_fkey FOREIGN KEY (tenant_id, company_id, payment_account_id) REFERENCES finance.chart_of_accounts(tenant_id, company_id, id);

ALTER TABLE ONLY people.payroll_remittances
    ADD CONSTRAINT payroll_remittances_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payroll_runs
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payroll_runs
    ADD CONSTRAINT payroll_runs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.payroll_runs
    ADD CONSTRAINT payroll_runs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payroll_tax_brackets
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payroll_tax_brackets
    ADD CONSTRAINT payroll_tax_brackets_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payroll_tax_brackets
    ADD CONSTRAINT payroll_tax_brackets_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT payslip_lines_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT payslip_lines_component_scope_fkey FOREIGN KEY (tenant_id, company_id, salary_component_id) REFERENCES people.salary_components(tenant_id, company_id, id);

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT payslip_lines_payslip_id_fkey FOREIGN KEY (payslip_id) REFERENCES people.payslips(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT payslip_lines_payslip_scope_fkey FOREIGN KEY (tenant_id, company_id, payslip_id) REFERENCES people.payslips(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.payslip_lines
    ADD CONSTRAINT payslip_lines_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT fk_payslips_employee_id FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT fk_payslips_payroll_run_id FOREIGN KEY (payroll_run_id) REFERENCES people.payroll_runs(id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT payslips_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT payslips_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT payslips_run_scope_fkey FOREIGN KEY (tenant_id, company_id, payroll_run_id) REFERENCES people.payroll_runs(tenant_id, company_id, id);

ALTER TABLE ONLY people.payslips
    ADD CONSTRAINT payslips_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.performance_goals
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.performance_goals
    ADD CONSTRAINT performance_goals_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.performance_goals
    ADD CONSTRAINT performance_goals_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.performance_goals
    ADD CONSTRAINT performance_goals_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.performance_goals
    ADD CONSTRAINT performance_goals_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_reviewer_scope_fkey FOREIGN KEY (tenant_id, company_id, reviewer_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.performance_reviews
    ADD CONSTRAINT performance_reviews_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.projects
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.projects
    ADD CONSTRAINT projects_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.projects
    ADD CONSTRAINT projects_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.projects
    ADD CONSTRAINT projects_owner_scope_fkey FOREIGN KEY (tenant_id, company_id, owner_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.projects
    ADD CONSTRAINT projects_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.salary_components
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.salary_components
    ADD CONSTRAINT salary_components_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.salary_components
    ADD CONSTRAINT salary_components_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.schedules
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.schedules
    ADD CONSTRAINT schedules_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.schedules
    ADD CONSTRAINT schedules_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES people.schedules(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_schedule_scope_fkey FOREIGN KEY (tenant_id, company_id, schedule_id) REFERENCES people.schedules(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.shifts
    ADD CONSTRAINT shifts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_task_id_fkey FOREIGN KEY (task_id) REFERENCES crm_ops.tasks(id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_task_scope_fkey FOREIGN KEY (tenant_id, company_id, task_id) REFERENCES crm_ops.tasks(tenant_id, company_id, id);

ALTER TABLE ONLY people.time_logs
    ADD CONSTRAINT time_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_paid_in_run_id_fkey FOREIGN KEY (paid_in_run_id) REFERENCES people.payroll_runs(id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_paid_run_scope_fkey FOREIGN KEY (tenant_id, company_id, paid_in_run_id) REFERENCES people.payroll_runs(tenant_id, company_id, id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_project_scope_fkey FOREIGN KEY (tenant_id, company_id, project_id) REFERENCES people.projects(tenant_id, company_id, id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_timesheet_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, timesheet_id) REFERENCES people.timesheets(tenant_id, company_id, employee_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_timesheet_id_fkey FOREIGN KEY (timesheet_id) REFERENCES people.timesheets(id) ON DELETE CASCADE;

ALTER TABLE ONLY people.timesheet_entries
    ADD CONSTRAINT timesheet_entries_timesheet_scope_fkey FOREIGN KEY (tenant_id, company_id, timesheet_id) REFERENCES people.timesheets(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY people.timesheets
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.timesheets
    ADD CONSTRAINT timesheets_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.timesheets
    ADD CONSTRAINT timesheets_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.timesheets
    ADD CONSTRAINT timesheets_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_payout_journal_scope_fkey FOREIGN KEY (tenant_id, company_id, payout_journal_id) REFERENCES finance.journals(tenant_id, company_id, id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_sale_cashier_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id, employee_id) REFERENCES commerce.sales(tenant_id, company_id, id, cashier_id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_sale_session_scope_fkey FOREIGN KEY (tenant_id, company_id, sale_id, cashier_session_id) REFERENCES commerce.sales(tenant_id, company_id, id, session_id);

ALTER TABLE ONLY people.tip_entries
    ADD CONSTRAINT tip_entries_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.training_courses
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.training_courses
    ADD CONSTRAINT training_courses_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.training_courses
    ADD CONSTRAINT training_courses_owner_employee_id_fkey FOREIGN KEY (owner_employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.training_courses
    ADD CONSTRAINT training_courses_owner_scope_fkey FOREIGN KEY (tenant_id, company_id, owner_employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.training_courses
    ADD CONSTRAINT training_courses_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_course_id_fkey FOREIGN KEY (course_id) REFERENCES people.training_courses(id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_course_scope_fkey FOREIGN KEY (tenant_id, company_id, course_id) REFERENCES people.training_courses(tenant_id, company_id, id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY people.training_enrollments
    ADD CONSTRAINT training_enrollments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.appointments
    ADD CONSTRAINT appointments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.appointments
    ADD CONSTRAINT appointments_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.appointments
    ADD CONSTRAINT appointments_service_scope_fkey FOREIGN KEY (tenant_id, company_id, service_id) REFERENCES crm_ops.booking_services(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.appointments
    ADD CONSTRAINT appointments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.appointments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.booking_services
    ADD CONSTRAINT booking_services_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.booking_services
    ADD CONSTRAINT booking_services_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.booking_services
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.comments
    ADD CONSTRAINT comments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.comments
    ADD CONSTRAINT comments_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES crm_ops.comments(id);

ALTER TABLE ONLY crm_ops.comments
    ADD CONSTRAINT comments_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_id) REFERENCES crm_ops.comments(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.comments
    ADD CONSTRAINT comments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.comments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_groups
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_groups
    ADD CONSTRAINT customer_groups_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.customer_groups
    ADD CONSTRAINT customer_groups_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.customer_interactions
    ADD CONSTRAINT customer_interactions_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_interactions
    ADD CONSTRAINT customer_interactions_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_target_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customer_interactions
    ADD CONSTRAINT customer_interactions_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_target_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customer_interactions
    ADD CONSTRAINT customer_interactions_vendor_scope_fkey FOREIGN KEY (tenant_id, company_id, vendor_target_id) REFERENCES supply.vendors(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customer_segments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_segments
    ADD CONSTRAINT customer_segments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.customer_segments
    ADD CONSTRAINT customer_segments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_last_invoice_scope_fkey FOREIGN KEY (tenant_id, company_id, last_invoice_id) REFERENCES finance.invoices(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_plan_tenant_fkey FOREIGN KEY (tenant_id, plan_id) REFERENCES crm_ops.subscription_plans(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_subscriptions
    ADD CONSTRAINT customer_subscriptions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.customer_transactions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customer_transactions
    ADD CONSTRAINT customer_transactions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.customer_transactions
    ADD CONSTRAINT customer_transactions_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id);

ALTER TABLE ONLY crm_ops.customer_transactions
    ADD CONSTRAINT customer_transactions_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customer_transactions
    ADD CONSTRAINT customer_transactions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_group_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_group_id) REFERENCES crm_ops.customer_groups(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_price_list_scope_fkey FOREIGN KEY (tenant_id, company_id, price_list_id) REFERENCES commerce.price_lists(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT customers_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE SET NULL (user_id);

ALTER TABLE ONLY crm_ops.customers
    ADD CONSTRAINT fk_customers_user_id FOREIGN KEY (user_id) REFERENCES kernel.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY crm_ops.document_versions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.document_versions
    ADD CONSTRAINT document_versions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.document_versions
    ADD CONSTRAINT document_versions_document_id_fkey FOREIGN KEY (document_id) REFERENCES crm_ops.documents(id) ON DELETE CASCADE;

ALTER TABLE ONLY crm_ops.document_versions
    ADD CONSTRAINT document_versions_document_scope_fkey FOREIGN KEY (tenant_id, company_id, document_id) REFERENCES crm_ops.documents(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY crm_ops.document_versions
    ADD CONSTRAINT document_versions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT documents_author_tenant_fkey FOREIGN KEY (tenant_id, author_id) REFERENCES kernel.users(tenant_id, id) ON DELETE SET NULL (author_id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT documents_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT documents_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES people.employees(id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT documents_owner_scope_fkey FOREIGN KEY (tenant_id, company_id, owner_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.documents
    ADD CONSTRAINT documents_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.event_sessions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.event_sessions
    ADD CONSTRAINT event_sessions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.event_sessions
    ADD CONSTRAINT event_sessions_event_scope_fkey FOREIGN KEY (tenant_id, company_id, event_id) REFERENCES crm_ops.events(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.event_sessions
    ADD CONSTRAINT event_sessions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.events
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.events
    ADD CONSTRAINT events_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.events
    ADD CONSTRAINT events_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT issued_tickets_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT issued_tickets_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT issued_tickets_event_scope_fkey FOREIGN KEY (tenant_id, company_id, event_id) REFERENCES crm_ops.events(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT issued_tickets_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.issued_tickets
    ADD CONSTRAINT issued_tickets_type_event_scope_fkey FOREIGN KEY (tenant_id, company_id, event_id, ticket_type_id) REFERENCES crm_ops.ticket_types(tenant_id, company_id, event_id, id);

ALTER TABLE ONLY crm_ops.kb_bookmarks
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.kb_bookmarks
    ADD CONSTRAINT kb_bookmarks_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY crm_ops.kb_bookmarks
    ADD CONSTRAINT kb_bookmarks_document_id_fkey FOREIGN KEY (document_id) REFERENCES crm_ops.documents(id) ON DELETE CASCADE;

ALTER TABLE ONLY crm_ops.kb_bookmarks
    ADD CONSTRAINT kb_bookmarks_document_scope_fkey FOREIGN KEY (tenant_id, company_id, document_id) REFERENCES crm_ops.documents(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY crm_ops.kb_bookmarks
    ADD CONSTRAINT kb_bookmarks_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT fk_members_customer FOREIGN KEY (customer_id) REFERENCES crm_ops.customers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT fk_members_membership_tier FOREIGN KEY (membership_tier_id) REFERENCES crm_ops.membership_tiers(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT members_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT members_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT members_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.members
    ADD CONSTRAINT members_tier_scope_fkey FOREIGN KEY (tenant_id, company_id, membership_tier_id) REFERENCES crm_ops.membership_tiers(tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE ONLY crm_ops.membership_tiers
    ADD CONSTRAINT membership_tiers_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.membership_tiers
    ADD CONSTRAINT membership_tiers_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.membership_tiers
    ADD CONSTRAINT membership_tiers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.reservations
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.reservations
    ADD CONSTRAINT reservations_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.reservations
    ADD CONSTRAINT reservations_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.reservations
    ADD CONSTRAINT reservations_table_layout_scope_fkey FOREIGN KEY (tenant_id, company_id, table_layout_id) REFERENCES crm_ops.table_layouts(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.reservations
    ADD CONSTRAINT reservations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.subscription_plans
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.subscription_plans
    ADD CONSTRAINT subscription_plans_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.subscription_plans
    ADD CONSTRAINT subscription_plans_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.support_articles
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.support_articles
    ADD CONSTRAINT support_articles_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.support_articles
    ADD CONSTRAINT support_articles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.support_cases
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.support_cases
    ADD CONSTRAINT support_cases_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.support_cases
    ADD CONSTRAINT support_cases_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.support_cases
    ADD CONSTRAINT support_cases_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.table_layouts
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.table_layouts
    ADD CONSTRAINT table_layouts_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.table_layouts
    ADD CONSTRAINT table_layouts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.task_templates
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.task_templates
    ADD CONSTRAINT task_templates_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.task_templates
    ADD CONSTRAINT task_templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES people.employees(id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_assignee_scope_fkey FOREIGN KEY (tenant_id, company_id, assignee_id) REFERENCES people.employees(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_parent_scope_fkey FOREIGN KEY (tenant_id, company_id, parent_task_id) REFERENCES crm_ops.tasks(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_template_id_fkey FOREIGN KEY (template_id) REFERENCES crm_ops.task_templates(id);

ALTER TABLE ONLY crm_ops.tasks
    ADD CONSTRAINT tasks_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.ticket_comments
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.ticket_comments
    ADD CONSTRAINT ticket_comments_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.ticket_comments
    ADD CONSTRAINT ticket_comments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.ticket_comments
    ADD CONSTRAINT ticket_comments_ticket_scope_fkey FOREIGN KEY (tenant_id, company_id, ticket_id) REFERENCES crm_ops.tickets(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.ticket_types
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.ticket_types
    ADD CONSTRAINT ticket_types_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.ticket_types
    ADD CONSTRAINT ticket_types_event_scope_fkey FOREIGN KEY (tenant_id, company_id, event_id) REFERENCES crm_ops.events(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.ticket_types
    ADD CONSTRAINT ticket_types_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY crm_ops.tickets
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY crm_ops.tickets
    ADD CONSTRAINT tickets_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY crm_ops.tickets
    ADD CONSTRAINT tickets_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES crm_ops.customers(tenant_id, company_id, id);

ALTER TABLE ONLY crm_ops.tickets
    ADD CONSTRAINT tickets_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY analytics.dashboard_definitions
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY analytics.dashboard_definitions
    ADD CONSTRAINT dashboard_definitions_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY analytics.dashboard_definitions
    ADD CONSTRAINT dashboard_definitions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY analytics.dashboard_widget_instances
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY analytics.dashboard_widget_instances
    ADD CONSTRAINT dashboard_widget_instances_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY analytics.dashboard_widget_instances
    ADD CONSTRAINT dashboard_widget_instances_definition_tenant_fkey FOREIGN KEY (tenant_id, dashboard_definition_id) REFERENCES analytics.dashboard_definitions(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY analytics.dashboard_widget_instances
    ADD CONSTRAINT dashboard_widget_instances_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY analytics.dashboards
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY analytics.dashboards
    ADD CONSTRAINT dashboards_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY analytics.dashboards
    ADD CONSTRAINT dashboards_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY analytics.import_file_metrics
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY analytics.import_file_metrics
    ADD CONSTRAINT import_file_metrics_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY analytics.import_file_metrics
    ADD CONSTRAINT import_file_metrics_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY analytics.import_histories
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY analytics.import_histories
    ADD CONSTRAINT import_histories_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY analytics.import_histories
    ADD CONSTRAINT import_histories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY analytics.import_rejections
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY analytics.import_rejections
    ADD CONSTRAINT import_rejections_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY analytics.import_rejections
    ADD CONSTRAINT import_rejections_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY automation.ai_tenant_quotas
    ADD CONSTRAINT ai_tenant_quotas_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.ai_usage_monthly
    ADD CONSTRAINT ai_usage_monthly_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.decision_tables
    ADD CONSTRAINT decision_tables_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.decision_tables
    ADD CONSTRAINT decision_tables_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY automation.logic_bundle_templates
    ADD CONSTRAINT logic_bundle_templates_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.logic_executions
    ADD CONSTRAINT logic_executions_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.logic_process_runs
    ADD CONSTRAINT logic_process_runs_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.platform_logic_templates
    ADD CONSTRAINT platform_logic_templates_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY automation.platform_workflow_templates
    ADD CONSTRAINT platform_workflow_templates_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY automation.serverless_functions
    ADD CONSTRAINT serverless_functions_company_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.serverless_functions
    ADD CONSTRAINT serverless_functions_tenant_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY automation.template_partials
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.template_partials
    ADD CONSTRAINT template_partials_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.template_partials
    ADD CONSTRAINT template_partials_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.templates
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.templates
    ADD CONSTRAINT templates_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id);

ALTER TABLE ONLY automation.templates
    ADD CONSTRAINT templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id);

ALTER TABLE ONLY automation.tenant_logic_templates
    ADD CONSTRAINT tenant_logic_templates_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY automation.tenant_logic_templates
    ADD CONSTRAINT tenant_logic_templates_source_platform_template_id_fkey FOREIGN KEY (source_platform_template_id) REFERENCES automation.platform_logic_templates(id) ON DELETE SET NULL;

ALTER TABLE ONLY automation.tenant_logic_templates
    ADD CONSTRAINT tenant_logic_templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.tenant_workflow_templates
    ADD CONSTRAINT tenant_workflow_templates_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY automation.tenant_workflow_templates
    ADD CONSTRAINT tenant_workflow_templates_source_platform_template_id_fkey FOREIGN KEY (source_platform_template_id) REFERENCES automation.platform_workflow_templates(id) ON DELETE SET NULL;

ALTER TABLE ONLY automation.tenant_workflow_templates
    ADD CONSTRAINT tenant_workflow_templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.webhook_delivery_queue
    ADD CONSTRAINT webhook_delivery_queue_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.webhook_delivery_queue
    ADD CONSTRAINT webhook_delivery_queue_webhook_scope_fkey FOREIGN KEY (tenant_id, company_id, webhook_id) REFERENCES automation.webhooks(tenant_id, company_id, id);

ALTER TABLE ONLY automation.webhook_logs
    ADD CONSTRAINT webhook_logs_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.webhook_logs
    ADD CONSTRAINT webhook_logs_webhook_scope_fkey FOREIGN KEY (tenant_id, company_id, webhook_id) REFERENCES automation.webhooks(tenant_id, company_id, id);

ALTER TABLE ONLY automation.webhooks
    ADD CONSTRAINT webhooks_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_bot_triggers
    ADD CONSTRAINT fk_workflow_bot_triggers_workflow_id FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_bot_triggers
    ADD CONSTRAINT workflow_bot_triggers_bot_scope_fkey FOREIGN KEY (tenant_id, company_id, bot_id) REFERENCES automation.workflow_bots(tenant_id, company_id, id);

ALTER TABLE ONLY automation.workflow_bot_triggers
    ADD CONSTRAINT workflow_bot_triggers_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_bots
    ADD CONSTRAINT workflow_bots_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_collaborators
    ADD CONSTRAINT workflow_collaborators_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_collaborators
    ADD CONSTRAINT workflow_collaborators_user_tenant_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES kernel.users(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_collaborators
    ADD CONSTRAINT workflow_collaborators_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_credentials
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_credentials
    ADD CONSTRAINT workflow_credentials_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_credentials
    ADD CONSTRAINT workflow_credentials_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_databases
    ADD CONSTRAINT workflow_databases_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_dataset_items
    ADD CONSTRAINT workflow_dataset_items_dataset_scope_fkey FOREIGN KEY (tenant_id, company_id, dataset_id) REFERENCES automation.workflow_datasets(tenant_id, company_id, id);

ALTER TABLE ONLY automation.workflow_datasets
    ADD CONSTRAINT workflow_datasets_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_email_triggers
    ADD CONSTRAINT fk_workflow_email_triggers_workflow_id FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_email_triggers
    ADD CONSTRAINT workflow_email_triggers_email_scope_fkey FOREIGN KEY (tenant_id, company_id, email_id) REFERENCES automation.workflow_emails(tenant_id, company_id, id);

ALTER TABLE ONLY automation.workflow_email_triggers
    ADD CONSTRAINT workflow_email_triggers_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_emails
    ADD CONSTRAINT workflow_emails_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_endpoint_triggers
    ADD CONSTRAINT fk_workflow_endpoint_triggers_workflow_id FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_endpoint_triggers
    ADD CONSTRAINT workflow_endpoint_triggers_endpoint_scope_fkey FOREIGN KEY (tenant_id, company_id, endpoint_id) REFERENCES automation.workflow_endpoints(tenant_id, company_id, id);

ALTER TABLE ONLY automation.workflow_endpoint_triggers
    ADD CONSTRAINT workflow_endpoint_triggers_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_endpoints
    ADD CONSTRAINT workflow_endpoints_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_execution_data
    ADD CONSTRAINT workflow_execution_data_execution_id_fkey FOREIGN KEY (execution_id) REFERENCES automation.workflow_executions(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_executions
    ADD CONSTRAINT fk_workflow_executions_workflow_id FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_executions
    ADD CONSTRAINT workflow_executions_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_feedback
    ADD CONSTRAINT fk_workflow_feedback_criterion_id FOREIGN KEY (criterion_id) REFERENCES automation.workflow_feedback_criteria(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_feedback
    ADD CONSTRAINT fk_workflow_feedback_execution_id FOREIGN KEY (execution_id) REFERENCES automation.workflow_executions(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_feedback
    ADD CONSTRAINT workflow_feedback_criterion_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id, criterion_id) REFERENCES automation.workflow_feedback_criteria(tenant_id, company_id, workflow_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_feedback
    ADD CONSTRAINT workflow_feedback_execution_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id, execution_id) REFERENCES automation.workflow_executions(tenant_id, company_id, workflow_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_feedback_criteria
    ADD CONSTRAINT fk_workflow_feedback_criteria_workflow_id FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_feedback_criteria
    ADD CONSTRAINT workflow_feedback_criteria_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_integrations
    ADD CONSTRAINT workflow_integrations_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_queues
    ADD CONSTRAINT workflow_queues_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_run_waits
    ADD CONSTRAINT workflow_run_waits_execution_id_fkey FOREIGN KEY (execution_id) REFERENCES automation.workflow_executions(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_scheduled_triggers
    ADD CONSTRAINT fk_workflow_scheduled_triggers_workflow_id FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_scheduled_triggers
    ADD CONSTRAINT workflow_scheduled_triggers_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_schemas
    ADD CONSTRAINT workflow_schemas_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_secrets
    ADD CONSTRAINT workflow_secrets_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_shares
    ADD CONSTRAINT workflow_shares_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_shares
    ADD CONSTRAINT workflow_shares_workflow_scope_fkey FOREIGN KEY (tenant_id, company_id, workflow_id) REFERENCES automation.workflows(tenant_id, company_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_tags
    ADD CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflow_tags
    ADD CONSTRAINT workflow_tags_company_id_fkey FOREIGN KEY (company_id) REFERENCES kernel.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_tags
    ADD CONSTRAINT workflow_tags_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES kernel.tenants(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflow_templates
    ADD CONSTRAINT workflow_templates_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflows
    ADD CONSTRAINT workflows_company_tenant_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES kernel.companies(tenant_id, id);

ALTER TABLE ONLY automation.workflows
    ADD CONSTRAINT workflows_published_revision_fkey FOREIGN KEY (published_revision_id) REFERENCES kernel.code_revisions(id);

ALTER TABLE ONLY automation.workflows_tags_mapping
    ADD CONSTRAINT workflows_tags_mapping_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES automation.workflow_tags(id) ON DELETE CASCADE;

ALTER TABLE ONLY automation.workflows_tags_mapping
    ADD CONSTRAINT workflows_tags_mapping_workflow_id_fkey FOREIGN KEY (workflow_id) REFERENCES automation.workflows(id) ON DELETE CASCADE;

CREATE FUNCTION public.assert_cash_session_variance_movement(m commerce.cash_movements) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    s cashier_sessions%ROWTYPE;
BEGIN
    IF m.reference_type IS DISTINCT FROM 'session_variance' OR m.deleted_at IS NOT NULL THEN
        RETURN;
    END IF;
    SELECT * INTO s FROM cashier_sessions WHERE id = m.reference_id;
    IF NOT FOUND OR m.session_id IS DISTINCT FROM m.reference_id
       OR s.tenant_id IS DISTINCT FROM m.tenant_id
       OR s.company_id IS DISTINCT FROM m.company_id
       OR s.register_id IS DISTINCT FROM m.register_id
       OR s.cashier_id IS DISTINCT FROM m.cashier_id THEN
        RAISE EXCEPTION 'session variance movement must reference its own scoped cashier session';
    END IF;
    IF s.status NOT IN ('closed', 'force_closed') OR s.closing_balance IS NULL
       OR s.variance IS NULL OR s.variance = 0
       OR m.amount IS DISTINCT FROM abs(s.variance)
       OR m.movement_type IS DISTINCT FROM (CASE WHEN s.variance < 0 THEN 'shortage' ELSE 'overage' END) THEN
        RAISE EXCEPTION 'session variance movement must match the counted close variance';
    END IF;
END $$;

CREATE FUNCTION public.budget_lines_base_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  base text := public.company_base_currency(NEW.tenant_id, NEW.company_id);
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := base;
  END IF;
  NEW.currency := upper(btrim(NEW.currency));
  IF NEW.currency <> base THEN
    RAISE EXCEPTION 'budget lines are kept in the company base currency (%), not %', base, NEW.currency
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.budget_lines_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  b_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'only a draft budget line can be deleted' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM budgets b WHERE b.id = OLD.budget_id AND b.status = 'pending') THEN
      RAISE EXCEPTION 'budget % is waiting for approval', OLD.budget_id USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  SELECT b.status INTO b_status
  FROM budgets b
  WHERE b.id = NEW.budget_id AND b.tenant_id = NEW.tenant_id AND b.company_id = NEW.company_id
    AND b.deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'budget % not found in this company', NEW.budget_id USING ERRCODE = 'check_violation';
  END IF;
  IF b_status = 'closed' THEN
    RAISE EXCEPTION 'budget % is closed', NEW.budget_id USING ERRCODE = 'check_violation';
  END IF;
  IF b_status = 'pending' THEN
    RAISE EXCEPTION 'budget % is waiting for approval', NEW.budget_id USING ERRCODE = 'check_violation';
  END IF;
  IF (TG_OP = 'INSERT' OR NEW.account_id IS DISTINCT FROM OLD.account_id) AND NOT EXISTS (
       SELECT 1 FROM chart_of_accounts a
       WHERE a.id = NEW.account_id AND a.tenant_id = NEW.tenant_id AND a.company_id = NEW.company_id
         AND a.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'account % not found in this company', NEW.account_id USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status <> OLD.status AND NOT (
       (OLD.status = 'draft' AND NEW.status = 'approved')
    OR (OLD.status = 'approved' AND NEW.status IN ('locked', 'draft'))) THEN
    RAISE EXCEPTION 'a budget line cannot move from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.budget_lines_sync_total() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE budgets SET total_amount = public.budget_lines_total(id) WHERE id = OLD.budget_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.budget_id IS DISTINCT FROM OLD.budget_id) THEN
    UPDATE budgets SET total_amount = public.budget_lines_total(id) WHERE id = NEW.budget_id;
  END IF;
  RETURN NULL;
END
$$;

CREATE FUNCTION public.budget_lines_total(p_budget_id text) RETURNS numeric
    LANGUAGE sql STABLE
    AS $$
  SELECT COALESCE(SUM(bl.amount), 0)
  FROM budget_lines bl
  WHERE bl.budget_id = p_budget_id
    AND NOT COALESCE(bl.archived, false) AND NOT COALESCE(bl.voided, false)
$$;

CREATE FUNCTION public.budgets_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'only a draft budget can be deleted' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status <> OLD.status AND NOT (
         (OLD.status = 'draft' AND NEW.status IN ('approved', 'pending'))
      OR (OLD.status = 'pending' AND NEW.status IN ('approved', 'draft'))
      OR (OLD.status = 'approved' AND NEW.status = 'closed')) THEN
      RAISE EXCEPTION 'a budget cannot move from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.status <> 'draft' AND NEW.fiscal_year IS DISTINCT FROM OLD.fiscal_year THEN
      RAISE EXCEPTION 'the fiscal year of an approved budget cannot change' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.status <> 'draft' AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'only a draft budget can be deleted' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'approved' AND COALESCE(NEW.archived, false) AND NOT COALESCE(OLD.archived, false) THEN
      RAISE EXCEPTION 'an approved budget cannot be archived; close it first' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  NEW.total_amount := public.budget_lines_total(NEW.id);
  RETURN NEW;
END
$$;

CREATE FUNCTION public.cash_return_check_reference() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.reference_type = 'return' THEN
            PERFORM cash_return_validate(NEW.reference_id);
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        IF OLD.reference_type = 'return' THEN
            PERFORM cash_return_validate(OLD.reference_id);
        END IF;
    ELSE
        IF OLD.reference_type = 'return' THEN
            PERFORM cash_return_validate(OLD.reference_id);
        END IF;
        IF NEW.reference_type = 'return' THEN
            PERFORM cash_return_validate(NEW.reference_id);
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.cash_return_validate(return_key text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    return_row returns%ROWTYPE;
    refunded numeric;
BEGIN
    SELECT * INTO return_row FROM returns WHERE id = return_key FOR UPDATE;
    IF EXISTS (
        SELECT 1 FROM cash_movements c
        WHERE c.reference_type = 'return' AND c.reference_id = return_key
          AND (return_row.id IS NULL
            OR c.tenant_id IS DISTINCT FROM return_row.tenant_id
            OR c.company_id IS DISTINCT FROM return_row.company_id
            OR (c.deleted_at IS NULL AND
                (c.movement_type <> 'refund' OR return_row.voided_at IS NOT NULL
                 OR return_row.voided IS TRUE
                 OR return_row.payment_method_refunded IS DISTINCT FROM 'cash'
                 OR c.session_id IS DISTINCT FROM return_row.session_id
                 OR c.register_id IS DISTINCT FROM return_row.register_id)))
    ) THEN
        RAISE EXCEPTION 'cash movement for return % has missing, foreign, voided, or mismatched source', return_key
            USING ERRCODE = '23514';
    END IF;
    IF return_row.id IS NULL THEN
        RETURN;
    END IF;
    SELECT COALESCE(sum(amount), 0) INTO refunded FROM cash_movements
    WHERE reference_type = 'return' AND reference_id = return_key AND deleted_at IS NULL;
    IF refunded > return_row.total + 0.0001 THEN
        RAISE EXCEPTION 'cash refund for return % exceeds its total', return_key
            USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE FUNCTION public.catalog_scan_codes(barcode text, barcodes text[], upc text, ean text, packaging jsonb, additional_packages jsonb) RETURNS SETOF text
    LANGUAGE sql IMMUTABLE
    AS $$
    WITH packs AS (
        SELECT p FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(packaging -> 'additional_packages') = 'array'
                 THEN packaging -> 'additional_packages' ELSE '[]'::jsonb END) p
        UNION ALL
        SELECT p FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(packaging -> 'inner_packages') = 'array'
                 THEN packaging -> 'inner_packages' ELSE '[]'::jsonb END) p
        UNION ALL
        SELECT p FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(additional_packages) = 'array'
                 THEN additional_packages ELSE '[]'::jsonb END) p
    ), codes AS (
        SELECT barcode AS code
        UNION ALL SELECT unnest(COALESCE(barcodes, '{}'::text[]))
        UNION ALL SELECT upc
        UNION ALL SELECT ean
        UNION ALL SELECT packaging ->> 'package_barcode'
        UNION ALL SELECT COALESCE(p ->> 'package_barcode', p ->> 'barcode') FROM packs
    )
    SELECT DISTINCT btrim(code) FROM codes
    WHERE code IS NOT NULL AND btrim(code) <> ''
$$;

CREATE FUNCTION public.check_cash_session_variance_movement() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM assert_cash_session_variance_movement(NEW);
    RETURN NEW;
END $$;

CREATE FUNCTION public.check_journal_balanced() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    jid text;
    st text;
    n bigint;
    diff numeric;
BEGIN
    IF TG_TABLE_NAME = 'journals' THEN
        jid := NEW.id;
    ELSIF TG_OP = 'DELETE' THEN
        jid := OLD.journal_id;
    ELSE
        jid := NEW.journal_id;
    END IF;
    SELECT lower(status) INTO st FROM journals WHERE id = jid;
    IF st IN ('posted', 'reversed') THEN
        SELECT count(*), COALESCE(sum(debit), 0) - COALESCE(sum(credit), 0) INTO n, diff
        FROM transaction_ledgers WHERE journal_id = jid;
        IF n = 0 THEN
            RAISE EXCEPTION 'posted journal % has no ledger lines', jid USING ERRCODE = '23514';
        END IF;
        IF diff <> 0 THEN
            RAISE EXCEPTION 'journal % is not balanced (debit - credit = %)', jid, diff USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.check_ledger_minor_units() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    d integer;
BEGIN
    SELECT public.currency_minor_units(currency) INTO d FROM companies WHERE id = NEW.company_id;
    d := COALESCE(d, 2);
    IF NEW.debit <> round(NEW.debit, d) OR NEW.credit <> round(NEW.credit, d) THEN
        RAISE EXCEPTION 'ledger line % is not in whole minor units of the company currency', NEW.id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.check_published_revision_reference(child_table text, child jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
DECLARE
  revision record;
  revision_id text := child->>'published_revision_id';
  child_resource_id text;
  scope_valid boolean;
BEGIN
  IF revision_id IS NULL THEN
    RETURN;
  END IF;

  SELECT r.tenant_id, r.company_id, r.resource_type, r.resource_id
    INTO revision
    FROM code_revisions AS r
    WHERE r.id = revision_id
    FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'published revision % does not exist', revision_id USING ERRCODE = '23503';
  END IF;

  CASE child_table
    WHEN 'decision_tables' THEN
      scope_valid := revision.tenant_id::text IS NOT DISTINCT FROM child->>'tenant_id'
        AND revision.company_id IS NOT DISTINCT FROM child->>'company_id';
      child_resource_id := CASE revision.resource_type
        WHEN 'logic' THEN child->>'logic_key'
        WHEN 'decision_table' THEN child->>'id'
        ELSE NULL END;
    WHEN 'workflows' THEN
      scope_valid := revision.tenant_id::text IS NOT DISTINCT FROM child->>'tenant_id'
        AND revision.company_id IS NOT DISTINCT FROM child->>'company_id';
      child_resource_id := CASE revision.resource_type
        WHEN 'logic' THEN child->>'logic_key'
        WHEN 'workflow' THEN child->>'id'
        ELSE NULL END;
    WHEN 'platform_logic_templates' THEN
      scope_valid := revision.tenant_id IS NULL AND revision.company_id IS NULL
        AND revision.resource_type = 'platform_logic_template';
      child_resource_id := child->>'id';
    WHEN 'platform_workflow_templates' THEN
      scope_valid := revision.tenant_id IS NULL AND revision.company_id IS NULL
        AND revision.resource_type = 'platform_workflow_template';
      child_resource_id := child->>'id';
    WHEN 'tenant_logic_templates' THEN
      scope_valid := revision.tenant_id::text IS NOT DISTINCT FROM child->>'tenant_id'
        AND revision.company_id IS NULL
        AND revision.resource_type = 'tenant_logic_template';
      child_resource_id := child->>'id';
    WHEN 'tenant_workflow_templates' THEN
      scope_valid := revision.tenant_id::text IS NOT DISTINCT FROM child->>'tenant_id'
        AND revision.company_id IS NULL
        AND revision.resource_type = 'tenant_workflow_template';
      child_resource_id := child->>'id';
    WHEN 'platform_feature_flag_bundles' THEN
      scope_valid := revision.tenant_id IS NULL AND revision.company_id IS NULL
        AND revision.resource_type = 'feature_flag_bundle';
      child_resource_id := child->>'id';
    WHEN 'tenant_plugin_settings' THEN
      scope_valid := revision.tenant_id::text IS NOT DISTINCT FROM child->>'tenant_id'
        AND revision.company_id IS NULL
        AND revision.resource_type = 'plugin_settings';
      child_resource_id := child->>'id';
    ELSE
      RAISE EXCEPTION 'unsupported published revision table %', child_table;
  END CASE;

  IF scope_valid IS NOT TRUE OR child_resource_id IS DISTINCT FROM revision.resource_id THEN
    RAISE EXCEPTION 'published revision % does not match %.%', revision_id, child_table, child->>'id'
      USING ERRCODE = '23503';
  END IF;
END $$;

CREATE FUNCTION public.cleanup_old_audit_logs(retention_days integer DEFAULT 365) RETURNS integer
    LANGUAGE plpgsql
    AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM audit_logs
  WHERE created_at < NOW() - (retention_days || ' days')::interval;

  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  RAISE NOTICE 'Deleted % audit log rows older than % days', deleted_count, retention_days;
  RETURN deleted_count;
END;
$$;

CREATE FUNCTION public.company_base_currency(p_tenant_id uuid, p_company_id text) RETURNS text
    LANGUAGE sql STABLE
    AS $$
  SELECT c.currency
  FROM companies c
  WHERE c.id = p_company_id
    AND c.tenant_id = p_tenant_id
$$;

CREATE FUNCTION public.currency_minor_units(code text) RETURNS integer
    LANGUAGE sql IMMUTABLE
    AS $$
    SELECT CASE upper(code)
        WHEN 'BIF' THEN 0 WHEN 'CLP' THEN 0 WHEN 'DJF' THEN 0 WHEN 'GNF' THEN 0
        WHEN 'ISK' THEN 0 WHEN 'JPY' THEN 0 WHEN 'KMF' THEN 0 WHEN 'KRW' THEN 0
        WHEN 'PYG' THEN 0 WHEN 'RWF' THEN 0 WHEN 'UGX' THEN 0 WHEN 'VND' THEN 0
        WHEN 'VUV' THEN 0 WHEN 'XAF' THEN 0 WHEN 'XOF' THEN 0 WHEN 'XPF' THEN 0
        WHEN 'BHD' THEN 3 WHEN 'IQD' THEN 3 WHEN 'JOD' THEN 3 WHEN 'KWD' THEN 3
        WHEN 'LYD' THEN 3 WHEN 'OMR' THEN 3 WHEN 'TND' THEN 3
        WHEN 'CLF' THEN 4 WHEN 'UYW' THEN 4
        ELSE 2
    END
$$;

CREATE FUNCTION public.customer_subscriptions_default_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := public.company_base_currency(NEW.tenant_id, NEW.company_id);
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.dashboard_definition_scope_immutable() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.dashboard_key IS DISTINCT FROM OLD.dashboard_key THEN
    RAISE EXCEPTION 'dashboard definition scope and key cannot change'
      USING ERRCODE = '23514', CONSTRAINT = 'dashboard_definition_scope_immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.dashboard_widget_definition_scope_validate() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  parent_company_id text;
  parent_dashboard_key text;
BEGIN
  IF NEW.dashboard_definition_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT company_id, dashboard_key INTO parent_company_id, parent_dashboard_key
    FROM dashboard_definitions
   WHERE tenant_id = NEW.tenant_id AND id = NEW.dashboard_definition_id
   FOR SHARE;
  IF NOT FOUND OR (parent_company_id IS NOT NULL AND parent_company_id IS DISTINCT FROM NEW.company_id)
     OR parent_dashboard_key IS DISTINCT FROM NEW.dashboard_key THEN
    RAISE EXCEPTION 'widget definition must share its tenant and dashboard key and be tenant-wide or owned by the same company'
      USING ERRCODE = '23503', CONSTRAINT = 'dashboard_widget_definition_scope_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.default_currency_from_company() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := COALESCE(public.company_base_currency(NEW.tenant_id, NEW.company_id), 'USD');
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.depreciation_schedules_base_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  base text := public.company_base_currency(NEW.tenant_id, NEW.company_id);
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := base;
  END IF;
  NEW.currency := upper(btrim(NEW.currency));
  IF base IS NOT NULL AND NEW.currency <> base THEN
    RAISE EXCEPTION 'depreciation schedules are kept in the company base currency (%), not %', base, NEW.currency
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.enforce_appointment_slot() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  svc_found boolean := false;
  svc_duration integer;
  svc_capacity integer;
  svc_status text;
  slot_capacity integer;
  staff_key text;
  service_key text;
  conflicting integer;
  same_slot integer;
BEGIN
  IF NEW.appointment_start IS NULL THEN
    RETURN NEW;
  END IF;

  staff_key := NULLIF(btrim(COALESCE(NEW.staff_id, '')), '');
  service_key := NULLIF(btrim(COALESCE(NEW.service_id, '')), '');

  IF service_key IS NOT NULL THEN
    SELECT s.duration_minutes, s.capacity, s.status
      INTO svc_duration, svc_capacity, svc_status
      FROM booking_services AS s
     WHERE s.id = service_key
       AND s.tenant_id IS NOT DISTINCT FROM NEW.tenant_id
       AND s.company_id IS NOT DISTINCT FROM NEW.company_id;
    svc_found := FOUND;
  END IF;

  IF NEW.appointment_end IS NULL THEN
    NEW.appointment_end := NEW.appointment_start
      + make_interval(mins => CASE WHEN svc_duration > 0 THEN svc_duration ELSE 30 END);
  END IF;

  IF NEW.appointment_end <= NEW.appointment_start THEN
    RAISE EXCEPTION 'appointment_end must be after appointment_start'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status IS NULL OR NEW.status NOT IN ('scheduled', 'confirmed')
     OR COALESCE(NEW.voided, false) OR COALESCE(NEW.archived, false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.appointment_start IS NOT DISTINCT FROM OLD.appointment_start
     AND NEW.appointment_end IS NOT DISTINCT FROM OLD.appointment_end
     AND NEW.staff_id IS NOT DISTINCT FROM OLD.staff_id
     AND NEW.service_id IS NOT DISTINCT FROM OLD.service_id
     AND OLD.status IN ('scheduled', 'confirmed')
     AND NOT COALESCE(OLD.voided, false)
     AND NOT COALESCE(OLD.archived, false) THEN
    RETURN NEW;
  END IF;

  IF service_key IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.service_id IS DISTINCT FROM OLD.service_id) THEN
    IF NOT svc_found THEN
      RAISE EXCEPTION 'booking service % was not found', service_key
        USING ERRCODE = '23514';
    END IF;
    IF svc_status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'booking service is not active'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  slot_capacity := CASE WHEN svc_capacity > 0 THEN svc_capacity ELSE 1 END;

  IF staff_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(
      'appointment-staff:' || COALESCE(NEW.tenant_id::text, '') || ':'
        || COALESCE(NEW.company_id, '') || ':' || staff_key, 0));

    -- A staff member can only hold one session at a time; several customers
    -- may share that session (same service, same slot) up to its capacity.
    SELECT count(*) FILTER (
             WHERE a.service_id IS DISTINCT FROM NEW.service_id
                OR a.appointment_start <> NEW.appointment_start
                OR a.appointment_end <> NEW.appointment_end),
           count(*) FILTER (
             WHERE a.service_id IS NOT DISTINCT FROM NEW.service_id
               AND a.appointment_start = NEW.appointment_start
               AND a.appointment_end = NEW.appointment_end)
      INTO conflicting, same_slot
      FROM appointments AS a
     WHERE a.tenant_id = NEW.tenant_id
       AND a.company_id = NEW.company_id
       AND btrim(COALESCE(a.staff_id, '')) = staff_key
       AND a.status IN ('scheduled', 'confirmed')
       AND a.id <> NEW.id
       AND NOT COALESCE(a.voided, false)
       AND NOT COALESCE(a.archived, false)
       AND a.appointment_start < NEW.appointment_end
       AND a.appointment_end > NEW.appointment_start;

    IF conflicting > 0 THEN
      RAISE EXCEPTION 'staff member is already booked for an overlapping appointment'
        USING ERRCODE = '23514';
    END IF;
    IF same_slot >= slot_capacity THEN
      RAISE EXCEPTION 'this appointment slot is fully booked'
        USING ERRCODE = '23514';
    END IF;
  ELSIF service_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(
      'appointment-service:' || COALESCE(NEW.tenant_id::text, '') || ':'
        || COALESCE(NEW.company_id, '') || ':' || service_key, 0));

    SELECT count(*)
      INTO same_slot
      FROM appointments AS a
     WHERE a.tenant_id = NEW.tenant_id
       AND a.company_id = NEW.company_id
       AND btrim(COALESCE(a.service_id, '')) = service_key
       AND a.status IN ('scheduled', 'confirmed')
       AND a.id <> NEW.id
       AND NULLIF(btrim(COALESCE(a.staff_id, '')), '') IS NULL
       AND NOT COALESCE(a.voided, false)
       AND NOT COALESCE(a.archived, false)
       AND a.appointment_start < NEW.appointment_end
       AND a.appointment_end > NEW.appointment_start;

    IF same_slot >= slot_capacity THEN
      RAISE EXCEPTION 'this appointment slot is fully booked'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE FUNCTION public.enforce_user_roles_auth_user_id() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
	IF COALESCE(NEW.is_active, TRUE) = TRUE
	   AND (NEW.auth_user_id IS NULL OR NEW.auth_user_id = '') THEN
		RAISE EXCEPTION 'active user_roles rows require auth_user_id';
	END IF;
	RETURN NEW;
END;
$$;

CREATE FUNCTION public.ensure_issued_ticket_code_unique_index() RETURNS boolean
    LANGUAGE plpgsql
    AS $$
DECLARE
  conflicts bigint;
BEGIN
  IF to_regclass('idx_issued_tickets_event_code_unique') IS NOT NULL THEN
    IF obj_description('issued_tickets'::regclass, 'pg_class') LIKE 'PENDING: idx_issued_tickets_event_code_unique%' THEN
      EXECUTE 'COMMENT ON TABLE issued_tickets IS NULL';
    END IF;
    RETURN true;
  END IF;
  SELECT count(*) INTO conflicts FROM public.issued_ticket_code_conflicts();
  IF conflicts > 0 THEN
    RAISE WARNING 'issued_tickets has % duplicate ticket code group(s); idx_issued_tickets_event_code_unique not created. List them with SELECT * FROM public.issued_ticket_code_conflicts(), void or recode the extras, then run SELECT public.ensure_issued_ticket_code_unique_index()', conflicts;
    EXECUTE format(
      'COMMENT ON TABLE issued_tickets IS %L',
      'PENDING: idx_issued_tickets_event_code_unique not created, ' || conflicts
        || ' duplicate ticket code group(s). See public.issued_ticket_code_conflicts() and public.ensure_issued_ticket_code_unique_index().');
    RETURN false;
  END IF;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_issued_tickets_event_code_unique
    ON issued_tickets (tenant_id, event_id, btrim(ticket_code))
    WHERE NULLIF(btrim(COALESCE(ticket_code, '')), '') IS NOT NULL;
  IF obj_description('issued_tickets'::regclass, 'pg_class') LIKE 'PENDING: idx_issued_tickets_event_code_unique%' THEN
    EXECUTE 'COMMENT ON TABLE issued_tickets IS NULL';
  END IF;
  RETURN true;
END;
$$;

CREATE FUNCTION public.entity_revision_identity_immutable() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.entity_name IS DISTINCT FROM OLD.entity_name
     OR NEW.entity_id IS DISTINCT FROM OLD.entity_id THEN
    RAISE EXCEPTION 'revision owner and entity identity cannot change'
      USING ERRCODE = '23514', CONSTRAINT = 'entity_revision_identity_immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.entity_revision_rollback_scope_validate() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  parent_tenant_id uuid;
  parent_company_id text;
  parent_entity_name text;
  parent_entity_id text;
BEGIN
  IF NEW.rollback_from_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT tenant_id, company_id, entity_name, entity_id
    INTO parent_tenant_id, parent_company_id, parent_entity_name, parent_entity_id
    FROM entity_revisions
   WHERE id = NEW.rollback_from_id
   FOR SHARE;
  IF NOT FOUND OR NEW.id = NEW.rollback_from_id
     OR parent_tenant_id IS DISTINCT FROM NEW.tenant_id
     OR parent_company_id IS DISTINCT FROM NEW.company_id
     OR parent_entity_name IS DISTINCT FROM NEW.entity_name
     OR parent_entity_id IS DISTINCT FROM NEW.entity_id THEN
    RAISE EXCEPTION 'rollback source must be an earlier revision of the same entity and owner'
      USING ERRCODE = '23503', CONSTRAINT = 'entity_revision_rollback_scope_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.erp_link_member_customer_after() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.user_id IS NOT NULL AND NEW.tenant_id IS NOT NULL AND NEW.deleted_at IS NULL THEN
    UPDATE users
       SET customer_id = NEW.id, updated_at = now()
     WHERE id = NEW.user_id
       AND tenant_id = NEW.tenant_id
       AND linearbits_member
       AND (customer_id IS NULL OR btrim(customer_id) = '');
  END IF;
  RETURN NULL;
END
$$;

CREATE FUNCTION public.erp_link_member_customer_before() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  member_id text;
BEGIN
  IF NEW.user_id IS NULL OR btrim(NEW.user_id) = '' THEN
    member_id := erp_member_account_for_email(NEW.tenant_id, NEW.email);
    IF member_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM customers c WHERE c.user_id = member_id AND c.deleted_at IS NULL
    ) THEN
      NEW.user_id := member_id;
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.erp_link_member_employee_after() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.user_id IS NOT NULL AND NEW.tenant_id IS NOT NULL AND NEW.deleted_at IS NULL THEN
    UPDATE users
       SET employee_id = NEW.id, updated_at = now()
     WHERE id = NEW.user_id
       AND tenant_id = NEW.tenant_id
       AND linearbits_member
       AND (employee_id IS NULL OR btrim(employee_id) = '');
  END IF;
  RETURN NULL;
END
$$;

CREATE FUNCTION public.erp_link_member_employee_before() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.user_id IS NULL OR btrim(NEW.user_id) = '' THEN
    NEW.user_id := erp_member_account_for_email(NEW.tenant_id, NEW.email);
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.erp_member_account_for_email(p_tenant_id uuid, p_email text) RETURNS text
    LANGUAGE sql STABLE
    AS $$
  SELECT u.id
    FROM users u
   WHERE p_tenant_id IS NOT NULL
     AND NULLIF(btrim(COALESCE(p_email, '')), '') IS NOT NULL
     AND u.tenant_id = p_tenant_id
     AND lower(u.email) = lower(btrim(p_email))
     AND u.linearbits_member
     AND NOT u.is_platform_operator
     AND u.deleted_at IS NULL
     AND COALESCE(u.status, 'active') = 'active'
   ORDER BY u.created_at ASC, u.id ASC
   LIMIT 1
$$;

CREATE FUNCTION public.guard_company_base_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.currency IS DISTINCT FROM OLD.currency AND (
           EXISTS (SELECT 1 FROM journals WHERE company_id = NEW.id)
        OR EXISTS (SELECT 1 FROM sales
                   WHERE company_id = NEW.id AND COALESCE(status, '') NOT IN ('', 'draft', 'cancelled'))
        OR EXISTS (SELECT 1 FROM invoices
                   WHERE company_id = NEW.id AND COALESCE(status, '') NOT IN ('', 'draft', 'cancelled'))
        OR EXISTS (SELECT 1 FROM payments
                   WHERE company_id = NEW.id AND COALESCE(status, '') IN ('completed', 'refunded', 'voided'))
    ) THEN
        RAISE EXCEPTION 'the base currency cannot change once the company has sales, invoices, payments or journals'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.guard_sealed_journal_lines() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    st text;
BEGIN
    SELECT lower(status) INTO st FROM journals WHERE id = OLD.journal_id;
    IF st IN ('posted', 'reversed', 'voided') THEN
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'lines of a % journal cannot be deleted', st USING ERRCODE = '23514';
        END IF;
        IF (NEW.journal_id, NEW.account_id, NEW.debit, NEW.credit, NEW.transaction_date, NEW.tenant_id, NEW.company_id)
            IS DISTINCT FROM (OLD.journal_id, OLD.account_id, OLD.debit, OLD.credit, OLD.transaction_date, OLD.tenant_id, OLD.company_id) THEN
            RAISE EXCEPTION 'lines of a % journal cannot be changed', st USING ERRCODE = '23514';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.invoice_allocation_check_new() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM invoice_allocation_validate_source(NEW.id);
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.invoice_allocation_recheck_source() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    old_id text := OLD.id;
    old_tenant uuid := OLD.tenant_id;
    old_company text := OLD.company_id;
    new_id text;
    new_tenant uuid;
    new_company text;
    link record;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        new_id := NEW.id;
        new_tenant := NEW.tenant_id;
        new_company := NEW.company_id;
    END IF;
    FOR link IN
        SELECT id FROM invoice_allocations
        WHERE ((tenant_id = old_tenant AND company_id = old_company)
            OR (tenant_id = new_tenant AND company_id = new_company))
          AND ((TG_TABLE_NAME = 'payments' AND source_type = 'payment' AND source_id IN (old_id, new_id))
           OR (TG_TABLE_NAME = 'returns' AND source_type = 'return' AND source_id IN (old_id, new_id))
           OR (TG_TABLE_NAME = 'invoices' AND (
               invoice_id IN (old_id, new_id)
               OR (source_type = 'credit_note' AND source_id IN (old_id, new_id)))))
    LOOP
        PERFORM invoice_allocation_validate_source(link.id);
    END LOOP;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.invoice_allocation_validate_source(allocation_id text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    a invoice_allocations%ROWTYPE;
    target_invoice invoices%ROWTYPE;
    payment_row payments%ROWTYPE;
    credit_row invoices%ROWTYPE;
    return_row returns%ROWTYPE;
BEGIN
    SELECT * INTO a FROM invoice_allocations WHERE id = allocation_id;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    SELECT * INTO target_invoice FROM invoices
    WHERE id = a.invoice_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'invoice allocation % has no invoice in its company', a.id
            USING ERRCODE = '23503';
    END IF;
    IF a.voided_at IS NULL AND (target_invoice.deleted_at IS NOT NULL
        OR target_invoice.status NOT IN ('sent', 'partially_paid', 'paid', 'overdue')) THEN
        RAISE EXCEPTION 'live invoice allocation % targets an inactive invoice', a.id
            USING ERRCODE = '23514';
    END IF;

    CASE a.source_type
    WHEN 'payment' THEN
        SELECT * INTO payment_row FROM payments
        WHERE id = a.source_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'invoice allocation % has no payment in its company', a.id
                USING ERRCODE = '23503';
        END IF;
        IF a.voided_at IS NULL AND (
            payment_row.status IS DISTINCT FROM 'completed'
            OR (target_invoice.invoice_type = 'sales' AND (
                payment_row.payment_type IS NULL
                OR payment_row.payment_type NOT IN ('receipt', 'customer_settlement')
                OR payment_row.customer_id IS NULL
                OR payment_row.customer_id IS DISTINCT FROM target_invoice.customer_id))
            OR (target_invoice.invoice_type = 'purchase' AND (
                payment_row.payment_type IS DISTINCT FROM 'disbursement'
                OR payment_row.supplier_id IS NULL
                OR payment_row.supplier_id IS DISTINCT FROM target_invoice.supplier_id))
            OR target_invoice.invoice_type NOT IN ('sales', 'purchase')
        ) THEN
            RAISE EXCEPTION 'live invoice allocation % has an incompatible payment', a.id
                USING ERRCODE = '23514';
        END IF;
    WHEN 'credit_note' THEN
        SELECT * INTO credit_row FROM invoices
        WHERE id = a.source_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'invoice allocation % has no credit note in its company', a.id
                USING ERRCODE = '23503';
        END IF;
        IF a.voided_at IS NULL AND (
            credit_row.deleted_at IS NOT NULL
            OR credit_row.status IS NULL
            OR credit_row.status NOT IN ('sent', 'partially_paid', 'paid', 'overdue')
            OR credit_row.currency IS DISTINCT FROM target_invoice.currency
            OR (target_invoice.invoice_type = 'sales' AND (
                credit_row.invoice_type <> 'credit_note'
                OR credit_row.customer_id IS NULL
                OR credit_row.customer_id IS DISTINCT FROM target_invoice.customer_id))
            OR (target_invoice.invoice_type = 'purchase' AND (
                credit_row.invoice_type <> 'purchase_credit_note'
                OR credit_row.supplier_id IS NULL
                OR credit_row.supplier_id IS DISTINCT FROM target_invoice.supplier_id))
            OR target_invoice.invoice_type NOT IN ('sales', 'purchase')
        ) THEN
            RAISE EXCEPTION 'live invoice allocation % has an incompatible credit note', a.id
                USING ERRCODE = '23514';
        END IF;
    WHEN 'return' THEN
        SELECT * INTO return_row FROM returns
        WHERE id = a.source_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'invoice allocation % has no return in its company', a.id
                USING ERRCODE = '23503';
        END IF;
        IF a.voided_at IS NULL AND (
            return_row.deleted_at IS NOT NULL OR return_row.voided_at IS NOT NULL
            OR return_row.status <> 'completed'
            OR target_invoice.invoice_type <> 'sales'
            OR return_row.customer_id IS NULL
            OR return_row.customer_id IS DISTINCT FROM target_invoice.customer_id
        ) THEN
            RAISE EXCEPTION 'live invoice allocation % has an incompatible return', a.id
                USING ERRCODE = '23514';
        END IF;
    ELSE
        RAISE EXCEPTION 'invoice allocation % has invalid source type %', a.id, a.source_type
            USING ERRCODE = '23514';
    END CASE;
END;
$$;

CREATE FUNCTION public.invoices_stamp_lifecycle_dates() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.status IN ('sent', 'partially_paid', 'paid', 'overdue') THEN
        NEW.invoice_date := COALESCE(NEW.invoice_date, NEW.issued_at, NEW.created_at, now());
        IF NEW.issued_at IS NULL THEN
            IF TG_OP = 'UPDATE' THEN
                IF OLD.status = 'draft' THEN
                    NEW.issued_at := now();
                END IF;
            END IF;
            IF NEW.issued_at IS NULL THEN
                NEW.issued_at := COALESCE(NEW.invoice_date, NEW.created_at, now());
            END IF;
        END IF;
    END IF;
    IF NEW.status = 'paid' AND NEW.paid_at IS NULL THEN
        IF TG_OP = 'UPDATE' THEN
            IF OLD.status IS DISTINCT FROM 'paid' THEN
                NEW.paid_at := now();
            END IF;
        END IF;
        IF NEW.paid_at IS NULL THEN
            NEW.paid_at := COALESCE(NEW.issued_at, NEW.invoice_date, NEW.created_at, now());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.issued_ticket_code_conflicts() RETURNS TABLE(tenant_id uuid, event_id text, ticket_code text, ticket_ids text[])
    LANGUAGE sql STABLE
    AS $$
  SELECT t.tenant_id, t.event_id, btrim(t.ticket_code), array_agg(t.id ORDER BY t.created_at, t.id)
    FROM issued_tickets AS t
   WHERE NULLIF(btrim(COALESCE(t.ticket_code, '')), '') IS NOT NULL
   GROUP BY t.tenant_id, t.event_id, btrim(t.ticket_code)
  HAVING count(*) > 1
$$;

CREATE FUNCTION public.keep_code_revision_identity() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF ROW(NEW.tenant_id, NEW.company_id, NEW.scope_level, NEW.resource_type, NEW.resource_id, NEW.revision_number)
     IS DISTINCT FROM ROW(OLD.tenant_id, OLD.company_id, OLD.scope_level, OLD.resource_type, OLD.resource_id, OLD.revision_number)
     OR (OLD.parent_revision_id IS NOT NULL AND NEW.parent_revision_id IS DISTINCT FROM OLD.parent_revision_id) THEN
    RAISE EXCEPTION 'code revision identity cannot change while published pointers may reference it'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION public.normalize_journal_entry_account_labels() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    line jsonb;
    normalized jsonb := '[]'::jsonb;
    account_code text;
    account_name text;
BEGIN
    IF NEW.entries IS NULL THEN
        RETURN NEW;
    END IF;
    IF jsonb_typeof(NEW.entries) <> 'array' THEN
        RAISE EXCEPTION 'journal entries must be an array' USING ERRCODE = '23514';
    END IF;
    FOR line IN SELECT value FROM jsonb_array_elements(NEW.entries)
    LOOP
        IF jsonb_typeof(line) <> 'object' THEN
            RAISE EXCEPTION 'journal entry must be an object' USING ERRCODE = '23514';
        END IF;
        IF NULLIF(line->>'account_id', '') IS NULL THEN
            normalized := normalized || jsonb_build_array(line);
            CONTINUE;
        END IF;
        SELECT a.account_code, a.account_name INTO account_code, account_name
        FROM chart_of_accounts a
        WHERE a.id = line->>'account_id'
          AND a.tenant_id = NEW.tenant_id
          AND a.company_id = NEW.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'journal entry account % is absent from its company', line->>'account_id'
                USING ERRCODE = '23514';
        END IF;
        normalized := normalized || jsonb_build_array(
            line || jsonb_build_object('account_code', account_code, 'account_name', account_name)
        );
    END LOOP;
    NEW.entries := normalized;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.party_open_balance(p_tenant uuid, p_company text, p_side text, p_party text) RETURNS numeric
    LANGUAGE sql STABLE
    AS $$
    SELECT COALESCE((
        SELECT SUM(CASE WHEN COALESCE(i.invoice_type, 'sales') IN ('credit_note', 'purchase_credit_note') THEN -1 ELSE 1 END
                   * i.balance_due * COALESCE(NULLIF(i.exchange_rate, 0), 1))
        FROM invoices i
        WHERE i.tenant_id = p_tenant AND i.company_id = p_company AND i.deleted_at IS NULL
          AND COALESCE(i.status, '') NOT IN ('draft', 'cancelled', 'canceled', 'voided', 'void')
          AND CASE WHEN p_side = 'payable'
                   THEN i.supplier_id = p_party AND i.invoice_type IN ('purchase', 'purchase_credit_note')
                   ELSE i.customer_id = p_party AND COALESCE(i.invoice_type, 'sales') IN ('sales', 'credit_note') END
    ), 0) - COALESCE((
        SELECT SUM(p.amount * COALESCE(NULLIF(p.exchange_rate, 0), 1)
                   - COALESCE((
                    SELECT SUM(a.amount * CASE
                        WHEN COALESCE(NULLIF(upper(btrim(i.currency)), ''), upper(btrim(c.currency))) =
                             COALESCE(NULLIF(upper(btrim(p.currency)), ''), upper(btrim(c.currency)))
                        THEN COALESCE(NULLIF(p.exchange_rate, 0), 1)
                        ELSE COALESCE(NULLIF(i.exchange_rate, 0), 1)
                    END)
                    FROM invoice_allocations a
                    JOIN invoices i ON i.id = a.invoice_id AND i.tenant_id = a.tenant_id AND i.company_id = a.company_id
                    WHERE a.tenant_id = p.tenant_id AND a.company_id = p.company_id
                      AND a.source_type = 'payment' AND a.source_id = p.id AND a.voided_at IS NULL), 0))
        FROM payments p
        JOIN companies c ON c.id = p.company_id AND c.tenant_id = p.tenant_id
        WHERE p.tenant_id = p_tenant AND p.company_id = p_company AND p.deleted_at IS NULL
          AND p.status = 'completed' AND p.voided_at IS NULL AND NOT COALESCE(p.voided, false)
          AND CASE WHEN p_side = 'payable'
                   THEN p.supplier_id = p_party AND p.payment_type = 'disbursement'
                   ELSE p.customer_id = p_party AND p.payment_type IN ('receipt', 'customer_settlement') END
    ), 0)
$$;

CREATE FUNCTION public.payments_default_completed_date() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.status = 'completed' AND NEW.paid_at IS NULL THEN
        NEW.paid_at := COALESCE(NEW.created_at, now());
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.payments_default_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := public.company_base_currency(NEW.tenant_id, NEW.company_id);
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.payments_reference_scope_check() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    payment_row payments%ROWTYPE;
BEGIN
    SELECT * INTO payment_row FROM payments WHERE id = NEW.id;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    IF lower(btrim(payment_row.reference_type)) = 'invoice'
       AND NOT EXISTS (
           SELECT 1 FROM invoices
           WHERE id = payment_row.reference_id
             AND tenant_id = payment_row.tenant_id
             AND company_id = payment_row.company_id
       ) THEN
        RAISE EXCEPTION 'payment % references an invoice outside its company', payment_row.id
            USING ERRCODE = '23503';
    END IF;
    IF lower(btrim(payment_row.reference_type)) = 'sale'
       AND NOT EXISTS (
           SELECT 1 FROM sales
           WHERE id = payment_row.reference_id
             AND tenant_id = payment_row.tenant_id
             AND company_id = payment_row.company_id
       ) THEN
        RAISE EXCEPTION 'payment % references a sale outside its company', payment_row.id
            USING ERRCODE = '23503';
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.pos_session_event_recheck() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
       AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id
       AND NEW.register_id IS NOT DISTINCT FROM OLD.register_id
       AND NEW.opened_at IS NOT DISTINCT FROM OLD.opened_at
       AND NEW.closed_at IS NOT DISTINCT FROM OLD.closed_at THEN
        RETURN NULL;
    END IF;
    IF EXISTS (
        SELECT 1 FROM sales s WHERE s.session_id = NEW.id AND s.deleted_at IS NULL
          AND (s.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR s.company_id IS DISTINCT FROM NEW.company_id
            OR s.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(s.sale_date, s.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(s.sale_date, s.created_at) > NEW.closed_at))
    ) OR EXISTS (
        SELECT 1 FROM returns r WHERE r.session_id = NEW.id AND r.deleted_at IS NULL
          AND (r.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR r.company_id IS DISTINCT FROM NEW.company_id
            OR r.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(r.returned_at, r.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(r.returned_at, r.created_at) > NEW.closed_at))
    ) OR EXISTS (
        SELECT 1 FROM cash_movements m WHERE m.session_id = NEW.id AND m.deleted_at IS NULL
          AND m.reference_type IS DISTINCT FROM 'session_variance'
          AND (m.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR m.company_id IS DISTINCT FROM NEW.company_id
            OR m.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(m.timestamp, m.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(m.timestamp, m.created_at) > NEW.closed_at))
    ) THEN
        RAISE EXCEPTION 'cashier session % would exclude a linked sale, return, or cash movement', NEW.id
            USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.pos_session_event_write_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.deleted_at IS NOT NULL OR NEW.session_id IS NULL THEN
        RETURN NULL;
    END IF;
    IF TG_TABLE_NAME = 'sales' THEN
        PERFORM validate_pos_session_event_window(
            NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
            COALESCE(NEW.sale_date, NEW.created_at), TG_TABLE_NAME, NEW.id
        );
    ELSIF TG_TABLE_NAME = 'returns' THEN
        PERFORM validate_pos_session_event_window(
            NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
            COALESCE(NEW.returned_at, NEW.created_at), TG_TABLE_NAME, NEW.id
        );
    ELSIF TG_TABLE_NAME = 'cash_movements' AND NEW.reference_type IS DISTINCT FROM 'session_variance' THEN
        PERFORM validate_pos_session_event_window(
            NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
            COALESCE(NEW.timestamp, NEW.created_at), TG_TABLE_NAME, NEW.id
        );
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.prevent_referenced_uom_base_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
BEGIN
    IF (OLD.tenant_id, OLD.company_id, OLD.uom_type, OLD.is_base_unit)
        IS NOT DISTINCT FROM
       (NEW.tenant_id, NEW.company_id, NEW.uom_type, NEW.is_base_unit) THEN
        RETURN NEW;
    END IF;
    IF EXISTS (SELECT 1 FROM unit_of_measures WHERE base_unit_id = OLD.id) THEN
        RAISE EXCEPTION 'a referenced base unit cannot change scope, type, or base status' USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.prevent_shared_catalog_scope_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $_$
DECLARE
    in_use boolean;
BEGIN
    IF OLD.tenant_id IS NOT DISTINCT FROM NEW.tenant_id AND OLD.company_id IS NOT DISTINCT FROM NEW.company_id THEN
        RETURN NEW;
    END IF;
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE %I = $1)', TG_ARGV[0]::regclass, TG_ARGV[1])
        INTO in_use USING OLD.id;
    IF in_use THEN
        RAISE EXCEPTION 'shared catalog scope cannot change while referenced' USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
END;
$_$;

CREATE FUNCTION public.prevent_tenant_parent_scope_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $_$
DECLARE in_use boolean;
BEGIN
  IF OLD.tenant_id IS NOT DISTINCT FROM NEW.tenant_id THEN
    RETURN NEW;
  END IF;
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE %I = $1)', TG_ARGV[0]::regclass, TG_ARGV[1])
    INTO in_use USING OLD.id;
  IF in_use THEN
    RAISE EXCEPTION 'referenced tenant identity cannot change' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $_$;

CREATE FUNCTION public.product_variants_sync_barcodes() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        DELETE FROM product_barcodes WHERE product_variant_id = OLD.id;
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.deleted_at IS NULL
       AND NEW.tenant_id IS NOT NULL AND NEW.company_id IS NOT NULL THEN
        INSERT INTO product_barcodes (tenant_id, company_id, barcode, product_id, product_variant_id)
        SELECT NEW.tenant_id, NEW.company_id, c, NEW.product_id, NEW.id
        FROM catalog_scan_codes(NEW.barcode, NEW.barcodes, NULL, NULL, NEW.packaging, NEW.additional_packages) c;
    END IF;
    RETURN NULL;
END
$$;

CREATE FUNCTION public.products_sync_barcodes() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        DELETE FROM product_barcodes WHERE product_id = OLD.id AND product_variant_id IS NULL;
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.deleted_at IS NULL
       AND NEW.tenant_id IS NOT NULL AND NEW.company_id IS NOT NULL THEN
        INSERT INTO product_barcodes (tenant_id, company_id, barcode, product_id)
        SELECT NEW.tenant_id, NEW.company_id, c, NEW.id
        FROM catalog_scan_codes(NEW.barcode, NEW.barcodes, NEW.upc, NEW.ean, NEW.packaging, NULL) c;
    END IF;
    RETURN NULL;
END
$$;

CREATE FUNCTION public.purchase_orders_default_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := public.company_base_currency(NEW.tenant_id, NEW.company_id);
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.recheck_cash_session_variance_movements() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    m cash_movements%ROWTYPE;
BEGIN
    FOR m IN SELECT * FROM cash_movements
        WHERE reference_type = 'session_variance' AND reference_id = NEW.id AND deleted_at IS NULL
    LOOP
        PERFORM assert_cash_session_variance_movement(m);
    END LOOP;
    RETURN NEW;
END $$;

CREATE FUNCTION public.restock_voided_issued_ticket() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  UPDATE ticket_types AS tt
     SET quantity_available = COALESCE(tt.quantity_available, 0) + 1,
         updated_at = now()
   WHERE tt.id = OLD.ticket_type_id
     AND tt.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
     AND tt.company_id IS NOT DISTINCT FROM OLD.company_id;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.returns_check_sale_refunds() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM returns_validate_sale_refunds(NEW.sale_id);
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM returns_validate_sale_refunds(OLD.sale_id);
    ELSE
        PERFORM returns_validate_sale_refunds(OLD.sale_id);
        IF NEW.sale_id IS DISTINCT FROM OLD.sale_id THEN
            PERFORM returns_validate_sale_refunds(NEW.sale_id);
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.returns_recheck_cash_reference() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM cash_return_validate(NEW.id);
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM cash_return_validate(OLD.id);
    ELSE
        PERFORM cash_return_validate(OLD.id);
        IF NEW.id IS DISTINCT FROM OLD.id THEN
            PERFORM cash_return_validate(NEW.id);
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.returns_validate_sale_refunds(sale_key text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    sale_row sales%ROWTYPE;
    refunded numeric;
BEGIN
    SELECT * INTO sale_row FROM sales WHERE id = sale_key FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM returns
        WHERE sale_id = sale_key AND voided_at IS NULL AND voided IS DISTINCT FROM true
    ) THEN
        RETURN;
    END IF;
    IF sale_row.total IS NULL OR sale_row.total < 0 OR sale_row.sale_date IS NULL THEN
        RAISE EXCEPTION 'sale % has invalid amount or date for returns', sale_key
            USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM returns r
        WHERE r.sale_id = sale_key AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
          AND (r.tenant_id IS DISTINCT FROM sale_row.tenant_id
            OR r.company_id IS DISTINCT FROM sale_row.company_id
            OR r.customer_id IS DISTINCT FROM sale_row.customer_id
            OR r.return_date < sale_row.sale_date)
    ) THEN
        RAISE EXCEPTION 'sale % has a return with mismatched scope, customer, or date', sale_key
            USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(sum(r.total), 0) INTO refunded FROM returns r
    WHERE r.sale_id = sale_key AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true;
    IF refunded > sale_row.total + 0.0001 THEN
        RAISE EXCEPTION 'sale % refunds % above paid total %', sale_key, refunded, sale_row.total
            USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM returns r CROSS JOIN LATERAL jsonb_array_elements(r.items) AS line
        WHERE r.sale_id = sale_key AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
          AND (NULLIF(btrim(line->>'product_id'), '') IS NULL
            OR NULLIF(btrim(line->>'quantity_returned'), '') IS NULL
            OR (line->>'quantity_returned')::numeric <= 0)
    ) THEN
        RAISE EXCEPTION 'sale % has an invalid return line', sale_key
            USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        WITH sold AS (
            SELECT line->>'product_id' AS product_id,
                   sum((line->>'quantity')::numeric) AS quantity
            FROM jsonb_array_elements(sale_row.items) AS line
            GROUP BY line->>'product_id'
        ), refunded_lines AS (
            SELECT line->>'product_id' AS product_id,
                   sum((line->>'quantity_returned')::numeric) AS quantity
            FROM returns r CROSS JOIN LATERAL jsonb_array_elements(r.items) AS line
            WHERE r.sale_id = sale_key AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
            GROUP BY line->>'product_id'
        )
        SELECT 1 FROM refunded_lines r LEFT JOIN sold s USING (product_id)
        WHERE r.quantity > COALESCE(s.quantity, 0) + 0.000000001
    ) THEN
        RAISE EXCEPTION 'sale % has more units returned than sold', sale_key
            USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE FUNCTION public.sales_default_currency() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.currency IS NULL OR btrim(NEW.currency) = '' THEN
    NEW.currency := public.company_base_currency(NEW.tenant_id, NEW.company_id);
  END IF;
  RETURN NEW;
END
$$;

CREATE FUNCTION public.sales_recheck_return_refunds() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM returns_validate_sale_refunds(NEW.id);
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.set_ledger_line_date() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    SELECT journal_date INTO NEW.transaction_date FROM journals WHERE id = NEW.journal_id;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.sync_ledger_line_dates() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    UPDATE transaction_ledgers SET transaction_date = NEW.journal_date
    WHERE journal_id = NEW.id AND transaction_date IS DISTINCT FROM NEW.journal_date;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.tax_reports_derive_net_tax() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.net_tax := round(COALESCE(NEW.tax_collected, 0) - COALESCE(NEW.tax_paid, 0), 2);
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.timesheet_entry_in_timesheet() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    ts record;
BEGIN
    SELECT employee_id, period_start, period_end, company_id INTO ts
    FROM timesheets WHERE id = NEW.timesheet_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'timesheet % does not exist', NEW.timesheet_id USING ERRCODE = '23503';
    END IF;
    NEW.employee_id := ts.employee_id;
    NEW.company_id := ts.company_id;
    IF NEW.work_date IS NULL OR NEW.work_date < ts.period_start OR NEW.work_date > ts.period_end THEN
        RAISE EXCEPTION 'the entry''s day % is outside its timesheet (% to %)', NEW.work_date, ts.period_start, ts.period_end
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.validate_code_revision_parent() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
DECLARE parent_row code_revisions%ROWTYPE;
BEGIN
  IF NEW.parent_revision_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.parent_revision_id = NEW.id THEN
    RAISE EXCEPTION 'code revision cannot parent itself' USING ERRCODE = '23503';
  END IF;
  SELECT * INTO parent_row FROM code_revisions WHERE id = NEW.parent_revision_id FOR SHARE;
  IF NOT FOUND OR
     ROW(parent_row.tenant_id, parent_row.company_id, parent_row.scope_level, parent_row.resource_type, parent_row.resource_id)
       IS DISTINCT FROM ROW(NEW.tenant_id, NEW.company_id, NEW.scope_level, NEW.resource_type, NEW.resource_id) OR
     parent_row.revision_number >= NEW.revision_number THEN
    RAISE EXCEPTION 'code revision parent must be an earlier revision of the same scoped resource'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION public.validate_end_of_day_snapshot_session() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    s cashier_sessions%ROWTYPE;
    tz text;
    closed_day date;
BEGIN
    SELECT * INTO s FROM cashier_sessions WHERE id = NEW.session_id;
    IF NOT FOUND OR s.tenant_id IS DISTINCT FROM NEW.tenant_id
       OR s.company_id IS DISTINCT FROM NEW.company_id
       OR s.register_id IS DISTINCT FROM NEW.register_id THEN
        RAISE EXCEPTION 'end-of-day snapshot session is missing or outside its register scope';
    END IF;
    SELECT NULLIF(btrim(c.timezone), '') INTO tz FROM companies c WHERE c.id = NEW.company_id;
    BEGIN
        closed_day := (s.closed_at AT TIME ZONE COALESCE(tz, 'UTC'))::date;
    EXCEPTION WHEN invalid_parameter_value THEN
        closed_day := (s.closed_at AT TIME ZONE 'UTC')::date;
    END;
    IF s.status NOT IN ('closed', 'force_closed') OR s.closed_at IS NULL
       OR NEW.snapshot_date IS DISTINCT FROM closed_day THEN
        RAISE EXCEPTION 'end-of-day snapshot date must match the closed session';
    END IF;
    IF NEW.total_sales IS DISTINCT FROM COALESCE(s.total_sales, 0)
       OR NEW.total_refunds IS DISTINCT FROM COALESCE(s.total_refunds, 0)
       OR NEW.total_cash IS DISTINCT FROM COALESCE(s.total_cash, 0)
       OR NEW.total_card IS DISTINCT FROM COALESCE(s.total_card, 0) THEN
        RAISE EXCEPTION 'end-of-day snapshot totals must match the closed session';
    END IF;
    IF NOT (NEW.raw_payload ?& ARRAY['opening_balance', 'closing_balance', 'expected_balance', 'variance', 'drawer_uncounted'])
       OR (NEW.raw_payload->>'opening_balance')::numeric IS DISTINCT FROM s.opening_balance
       OR (NEW.raw_payload->>'closing_balance')::numeric IS DISTINCT FROM s.closing_balance
       OR (NEW.raw_payload->>'expected_balance')::numeric IS DISTINCT FROM s.expected_balance
       OR (NEW.raw_payload->>'variance')::numeric IS DISTINCT FROM s.variance
       OR (NEW.raw_payload->>'drawer_uncounted')::boolean IS DISTINCT FROM (s.closing_balance IS NULL) THEN
        RAISE EXCEPTION 'end-of-day snapshot cash reconciliation must match the closed session';
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION public.validate_pos_session_event_window(owner_tenant uuid, owner_company text, owner_register text, owner_session text, event_at timestamp with time zone, source_table text, source_id text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    linked cashier_sessions%ROWTYPE;
BEGIN
    IF owner_session IS NULL THEN
        RETURN;
    END IF;
    SELECT * INTO linked FROM cashier_sessions WHERE id = owner_session;
    IF NOT FOUND OR linked.tenant_id IS DISTINCT FROM owner_tenant
       OR linked.company_id IS DISTINCT FROM owner_company
       OR linked.register_id IS DISTINCT FROM owner_register THEN
        RAISE EXCEPTION '% % has a cashier session outside its register scope', source_table, source_id
            USING ERRCODE = '23514';
    END IF;
    IF event_at IS NULL OR event_at < linked.opened_at
       OR (linked.closed_at IS NOT NULL AND event_at > linked.closed_at) THEN
        RAISE EXCEPTION '% % occurred outside cashier session %', source_table, source_id, owner_session
            USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE FUNCTION public.validate_published_revision_reference() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  PERFORM public.check_published_revision_reference(TG_TABLE_NAME, to_jsonb(NEW));
  RETURN NEW;
END $$;

CREATE FUNCTION public.validate_shared_catalog_reference() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $_$
DECLARE
    reference_id text;
    parent_tenant uuid;
    parent_company text;
    parent_exists boolean;
BEGIN
    reference_id := to_jsonb(NEW)->>TG_ARGV[1];
    IF reference_id IS NULL OR reference_id = '' THEN
        RETURN NEW;
    END IF;
    EXECUTE format('SELECT tenant_id, company_id, true FROM %s WHERE id = $1 FOR SHARE', TG_ARGV[0]::regclass)
        INTO parent_tenant, parent_company, parent_exists USING reference_id;
    IF NOT COALESCE(parent_exists, false) THEN
        RAISE EXCEPTION 'shared catalog reference % does not exist', reference_id USING ERRCODE = '23503';
    END IF;
    IF parent_tenant IS NOT NULL AND parent_tenant IS DISTINCT FROM NEW.tenant_id THEN
        RAISE EXCEPTION 'shared catalog reference % belongs to another tenant', reference_id USING ERRCODE = '23503';
    END IF;
    IF parent_company IS NOT NULL AND parent_company IS DISTINCT FROM NEW.company_id THEN
        RAISE EXCEPTION 'shared catalog reference % belongs to another company', reference_id USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
END;
$_$;

CREATE FUNCTION public.validate_tenant_parent_reference() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $_$
DECLARE
  reference_id text := to_jsonb(NEW)->>TG_ARGV[1];
  parent_tenant uuid;
  parent_exists boolean;
BEGIN
  IF reference_id IS NULL OR reference_id = '' THEN
    RETURN NEW;
  END IF;
  EXECUTE format('SELECT tenant_id, true FROM %s WHERE id = $1 FOR SHARE', TG_ARGV[0]::regclass)
    INTO parent_tenant, parent_exists USING reference_id;
  IF NOT COALESCE(parent_exists, false) THEN
    RAISE EXCEPTION 'tenant reference % does not exist', reference_id USING ERRCODE = '23503';
  END IF;
  IF parent_tenant IS NOT NULL AND parent_tenant IS DISTINCT FROM NEW.tenant_id THEN
    RAISE EXCEPTION 'tenant reference % belongs to another tenant', reference_id USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $_$;

CREATE FUNCTION public.validate_uom_base_reference() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
DECLARE
    parent unit_of_measures%ROWTYPE;
BEGIN
    IF NEW.base_unit_id IS NULL THEN
        RETURN NEW;
    END IF;
    SELECT * INTO parent FROM unit_of_measures WHERE id = NEW.base_unit_id FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'base unit % does not exist', NEW.base_unit_id USING ERRCODE = '23503';
    END IF;
    IF NOT parent.is_base_unit OR parent.uom_type IS DISTINCT FROM NEW.uom_type THEN
        RAISE EXCEPTION 'base unit % must be a base of the same type', NEW.base_unit_id USING ERRCODE = '23514';
    END IF;
    IF (parent.tenant_id IS NOT NULL AND parent.tenant_id IS DISTINCT FROM NEW.tenant_id)
       OR (parent.company_id IS NOT NULL AND parent.company_id IS DISTINCT FROM NEW.company_id) THEN
        RAISE EXCEPTION 'base unit % belongs to another scope', NEW.base_unit_id USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER code_revisions_approver_tenant_trg BEFORE INSERT OR UPDATE OF tenant_id, approved_by_id ON kernel.code_revisions FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_parent_reference('users', 'approved_by_id');

CREATE TRIGGER code_revisions_identity_guard BEFORE UPDATE OF tenant_id, company_id, scope_level, resource_type, resource_id, revision_number, parent_revision_id ON kernel.code_revisions FOR EACH ROW EXECUTE FUNCTION public.keep_code_revision_identity();

CREATE TRIGGER code_revisions_parent_identity_trg BEFORE INSERT OR UPDATE OF tenant_id, company_id, scope_level, resource_type, resource_id, revision_number, parent_revision_id ON kernel.code_revisions FOR EACH ROW EXECUTE FUNCTION public.validate_code_revision_parent();

CREATE TRIGGER code_revisions_submitter_tenant_trg BEFORE INSERT OR UPDATE OF tenant_id, submitted_by_id ON kernel.code_revisions FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_parent_reference('users', 'submitted_by_id');

CREATE TRIGGER companies_base_currency_fixed BEFORE UPDATE OF currency ON kernel.companies FOR EACH ROW EXECUTE FUNCTION public.guard_company_base_currency();

CREATE TRIGGER company_api_keys_creator_tenant_trg BEFORE INSERT OR UPDATE OF tenant_id, created_by ON kernel.company_api_keys FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_parent_reference('users', 'created_by');

CREATE TRIGGER company_invitations_inviter_tenant_trg BEFORE INSERT OR UPDATE OF tenant_id, invited_by ON kernel.company_invitations FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_parent_reference('users', 'invited_by');

CREATE TRIGGER trg_company_settings_updated_at BEFORE UPDATE ON kernel.company_settings FOR EACH ROW EXECUTE FUNCTION public.set_row_updated_at();

CREATE TRIGGER entity_revision_identity_immutable BEFORE UPDATE OF tenant_id, company_id, entity_name, entity_id ON kernel.entity_revisions FOR EACH ROW EXECUTE FUNCTION public.entity_revision_identity_immutable();

CREATE CONSTRAINT TRIGGER entity_revision_rollback_scope_chk AFTER INSERT OR UPDATE OF tenant_id, company_id, entity_name, entity_id, rollback_from_id ON kernel.entity_revisions DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION public.entity_revision_rollback_scope_validate();

CREATE TRIGGER platform_feature_flag_bundles_published_revision_scope BEFORE INSERT OR UPDATE ON kernel.platform_feature_flag_bundles FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER role_permissions_role_tenant_trg BEFORE INSERT OR UPDATE OF tenant_id, role_id ON kernel.role_permissions FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_parent_reference('roles', 'role_id');

CREATE TRIGGER roles_permission_scope_trg BEFORE UPDATE OF tenant_id ON kernel.roles FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_parent_scope_change('role_permissions', 'role_id');

CREATE TRIGGER roles_referenced_scope_trg BEFORE UPDATE OF tenant_id, company_id ON kernel.roles FOR EACH ROW EXECUTE FUNCTION public.prevent_shared_catalog_scope_change('user_roles', 'role_id');

CREATE TRIGGER tenant_plugin_settings_published_revision_scope BEFORE INSERT OR UPDATE ON kernel.tenant_plugin_settings FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER trg_user_roles_require_auth_user_id BEFORE INSERT OR UPDATE ON kernel.user_roles FOR EACH ROW EXECUTE FUNCTION public.enforce_user_roles_auth_user_id();

CREATE TRIGGER user_roles_auth_user_tenant_trg BEFORE INSERT OR UPDATE OF tenant_id, auth_user_id ON kernel.user_roles FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_parent_reference('users', 'auth_user_id');

CREATE TRIGGER user_roles_role_scope_trg BEFORE INSERT OR UPDATE OF role_id, tenant_id, company_id ON kernel.user_roles FOR EACH ROW EXECUTE FUNCTION public.validate_shared_catalog_reference('roles', 'role_id');

CREATE TRIGGER trg_user_sessions_updated_at BEFORE UPDATE ON kernel.user_sessions FOR EACH ROW EXECUTE FUNCTION public.set_row_updated_at();

CREATE TRIGGER users_api_key_creator_scope_trg BEFORE UPDATE OF tenant_id ON kernel.users FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_parent_scope_change('company_api_keys', 'created_by');

CREATE TRIGGER users_invitation_inviter_scope_trg BEFORE UPDATE OF tenant_id ON kernel.users FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_parent_scope_change('company_invitations', 'invited_by');

CREATE TRIGGER users_revision_approver_scope_trg BEFORE UPDATE OF tenant_id ON kernel.users FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_parent_scope_change('code_revisions', 'approved_by_id');

CREATE TRIGGER users_revision_submitter_scope_trg BEFORE UPDATE OF tenant_id ON kernel.users FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_parent_scope_change('code_revisions', 'submitted_by_id');

CREATE TRIGGER users_role_assignment_scope_trg BEFORE UPDATE OF tenant_id ON kernel.users FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_parent_scope_change('user_roles', 'auth_user_id');

CREATE TRIGGER trg_b2b_contracts_default_currency BEFORE INSERT ON commerce.b2b_contracts FOR EACH ROW EXECUTE FUNCTION public.default_currency_from_company();

CREATE TRIGGER trg_b2b_tiers_default_currency BEFORE INSERT ON commerce.b2b_tiers FOR EACH ROW EXECUTE FUNCTION public.default_currency_from_company();

CREATE TRIGGER cash_movements_reason_scope_trg BEFORE INSERT OR UPDATE OF reason_id, tenant_id, company_id ON commerce.cash_movements FOR EACH ROW EXECUTE FUNCTION public.validate_shared_catalog_reference('cash_transaction_reasons', 'reason_id');

CREATE CONSTRAINT TRIGGER cash_movements_session_event_window_trg AFTER INSERT OR UPDATE ON commerce.cash_movements DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.pos_session_event_write_guard();

CREATE CONSTRAINT TRIGGER cash_session_variance_movement_trg AFTER INSERT OR UPDATE ON commerce.cash_movements DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_cash_session_variance_movement();

CREATE CONSTRAINT TRIGGER trg_cash_return_reference AFTER INSERT OR DELETE OR UPDATE ON commerce.cash_movements DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.cash_return_check_reference();

CREATE TRIGGER cash_reasons_referenced_scope_trg BEFORE UPDATE OF tenant_id, company_id ON commerce.cash_transaction_reasons FOR EACH ROW EXECUTE FUNCTION public.prevent_shared_catalog_scope_change('cash_movements', 'reason_id');

CREATE CONSTRAINT TRIGGER cashier_session_variance_source_trg AFTER UPDATE OF tenant_id, company_id, register_id, cashier_id, status, closing_balance, variance ON commerce.cashier_sessions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.recheck_cash_session_variance_movements();

CREATE CONSTRAINT TRIGGER cashier_sessions_event_recheck_trg AFTER UPDATE ON commerce.cashier_sessions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.pos_session_event_recheck();

CREATE TRIGGER trg_cashier_sessions_updated_at BEFORE UPDATE ON commerce.cashier_sessions FOR EACH ROW EXECUTE FUNCTION public.set_row_updated_at();

CREATE TRIGGER end_of_day_snapshot_session_mapping_trg BEFORE INSERT OR UPDATE OF tenant_id, company_id, register_id, session_id, snapshot_date, total_sales, total_refunds, total_cash, total_card, raw_payload ON commerce.end_of_day_snapshots FOR EACH ROW EXECUTE FUNCTION public.validate_end_of_day_snapshot_session();

CREATE TRIGGER trg_product_variants_sync_barcodes AFTER INSERT OR DELETE OR UPDATE OF barcode, barcodes, packaging, additional_packages, deleted_at, tenant_id, company_id, product_id ON commerce.product_variants FOR EACH ROW EXECUTE FUNCTION public.product_variants_sync_barcodes();

CREATE TRIGGER trg_products_sync_barcodes AFTER INSERT OR DELETE OR UPDATE OF barcode, barcodes, upc, ean, packaging, deleted_at, tenant_id, company_id ON commerce.products FOR EACH ROW EXECUTE FUNCTION public.products_sync_barcodes();

CREATE CONSTRAINT TRIGGER returns_session_event_window_trg AFTER INSERT OR UPDATE ON commerce.returns DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.pos_session_event_write_guard();

CREATE CONSTRAINT TRIGGER trg_invoice_allocations_recheck_return AFTER DELETE OR UPDATE ON commerce.returns DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.invoice_allocation_recheck_source();

CREATE CONSTRAINT TRIGGER trg_returns_recheck_cash_reference AFTER INSERT OR DELETE OR UPDATE ON commerce.returns DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.returns_recheck_cash_reference();

CREATE CONSTRAINT TRIGGER trg_returns_sale_refund_integrity AFTER INSERT OR DELETE OR UPDATE ON commerce.returns DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.returns_check_sale_refunds();

CREATE CONSTRAINT TRIGGER sales_session_event_window_trg AFTER INSERT OR UPDATE ON commerce.sales DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.pos_session_event_write_guard();

CREATE TRIGGER trg_sales_default_currency BEFORE INSERT ON commerce.sales FOR EACH ROW EXECUTE FUNCTION public.sales_default_currency();

CREATE CONSTRAINT TRIGGER trg_sales_recheck_return_refunds AFTER UPDATE OF id, tenant_id, company_id, customer_id, sale_date, total, items ON commerce.sales DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.sales_recheck_return_refunds();

CREATE TRIGGER unit_of_measures_base_reference_trg BEFORE INSERT OR UPDATE OF base_unit_id, tenant_id, company_id, uom_type, is_base_unit ON commerce.unit_of_measures FOR EACH ROW EXECUTE FUNCTION public.validate_uom_base_reference();

CREATE TRIGGER unit_of_measures_referenced_base_trg BEFORE UPDATE OF tenant_id, company_id, uom_type, is_base_unit ON commerce.unit_of_measures FOR EACH ROW EXECUTE FUNCTION public.prevent_referenced_uom_base_change();

CREATE TRIGGER trg_purchase_orders_default_currency BEFORE INSERT ON supply.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.purchase_orders_default_currency();

CREATE TRIGGER trg_vendors_default_currency BEFORE INSERT ON supply.vendors FOR EACH ROW EXECUTE FUNCTION public.default_currency_from_company();

CREATE TRIGGER trg_budget_lines_base_currency BEFORE INSERT OR UPDATE OF currency, company_id ON finance.budget_lines FOR EACH ROW EXECUTE FUNCTION public.budget_lines_base_currency();

CREATE TRIGGER trg_budget_lines_guard BEFORE INSERT OR DELETE OR UPDATE ON finance.budget_lines FOR EACH ROW EXECUTE FUNCTION public.budget_lines_guard();

CREATE TRIGGER trg_budget_lines_sync_total AFTER INSERT OR DELETE OR UPDATE ON finance.budget_lines FOR EACH ROW EXECUTE FUNCTION public.budget_lines_sync_total();

CREATE TRIGGER trg_budgets_guard BEFORE INSERT OR DELETE OR UPDATE ON finance.budgets FOR EACH ROW EXECUTE FUNCTION public.budgets_guard();

CREATE TRIGGER trg_depreciation_schedules_base_currency BEFORE INSERT OR UPDATE OF currency, company_id ON finance.depreciation_schedules FOR EACH ROW EXECUTE FUNCTION public.depreciation_schedules_base_currency();

CREATE CONSTRAINT TRIGGER trg_invoice_allocation_source_scope AFTER INSERT OR UPDATE ON finance.invoice_allocations DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.invoice_allocation_check_new();

CREATE CONSTRAINT TRIGGER trg_invoice_allocations_recheck_invoice AFTER DELETE OR UPDATE ON finance.invoices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.invoice_allocation_recheck_source();

CREATE TRIGGER trg_invoices_default_currency BEFORE INSERT ON finance.invoices FOR EACH ROW EXECUTE FUNCTION public.sales_default_currency();

CREATE TRIGGER trg_invoices_stamp_lifecycle_dates BEFORE INSERT OR UPDATE OF status, invoice_date, issued_at, paid_at ON finance.invoices FOR EACH ROW EXECUTE FUNCTION public.invoices_stamp_lifecycle_dates();

CREATE CONSTRAINT TRIGGER journals_balanced AFTER INSERT OR UPDATE OF status ON finance.journals DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_journal_balanced();

CREATE TRIGGER journals_date_sync AFTER UPDATE OF journal_date ON finance.journals FOR EACH ROW WHEN ((old.journal_date IS DISTINCT FROM new.journal_date)) EXECUTE FUNCTION public.sync_ledger_line_dates();

CREATE TRIGGER journals_entry_account_labels_trg BEFORE INSERT OR UPDATE OF entries, tenant_id, company_id ON finance.journals FOR EACH ROW EXECUTE FUNCTION public.normalize_journal_entry_account_labels();

CREATE CONSTRAINT TRIGGER trg_invoice_allocations_recheck_payment AFTER DELETE OR UPDATE ON finance.payments DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.invoice_allocation_recheck_source();

CREATE TRIGGER trg_payments_default_completed_date BEFORE INSERT OR UPDATE OF status ON finance.payments FOR EACH ROW EXECUTE FUNCTION public.payments_default_completed_date();

CREATE TRIGGER trg_payments_default_currency BEFORE INSERT ON finance.payments FOR EACH ROW EXECUTE FUNCTION public.payments_default_currency();

CREATE CONSTRAINT TRIGGER trg_payments_reference_scope AFTER INSERT OR UPDATE ON finance.payments DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.payments_reference_scope_check();

CREATE TRIGGER trg_tax_reports_net_tax BEFORE INSERT OR UPDATE ON finance.tax_reports FOR EACH ROW EXECUTE FUNCTION public.tax_reports_derive_net_tax();

CREATE CONSTRAINT TRIGGER transaction_ledgers_balanced AFTER INSERT OR DELETE OR UPDATE ON finance.transaction_ledgers DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_journal_balanced();

CREATE TRIGGER transaction_ledgers_date BEFORE INSERT OR UPDATE OF journal_id, transaction_date ON finance.transaction_ledgers FOR EACH ROW EXECUTE FUNCTION public.set_ledger_line_date();

CREATE TRIGGER transaction_ledgers_minor_units BEFORE INSERT OR UPDATE OF debit, credit, company_id ON finance.transaction_ledgers FOR EACH ROW EXECUTE FUNCTION public.check_ledger_minor_units();

CREATE TRIGGER transaction_ledgers_sealed BEFORE DELETE OR UPDATE ON finance.transaction_ledgers FOR EACH ROW EXECUTE FUNCTION public.guard_sealed_journal_lines();

CREATE TRIGGER employees_link_member_after_trg AFTER INSERT ON people.employees FOR EACH ROW EXECUTE FUNCTION public.erp_link_member_employee_after();

CREATE TRIGGER employees_link_member_before_trg BEFORE INSERT ON people.employees FOR EACH ROW EXECUTE FUNCTION public.erp_link_member_employee_before();

CREATE TRIGGER trg_job_postings_default_currency BEFORE INSERT ON people.job_postings FOR EACH ROW EXECUTE FUNCTION public.default_currency_from_company();

CREATE TRIGGER timesheet_entries_in_timesheet BEFORE INSERT OR UPDATE OF timesheet_id, work_date, employee_id, company_id ON people.timesheet_entries FOR EACH ROW EXECUTE FUNCTION public.timesheet_entry_in_timesheet();

CREATE TRIGGER trg_tip_entries_default_currency BEFORE INSERT ON people.tip_entries FOR EACH ROW EXECUTE FUNCTION public.default_currency_from_company();

CREATE TRIGGER appointments_slot_guard BEFORE INSERT OR UPDATE ON crm_ops.appointments FOR EACH ROW EXECUTE FUNCTION public.enforce_appointment_slot();

CREATE TRIGGER customer_subscriptions_plan_scope_trg BEFORE INSERT OR UPDATE OF tenant_id, company_id, plan_id ON crm_ops.customer_subscriptions FOR EACH ROW EXECUTE FUNCTION public.validate_shared_catalog_reference('subscription_plans', 'plan_id');

CREATE TRIGGER trg_customer_subscriptions_default_currency BEFORE INSERT ON crm_ops.customer_subscriptions FOR EACH ROW EXECUTE FUNCTION public.customer_subscriptions_default_currency();

CREATE TRIGGER customers_link_member_after_trg AFTER INSERT ON crm_ops.customers FOR EACH ROW EXECUTE FUNCTION public.erp_link_member_customer_after();

CREATE TRIGGER customers_link_member_before_trg BEFORE INSERT ON crm_ops.customers FOR EACH ROW EXECUTE FUNCTION public.erp_link_member_customer_before();

CREATE TRIGGER issued_tickets_void_restock AFTER UPDATE ON crm_ops.issued_tickets FOR EACH ROW WHEN (((old.status = 'issued'::text) AND (NOT COALESCE(old.voided, false)) AND ((new.status = 'voided'::text) OR COALESCE(new.voided, false)))) EXECUTE FUNCTION public.restock_voided_issued_ticket();

CREATE TRIGGER subscription_plans_referenced_scope_trg BEFORE UPDATE OF tenant_id, company_id ON crm_ops.subscription_plans FOR EACH ROW EXECUTE FUNCTION public.prevent_shared_catalog_scope_change('customer_subscriptions', 'plan_id');

CREATE TRIGGER task_templates_referenced_scope_trg BEFORE UPDATE OF tenant_id, company_id ON crm_ops.task_templates FOR EACH ROW EXECUTE FUNCTION public.prevent_shared_catalog_scope_change('tasks', 'template_id');

CREATE TRIGGER tasks_template_scope_trg BEFORE INSERT OR UPDATE OF template_id, tenant_id, company_id ON crm_ops.tasks FOR EACH ROW EXECUTE FUNCTION public.validate_shared_catalog_reference('task_templates', 'template_id');

CREATE TRIGGER trg_ticket_types_default_currency BEFORE INSERT ON crm_ops.ticket_types FOR EACH ROW EXECUTE FUNCTION public.default_currency_from_company();

CREATE TRIGGER dashboard_definition_scope_immutable BEFORE UPDATE OF tenant_id, company_id, dashboard_key ON analytics.dashboard_definitions FOR EACH ROW EXECUTE FUNCTION public.dashboard_definition_scope_immutable();

CREATE CONSTRAINT TRIGGER dashboard_widget_definition_scope_chk AFTER INSERT OR UPDATE OF tenant_id, company_id, dashboard_definition_id, dashboard_key ON analytics.dashboard_widget_instances DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION public.dashboard_widget_definition_scope_validate();

CREATE TRIGGER decision_tables_published_revision_scope BEFORE INSERT OR UPDATE ON automation.decision_tables FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER platform_logic_templates_published_revision_scope BEFORE INSERT OR UPDATE ON automation.platform_logic_templates FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER platform_workflow_templates_published_revision_scope BEFORE INSERT OR UPDATE ON automation.platform_workflow_templates FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER tenant_logic_templates_published_revision_scope BEFORE INSERT OR UPDATE ON automation.tenant_logic_templates FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER tenant_workflow_templates_published_revision_scope BEFORE INSERT OR UPDATE ON automation.tenant_workflow_templates FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

CREATE TRIGGER workflows_published_revision_scope BEFORE INSERT OR UPDATE ON automation.workflows FOR EACH ROW EXECUTE FUNCTION public.validate_published_revision_reference();

ALTER TABLE kernel.approval_chains ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.approval_token_nonces ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.approval_workflows ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.auth_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.auth_totp_used_steps ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.code_revisions ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.companies ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.company_api_keys ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.company_invitations ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.company_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.document_locks ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.document_sequences ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.entity_revisions ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.event_outbox ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.event_outbox_dead ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.event_outbox_deliveries ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.idempotency_records ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.permissions ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.role_permissions ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.role_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.roles ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.stripe_customers ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.stripe_invoices ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.stripe_payment_methods ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.stripe_subscriptions ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.system_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.tenant_erp_security ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.tenant_modules ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.tenant_plugin_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.tenant_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.user_preferences ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.user_roles ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.user_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE kernel.users ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.b2b_contracts ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.b2b_tiers ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.brands ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.cash_movements ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.cash_transaction_reasons ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.cashier_ledgers ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.cashier_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.coupon_redemptions ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.coupons ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.end_of_day_snapshots ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.gift_card_pins ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.gift_card_transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.gift_cards ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.loyalty_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.loyalty_ledgers ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.loyalty_programs ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.loyalty_rewards ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.packages ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.parked_orders ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.pos_audit_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.pos_currency_relabel_000342 ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.pos_devices ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.pos_tenant_security ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.pos_terminal_configs ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.pos_user_activity ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.price_histories ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.price_lists ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.product_attributes ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.product_barcodes ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.product_variants ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.products ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.promotions ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.quotations ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.receipt_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.receipts ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.registers ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.returns ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.rma_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.rma_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.sale_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.sale_promotion_claims ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.sales ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.sales_orders ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce.unit_of_measures ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.batches ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.forecast_models ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.forecast_predictions ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.goods_receipts ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.invoice_stock_documents ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.landed_costs ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.purchase_order_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.purchase_orders ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.rfqs ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.serial_numbers ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_adjustments ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_count_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_counts ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_levels ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_movements ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_reservations ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_transfer_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.stock_transfers ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.vendor_contracts ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.vendor_quotations ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.vendors ENABLE ROW LEVEL SECURITY;

ALTER TABLE supply.warehouses ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.asset_categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.bank_statement_lines ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.budget_lines ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.budgets ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.chart_of_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.cost_centers ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.currencies ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.depreciation_entries ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.depreciation_schedules ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.exchange_rates ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.expenses ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.fiscal_periods ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.fixed_assets ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.invoice_allocations ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.invoices ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.journal_post_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.journals ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.posting_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.tax_entries ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.tax_reports ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.tax_rules ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.tax_zones ENABLE ROW LEVEL SECURITY;

ALTER TABLE finance.transaction_ledgers ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.attendance ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.benefit_enrollments ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.benefit_plans ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.commission_entries ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.commission_rules ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.company_holidays ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.departments ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.employee_salary_components ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.employees ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.interview_canvas_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.job_applications ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.job_postings ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.leave_balance_adjustments ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.leave_balances ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.leave_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.leave_types ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payroll_leave_days ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payroll_liabilities ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payroll_remittances ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payroll_runs ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payroll_tax_brackets ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payslip_lines ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.payslips ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.performance_goals ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.performance_reviews ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.projects ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.salary_components ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.schedules ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.shifts ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.time_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.timesheet_entries ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.timesheets ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.tip_entries ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.training_courses ENABLE ROW LEVEL SECURITY;

ALTER TABLE people.training_enrollments ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.appointments ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.booking_services ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.comments ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_balance_split_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_balance_split_review ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_groups ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_interactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_segments ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_subscriptions ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customer_transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.customers ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.document_versions ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.documents ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.event_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.events ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.issued_tickets ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.kb_bookmarks ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.members ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.membership_tiers ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.reservations ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.subscription_plans ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.support_articles ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.support_cases ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.table_layouts ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.task_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.tasks ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.ticket_comments ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.ticket_types ENABLE ROW LEVEL SECURITY;

ALTER TABLE crm_ops.tickets ENABLE ROW LEVEL SECURITY;

ALTER TABLE analytics.dashboard_definitions ENABLE ROW LEVEL SECURITY;

ALTER TABLE analytics.dashboard_widget_instances ENABLE ROW LEVEL SECURITY;

ALTER TABLE analytics.dashboards ENABLE ROW LEVEL SECURITY;

ALTER TABLE analytics.import_file_metrics ENABLE ROW LEVEL SECURITY;

ALTER TABLE analytics.import_histories ENABLE ROW LEVEL SECURITY;

ALTER TABLE analytics.import_rejections ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.ai_tenant_quotas ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.ai_usage_monthly ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.decision_tables ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.logic_bundle_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.logic_executions ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.logic_process_runs ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.plugin_webhook_dead_letters ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.serverless_functions ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.template_partials ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.tenant_logic_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.tenant_workflow_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.webhook_delivery_queue ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.webhook_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.webhooks ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_bot_triggers ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_bots ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_collaborators ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_credentials ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_databases ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_dataset_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_datasets ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_email_triggers ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_emails ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_endpoint_triggers ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_endpoints ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_executions ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_feedback ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_feedback_criteria ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_integrations ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_queues ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_run_waits ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_scheduled_triggers ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_schemas ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_secrets ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_shares ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_tags ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflow_templates ENABLE ROW LEVEL SECURITY;

ALTER TABLE automation.workflows ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON kernel.approval_chains USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.approval_token_nonces USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.approval_workflows USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.audit_logs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.auth_tokens USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.auth_totp_used_steps USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.code_revisions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.companies USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.company_api_keys USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.company_invitations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.company_settings USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.document_locks USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.document_sequences USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.entity_revisions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.event_outbox USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.event_outbox_dead USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.event_outbox_deliveries USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.idempotency_records USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.notifications USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.permissions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.role_permissions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.role_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON kernel.role_templates FOR SELECT USING (((tenant_id IS NULL) AND (company_id IS NULL)));

CREATE POLICY tenant_isolation ON kernel.roles USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON kernel.roles FOR SELECT USING ((tenant_id IS NULL));

CREATE POLICY tenant_isolation ON kernel.stripe_customers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.stripe_invoices USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.stripe_payment_methods USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.stripe_subscriptions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.system_settings USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.tenant_erp_security USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.tenant_modules USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.tenant_plugin_settings USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.tenant_settings USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.user_preferences USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.user_roles USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.user_sessions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON kernel.users USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.b2b_contracts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.b2b_tiers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.brands USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.cash_movements USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.cash_transaction_reasons USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON commerce.cash_transaction_reasons FOR SELECT USING ((tenant_id IS NULL));

CREATE POLICY tenant_isolation ON commerce.cashier_ledgers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.cashier_sessions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.categories USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.coupon_redemptions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.coupons USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.end_of_day_snapshots USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.gift_card_pins USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.gift_card_transactions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.gift_cards USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.loyalty_accounts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.loyalty_ledgers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.loyalty_programs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.loyalty_rewards USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.packages USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.parked_orders USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.pos_audit_log USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.pos_currency_relabel_000342 USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.pos_devices USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.pos_tenant_security USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.pos_terminal_configs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.pos_user_activity USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.price_histories USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.price_lists USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.product_attributes USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.product_barcodes USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.product_variants USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.products USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.promotions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.quotations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.receipt_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.receipts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.registers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.returns USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.rma_items USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.rma_requests USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.sale_items USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.sale_promotion_claims USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.sales USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.sales_orders USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON commerce.unit_of_measures USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON commerce.unit_of_measures FOR SELECT USING (((tenant_id IS NULL) AND (company_id IS NULL)));

CREATE POLICY tenant_isolation ON supply.batches USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.forecast_models USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.forecast_predictions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.goods_receipts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.invoice_stock_documents USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.landed_costs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.purchase_order_items USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.purchase_orders USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.rfqs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.serial_numbers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_adjustments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_count_items USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_counts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_levels USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_movements USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_reservations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_transfer_items USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.stock_transfers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.vendor_contracts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.vendor_quotations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.vendors USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON supply.warehouses USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.asset_categories USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.bank_statement_lines USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.budget_lines USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.budgets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.chart_of_accounts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.cost_centers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.currencies USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON finance.currencies FOR SELECT USING ((tenant_id IS NULL));

CREATE POLICY tenant_isolation ON finance.depreciation_entries USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.depreciation_schedules USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.exchange_rates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.expenses USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.fiscal_periods USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.fixed_assets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.invoice_allocations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.invoices USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.journal_post_requests USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.journals USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.payments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.posting_accounts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.tax_entries USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.tax_reports USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.tax_rules USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON finance.tax_rules FOR SELECT USING ((tenant_id IS NULL));

CREATE POLICY tenant_isolation ON finance.tax_zones USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON finance.transaction_ledgers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.attendance USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.benefit_enrollments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.benefit_plans USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.commission_entries USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.commission_rules USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.company_holidays USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.departments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.employee_salary_components USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.employees USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.interview_canvas_sessions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.job_applications USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.job_postings USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.leave_balance_adjustments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.leave_balances USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.leave_requests USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.leave_types USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payroll_leave_days USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payroll_liabilities USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payroll_remittances USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payroll_runs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payroll_tax_brackets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payslip_lines USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.payslips USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.performance_goals USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.performance_reviews USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.projects USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.salary_components USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.schedules USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.shifts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.time_logs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.timesheet_entries USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.timesheets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.tip_entries USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.training_courses USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON people.training_enrollments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.appointments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.booking_services USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.comments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_balance_split_log USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_balance_split_review USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_groups USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_interactions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_segments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_subscriptions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customer_transactions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.customers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.document_versions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.documents USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.event_sessions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.events USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.issued_tickets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.kb_bookmarks USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid))) WITH CHECK (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.members USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.membership_tiers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.reservations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.subscription_plans USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.support_articles USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.support_cases USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.table_layouts USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.task_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation_platform_seeded_select ON crm_ops.task_templates FOR SELECT USING (((tenant_id IS NULL) AND (company_id IS NULL)));

CREATE POLICY tenant_isolation ON crm_ops.tasks USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.ticket_comments USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.ticket_types USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON crm_ops.tickets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON analytics.dashboard_definitions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON analytics.dashboard_widget_instances USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON analytics.dashboards USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON analytics.import_file_metrics USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON analytics.import_histories USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON analytics.import_rejections USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.ai_tenant_quotas USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.ai_usage_monthly USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.decision_tables USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.logic_bundle_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.logic_executions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.logic_process_runs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.plugin_webhook_dead_letters USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.serverless_functions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.template_partials USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.tenant_logic_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.tenant_workflow_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.webhook_delivery_queue USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.webhook_logs USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.webhooks USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_bot_triggers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_bots USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_collaborators USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_credentials USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_databases USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_dataset_items USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_datasets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_email_triggers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_emails USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_endpoint_triggers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_endpoints USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_executions USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_feedback USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_feedback_criteria USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_integrations USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_queues USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_run_waits USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_scheduled_triggers USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_schemas USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_secrets USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_shares USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_tags USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflow_templates USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE POLICY tenant_isolation ON automation.workflows USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

COMMENT ON COLUMN kernel.users.linearbits_member IS 'Account of a LinearBits member in this workspace, signed in to through LinearBits; its email may name the member''s accounts in other workspaces.';

COMMENT ON TABLE kernel.audit_logs IS 'append-only audit log — partitioning by created_at deferred to maintenance window (GAP-199)';

COMMENT ON COLUMN people.payroll_tax_brackets.rate IS 'Marginal tax rate as a PERCENT (10 = 10%), 0-100.';

COMMENT ON COLUMN people.payroll_tax_brackets.up_to IS 'Annual upper bound of the band in the company currency; NULL means no upper limit (the top band).';

COMMENT ON TABLE people.payroll_tax_brackets IS 'Progressive annual income-tax bands per company. Annualized taxable pay above the previous band''s up_to and up to this band''s up_to is taxed at rate.';

COMMENT ON COLUMN automation.templates.version IS 'Monotonically increasing version counter';


-- Seed deterministic System Tenant and System Company for platform-scoped records.
INSERT INTO kernel.tenants (id, name, code, tenant_type, is_system, is_active)
VALUES (kernel.system_tenant_id(), 'LinearBits Platform', 'SYSTEM', 'system', true, true)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE prev_bypass text := current_setting('app.bypass_rls', true);
BEGIN
  PERFORM set_config('app.bypass_rls', 'true', true);
  INSERT INTO kernel.companies (id, tenant_id, name, code, is_system, is_active, currency)
  VALUES (kernel.system_company_id(), kernel.system_tenant_id(), 'LinearBits Platform', 'SYSTEM', true, true, 'USD')
  ON CONFLICT (id) DO NOTHING;
  PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
END $$;

-- Preserve ERP internal migration state markers expected by ERP finance/promotion modules.
INSERT INTO commerce.migration_000094_promotion_schema_state (singleton, had_buy_quantity, had_get_quantity, had_tiers) VALUES (true, true, true, true) ON CONFLICT DO NOTHING;
INSERT INTO finance.migration_000096_invoice_metadata_state (singleton, had_payment_method, had_tags) VALUES (true, false, false) ON CONFLICT DO NOTHING;
