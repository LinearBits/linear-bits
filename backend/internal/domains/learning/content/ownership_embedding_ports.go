package content

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5"
)

// EmbeddingSourceRow holds raw catalog text fields for embedding generation.
type EmbeddingSourceRow struct {
	ID         string
	Title      string
	Summary    string
	Objectives []string
	Skills     []string
	Version    string
}

// EmbeddedItemRow holds a stored catalog embedding vector and metadata.
type EmbeddedItemRow struct {
	ID        string
	Title     string
	TopicID   string
	SkillIDs  []string
	Embedding []float64
	Model     string
}

// EmbeddingWrite carries one optimistic-locked embedding update.
type EmbeddingWrite struct {
	ItemID    string
	Version   string
	Embedding []float64
}

const listItemsNeedingEmbeddingPortSQL = `
select i.id,
       coalesce(i.title, ''),
       coalesce(i.summary, ''),
       coalesce(i.learning_objectives, '{}'),
       coalesce(i.skill_ids, '{}'),
       i.xmin::text
from learn.items i
join learn.courses c on c.id = i.course_id and c.archived_at is null
left join learn.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join learn.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
  and i.embedding_skipped_at is null
  and (
    i.embedding_dimensions = 0
    or ($2::text <> '' and coalesce(i.embedding_model, '') <> $2)
  )
order by i.topic_id collate "C", i.sort_order, i.id collate "C"
limit $1`

const markItemsEmbeddingSkippedPortSQL = `
with locked as materialized (
  select id from learn.items
  where id = any($1::text[])
  order by id collate "C"
  for update
)
update learn.items i
set embedding_skipped_at = now()
from unnest($1::text[], $2::text[]) as s(id, row_version), locked l
where i.id = s.id
  and l.id = i.id
  and i.xmin::text = s.row_version
  and i.embedding_dimensions = 0
  and i.embedding_skipped_at is null`

const setItemEmbeddingPortSQL = `
update learn.items
set embedding = $2, embedding_model = $3, embedding_dimensions = $4, embedding_skipped_at = null
where id = $1 and ($5::text = '' or xmin::text = $5)`

// ListEmbeddingSourceRows returns items needing an embedding (or re-embedding).
func (r *Repository) ListEmbeddingSourceRows(ctx context.Context, limit int, activeModel string) ([]EmbeddingSourceRow, error) {
	rows, err := r.db.Pool().Query(ctx, listItemsNeedingEmbeddingPortSQL, limit, strings.TrimSpace(activeModel))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []EmbeddingSourceRow
	for rows.Next() {
		var row EmbeddingSourceRow
		if err := rows.Scan(&row.ID, &row.Title, &row.Summary, &row.Objectives, &row.Skills, &row.Version); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// MarkEmbeddingSkipped stamps empty-text items whose xmin still matches versions.
func (r *Repository) MarkEmbeddingSkipped(ctx context.Context, ids, versions []string) (int64, error) {
	tag, err := r.db.Pool().Exec(ctx, markItemsEmbeddingSkippedPortSQL, ids, versions)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// SimilarVectorHit is a nearest-neighbor match returned by PG18 pgvector HNSW search.
type SimilarVectorHit struct {
	ID      string
	Title   string
	TopicID string
	Model   string
	Score   float64
}

// ListSimilarItemsByVector queries nearest published items in Postgres using
// pgvector halfvec cosine distance (backed by partial HNSW indexes for 1536/768/384).
func (r *Repository) ListSimilarItemsByVector(
	ctx context.Context,
	queryVec []float64,
	excludeID string,
	limit int,
	retiredPattern string,
) ([]SimilarVectorHit, error) {
	dims := len(queryVec)
	if dims == 0 || limit <= 0 {
		return []SimilarVectorHit{}, nil
	}
	var sql string
	switch dims {
	case 1536:
		sql = `
select i.id, coalesce(i.title, ''), coalesce(i.topic_id, ''), coalesce(i.embedding_model, ''),
       (1.0 - ((i.embedding_vec::public.halfvec(1536)) <=> (($1::real[])::public.vector::public.halfvec(1536))))::float8 as score
from learn.items i
where i.archived_at is null
  and i.published_at is not null
  and i.embedding_dimensions = 1536
  and i.embedding_vec is not null
  and ($2::text = '' or i.id <> $2::text)
  and coalesce(i.embedding_model, '') not like $4
order by (i.embedding_vec::public.halfvec(1536)) <=> (($1::real[])::public.vector::public.halfvec(1536)) asc
limit $3`
	case 768:
		sql = `
select i.id, coalesce(i.title, ''), coalesce(i.topic_id, ''), coalesce(i.embedding_model, ''),
       (1.0 - ((i.embedding_vec::public.halfvec(768)) <=> (($1::real[])::public.vector::public.halfvec(768))))::float8 as score
from learn.items i
where i.archived_at is null
  and i.published_at is not null
  and i.embedding_dimensions = 768
  and i.embedding_vec is not null
  and ($2::text = '' or i.id <> $2::text)
  and coalesce(i.embedding_model, '') not like $4
order by (i.embedding_vec::public.halfvec(768)) <=> (($1::real[])::public.vector::public.halfvec(768)) asc
limit $3`
	case 384:
		sql = `
select i.id, coalesce(i.title, ''), coalesce(i.topic_id, ''), coalesce(i.embedding_model, ''),
       (1.0 - ((i.embedding_vec::public.halfvec(384)) <=> (($1::real[])::public.vector::public.halfvec(384))))::float8 as score
from learn.items i
where i.archived_at is null
  and i.published_at is not null
  and i.embedding_dimensions = 384
  and i.embedding_vec is not null
  and ($2::text = '' or i.id <> $2::text)
  and coalesce(i.embedding_model, '') not like $4
order by (i.embedding_vec::public.halfvec(384)) <=> (($1::real[])::public.vector::public.halfvec(384)) asc
limit $3`
	default:
		sql = `
select i.id, coalesce(i.title, ''), coalesce(i.topic_id, ''), coalesce(i.embedding_model, ''),
       (1.0 - (i.embedding_vec <=> (($1::real[])::public.vector)))::float8 as score
from learn.items i
where i.archived_at is null
  and i.published_at is not null
  and i.embedding_dimensions = cardinality($1::real[])
  and i.embedding_vec is not null
  and ($2::text = '' or i.id <> $2::text)
  and coalesce(i.embedding_model, '') not like $4
order by i.embedding_vec <=> (($1::real[])::public.vector) asc
limit $3`
	}
	vec32 := make([]float32, dims)
	for i, v := range queryVec {
		vec32[i] = float32(v)
	}
	rows, err := r.db.Pool().Query(ctx, sql, vec32, strings.TrimSpace(excludeID), limit, retiredPattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SimilarVectorHit, 0, limit)
	for rows.Next() {
		var h SimilarVectorHit
		if err := rows.Scan(&h.ID, &h.Title, &h.TopicID, &h.Model, &h.Score); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}

// ListEmbeddedItemRows loads live published items carrying non-retired embeddings.
func (r *Repository) ListEmbeddedItemRows(ctx context.Context, limit int, retiredPattern string) ([]EmbeddedItemRow, error) {
	rows, err := r.db.Pool().Query(ctx, `
select i.id,
       coalesce(i.title, ''),
       coalesce(i.topic_id, ''),
       coalesce(i.skill_ids, '{}'),
       i.embedding, coalesce(i.embedding_model, '')
from learn.items i
join learn.courses c on c.id = i.course_id and c.archived_at is null
left join learn.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join learn.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
  and i.embedding_dimensions > 0
  and coalesce(i.embedding_model, '') not like $2
order by i.topic_id, i.sort_order
limit $1`, limit, retiredPattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []EmbeddedItemRow
	for rows.Next() {
		var row EmbeddedItemRow
		if err := rows.Scan(&row.ID, &row.Title, &row.TopicID, &row.SkillIDs, &row.Embedding, &row.Model); err != nil {
			return nil, err
		}
		if len(row.Embedding) == 0 {
			continue
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// PublishedEmbeddingItemIDs returns the subset of itemIDs that are live and published.
func (r *Repository) PublishedEmbeddingItemIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	visible := make(map[string]struct{}, len(itemIDs))
	if len(itemIDs) == 0 {
		return visible, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select i.id
from learn.items i
join learn.courses c on c.id = i.course_id and c.archived_at is null
left join learn.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join learn.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where i.id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		visible[id] = struct{}{}
	}
	return visible, rows.Err()
}

// SaveItemEmbedding writes one item's vector and reports whether the row matched.
func (r *Repository) SaveItemEmbedding(ctx context.Context, write EmbeddingWrite, model string) (bool, error) {
	tag, err := r.db.Pool().Exec(ctx, setItemEmbeddingPortSQL,
		strings.TrimSpace(write.ItemID), write.Embedding, strings.TrimSpace(model), len(write.Embedding), write.Version)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// SaveItemEmbeddingsBatch pipelines embedding updates and returns (matched, err) per index.
func (r *Repository) SaveItemEmbeddingsBatch(ctx context.Context, writes []EmbeddingWrite, model string) ([]bool, bool, error) {
	matched := make([]bool, len(writes))
	if len(writes) == 0 {
		return matched, false, nil
	}
	model = strings.TrimSpace(model)
	batch := &pgx.Batch{}
	for _, w := range writes {
		batch.Queue(setItemEmbeddingPortSQL, strings.TrimSpace(w.ItemID), w.Embedding, model, len(w.Embedding), w.Version)
	}
	results := r.db.Pool().SendBatch(ctx, batch)
	failed := false
	for i := range writes {
		tag, err := results.Exec()
		switch {
		case err != nil:
			failed = true
		case tag.RowsAffected() == 1:
			matched[i] = true
		}
	}
	if err := results.Close(); err != nil {
		failed = true
	}
	return matched, failed, nil
}
