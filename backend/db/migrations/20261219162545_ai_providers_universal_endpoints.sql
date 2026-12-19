-- Expand user BYOK AI provider catalog to support DeepSeek, local/self-hosted
-- endpoints (Ollama, LM Studio), and custom OpenAI-compatible endpoints.
-- Custom/local endpoints store base_url, an optional user label, and whether an
-- API key was supplied (local Ollama/LM Studio often run without a key).

ALTER TABLE public.profile_ai_integrations
    DROP CONSTRAINT IF EXISTS profile_ai_integrations_provider_check;

ALTER TABLE public.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_provider_check
    CHECK (provider = ANY (ARRAY[
        'openai'::text,
        'anthropic'::text,
        'gemini'::text,
        'deepseek'::text,
        'xai'::text,
        'mistral'::text,
        'groq'::text,
        'openrouter'::text,
        'ollama'::text,
        'lmstudio'::text,
        'custom'::text
    ]));

ALTER TABLE public.profile_ai_integrations
    ADD COLUMN IF NOT EXISTS base_url text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS label text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS has_api_key boolean NOT NULL DEFAULT true;

ALTER TABLE public.profile_ai_integrations
    DROP CONSTRAINT IF EXISTS profile_ai_integrations_base_url_len_check;

ALTER TABLE public.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_base_url_len_check
    CHECK (length(base_url) <= 500);

ALTER TABLE public.profile_ai_integrations
    DROP CONSTRAINT IF EXISTS profile_ai_integrations_label_len_check;

ALTER TABLE public.profile_ai_integrations
    ADD CONSTRAINT profile_ai_integrations_label_len_check
    CHECK (length(label) <= 80);

ALTER TABLE public.profile_ai_feature_routes
    DROP CONSTRAINT IF EXISTS profile_ai_feature_routes_provider_check;

ALTER TABLE public.profile_ai_feature_routes
    ADD CONSTRAINT profile_ai_feature_routes_provider_check
    CHECK (provider = ANY (ARRAY[
        'openai'::text,
        'anthropic'::text,
        'gemini'::text,
        'deepseek'::text,
        'xai'::text,
        'mistral'::text,
        'groq'::text,
        'openrouter'::text,
        'ollama'::text,
        'lmstudio'::text,
        'custom'::text
    ]));
