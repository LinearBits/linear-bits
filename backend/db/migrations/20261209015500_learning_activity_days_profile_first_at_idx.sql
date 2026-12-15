-- Migration: 20261209015500_learning_activity_days_profile_first_at_idx.sql
-- Created to eliminate full 30-day bitmap index scans per profile in ML
-- account-feature queries (mlAccountFeaturesSQL / mlAccountFeaturesCoreSQL).

create index if not exists idx_learning_activity_days_profile_first_at
  on public.learning_activity_days (profile_id, first_at desc);
