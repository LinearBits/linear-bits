package learning

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

func itemEmbedText(title, summary string, objectives, skills []string) string {
	parts := []string{strings.TrimSpace(title)}
	if s := strings.TrimSpace(summary); s != "" {
		parts = append(parts, s)
	}
	if len(objectives) > 0 {
		parts = append(parts, strings.Join(objectives, "; "))
	}
	if len(skills) > 0 {
		parts = append(parts, "Skills: "+strings.Join(skills, ", "))
	}
	text := strings.TrimSpace(strings.Join(parts, "\n"))
	if runes := []rune(text); len(runes) > maxEmbedItemRunes {
		text = string(runes[:maxEmbedItemRunes])
	}
	return text
}

func (r *Repository) ListItemsNeedingEmbedding(ctx context.Context, limit int, activeModel string) ([]ItemEmbedSource, error) {
	if limit <= 0 || limit > contentEmbeddingCatalogCap {
		limit = contentEmbeddingBatch
	}
	activeModel = strings.TrimSpace(activeModel)
	// Each round that finds only empty-text rows stamps at least one of them, so
	// the pending set shrinks every iteration and the loop ends.
	for {
		out, emptyIDs, emptyVersions, err := r.listItemsNeedingEmbeddingOnce(ctx, limit, activeModel)
		if err != nil || len(emptyIDs) == 0 {
			return out, err
		}
		tag, err := r.db.Pool().Exec(ctx, markItemsEmbeddingSkippedQuery, emptyIDs, emptyVersions)
		if err != nil {
			return nil, err
		}
		if len(out) > 0 || tag.RowsAffected() == 0 {
			return out, nil
		}
	}
}

func (r *Repository) listItemsNeedingEmbeddingOnce(
	ctx context.Context, limit int, activeModel string,
) (out []ItemEmbedSource, emptyIDs, emptyVersions []string, err error) {
	rows, err := r.db.Pool().Query(ctx, listItemsNeedingEmbeddingQuery, limit, activeModel)
	if err != nil {
		return nil, nil, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, title, summary, version string
		var objectives, skills []string
		if err := rows.Scan(&id, &title, &summary, &objectives, &skills, &version); err != nil {
			return nil, nil, nil, err
		}
		text := itemEmbedText(title, summary, objectives, skills)
		if text == "" {
			emptyIDs = append(emptyIDs, id)
			emptyVersions = append(emptyVersions, version)
			continue
		}
		out = append(out, ItemEmbedSource{ID: id, Text: text, Version: version})
	}
	return out, emptyIDs, emptyVersions, rows.Err()
}

func (r *Repository) ListItemsWithEmbeddings(ctx context.Context, limit int) ([]ItemEmbedded, error) {
	if limit <= 0 || limit > contentEmbeddingCatalogCap {
		limit = contentEmbeddingCatalogCap
	}
	rows, err := r.db.Pool().Query(ctx, listItemsWithEmbeddingsQuery, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ItemEmbedded
	for rows.Next() {
		var it ItemEmbedded
		if err := rows.Scan(&it.ID, &it.Title, &it.TopicID, &it.SkillIDs, &it.Embedding, &it.Model); err != nil {
			return nil, err
		}
		if len(it.Embedding) == 0 {
			continue
		}
		out = append(out, it)
	}
	return out, rows.Err()
}

func (r *Repository) PublishedEmbeddingIDs(
	ctx context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	visible := make(map[string]struct{}, len(itemIDs))
	if len(itemIDs) == 0 {
		return visible, nil
	}
	rows, err := r.db.Pool().Query(ctx, listPublishedEmbeddingIDsQuery, itemIDs)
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

func validateItemEmbeddingWrite(itemID string, embedding []float64, model string) error {
	if itemID = strings.TrimSpace(itemID); itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
		return errContentEmbeddingItemRequired
	}
	if len(embedding) == 0 {
		return errContentEmbeddingVectorRequired
	}
	if strings.TrimSpace(model) == "" {
		return errContentEmbeddingModelRequired
	}
	return nil
}

const setItemEmbeddingSQL = `
update public.items
set embedding = $2, embedding_model = $3, embedding_dimensions = $4, embedding_skipped_at = null
where id = $1 and ($5::text = '' or xmin::text = $5)`

func (r *Repository) SaveItemEmbedding(ctx context.Context, itemID string, embedding []float64, model string) error {
	return r.setItemEmbedding(ctx, itemEmbeddingWrite{ItemID: itemID, Embedding: embedding}, model)
}

func (r *Repository) setItemEmbedding(ctx context.Context, write itemEmbeddingWrite, model string) error {
	if err := validateItemEmbeddingWrite(write.ItemID, write.Embedding, model); err != nil {
		return err
	}
	tag, err := r.db.Pool().Exec(ctx, setItemEmbeddingSQL, strings.TrimSpace(write.ItemID), write.Embedding, strings.TrimSpace(model), len(write.Embedding), write.Version)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errContentEmbeddingItemMissing
	}
	return nil
}

type itemEmbeddingWrite struct {
	Version   string
	ItemID    string
	Embedding []float64
}

// itemEmbeddingBatchWriter is an optional ContentEmbeddingStore extension: a
// pass writes up to a page of vectors, and one round trip each was most of the
// worker's database time. Errors are per write, in order.
type itemEmbeddingBatchWriter interface {
	SaveItemEmbeddings(ctx context.Context, writes []itemEmbeddingWrite, model string) []error
}

// SaveItemEmbeddings pipelines SaveItemEmbedding's update for every write.
func (r *Repository) SaveItemEmbeddings(ctx context.Context, writes []itemEmbeddingWrite, model string) []error {
	errs := make([]error, len(writes))
	model = strings.TrimSpace(model)
	batch := &pgx.Batch{}
	queued := make([]int, 0, len(writes))
	for i, write := range writes {
		if err := validateItemEmbeddingWrite(write.ItemID, write.Embedding, model); err != nil {
			errs[i] = err
			continue
		}
		batch.Queue(setItemEmbeddingSQL, strings.TrimSpace(write.ItemID), write.Embedding, model, len(write.Embedding), write.Version)
		queued = append(queued, i)
	}
	if len(queued) == 0 {
		return errs
	}
	results := r.db.Pool().SendBatch(ctx, batch)
	failed := false
	for _, i := range queued {
		tag, err := results.Exec()
		switch {
		case err != nil:
			failed = true
		case tag.RowsAffected() != 1:
			errs[i] = errContentEmbeddingItemMissing
		}
	}
	if err := results.Close(); err != nil {
		failed = true
	}
	if failed {
		// A pipelined batch runs as one implicit transaction, so one bad row
		// rolls back the rest. Redo row by row so it fails alone, as before.
		for _, i := range queued {
			errs[i] = r.setItemEmbedding(ctx, writes[i], model)
		}
	}
	return errs
}

func (r *Repository) WithEmbeddingWorkerLock(ctx context.Context, fn func(context.Context) error) (bool, error) {
	var workErr error
	ran, err := database.TryWithAdvisoryLock(ctx, r.db.Pool(), "learning:content-embedding-worker", func() { workErr = fn(ctx) })
	if err != nil {
		return false, err
	}
	return ran, workErr
}

var _ ContentEmbeddingStore = (*Repository)(nil)
