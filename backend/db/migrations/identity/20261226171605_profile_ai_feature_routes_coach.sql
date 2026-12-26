-- Allow dedicated 'coach' per-feature LLM routing alongside resume/writing/apply.

-- allow-destructive: widens CHECK constraint to include 'coach'; no rows or columns are removed
ALTER TABLE identity.profile_ai_feature_routes
    DROP CONSTRAINT IF EXISTS profile_ai_feature_routes_feature_check;

ALTER TABLE identity.profile_ai_feature_routes
    ADD CONSTRAINT profile_ai_feature_routes_feature_check
    CHECK (feature = ANY (ARRAY['resume'::text, 'writing'::text, 'apply'::text, 'coach'::text]))
    NOT VALID;

ALTER TABLE identity.profile_ai_feature_routes
    VALIDATE CONSTRAINT profile_ai_feature_routes_feature_check;
