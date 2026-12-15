-- Migration: 20261203092440_ml_news_impression_features.sql
-- Consolidated from ml/services/news/migrations/001_impression_features.sql so
-- backend/db/migrations/ is the single canonical home for PostgreSQL schema migrations.

create table if not exists public.linearml_news_impression_features (
    request_id text not null,
    owner_id text not null,
    story_id text not null,
    surface text not null check (surface = 'foryou'),
    occurred_at timestamptz not null,
    feature_schema_version integer not null check (feature_schema_version = 1),
    affinity double precision not null check (affinity >= 0 and affinity <= 1),
    embedding_sim double precision not null check (embedding_sim >= 0 and embedding_sim <= 1),
    relation double precision not null check (relation >= 0 and relation <= 1),
    popularity double precision not null check (popularity >= 0 and popularity <= 1),
    importance double precision not null check (importance >= 0 and importance <= 1),
    recency double precision not null check (recency >= 0 and recency <= 1),
    sentiment_abs double precision not null check (sentiment_abs >= 0 and sentiment_abs <= 1),
    social double precision not null check (social >= 0 and social <= 1),
    ingested_at timestamptz not null default now(),
    primary key (request_id, owner_id, story_id)
);

create index if not exists linearml_news_impression_features_occurred_at_idx
    on public.linearml_news_impression_features (occurred_at);
