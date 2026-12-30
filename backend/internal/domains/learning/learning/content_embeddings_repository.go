package learning

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	if limit <= 0 || limit > contentEmbeddingCatalogCap {
		limit = contentEmbeddingBatch
	}
	activeModel = strings.TrimSpace(activeModel)
	for {
		rows, err := r.catalog.ListEmbeddingSourceRows(ctx, limit, activeModel)
		if err != nil {
			return nil, err
		}
		var (
			out           []ItemEmbedSource
			emptyIDs      []string
			emptyVersions []string
		)
		for _, row := range rows {
			text := itemEmbedText(row.Title, row.Summary, row.Objectives, row.Skills)
			if text == "" {
				emptyIDs = append(emptyIDs, row.ID)
				emptyVersions = append(emptyVersions, row.Version)
				continue
			}
			out = append(out, ItemEmbedSource{ID: row.ID, Text: text, Version: row.Version})
		}
		if len(emptyIDs) == 0 {
			return out, nil
		}
		affected, err := r.catalog.MarkEmbeddingSkipped(ctx, emptyIDs, emptyVersions)
		if err != nil {
			return nil, err
		}
		if len(out) > 0 || affected == 0 {
			return out, nil
		}
	}
}

// VectorSimilarHit is a nearest-neighbor match returned by pgvector HNSW.
type VectorSimilarHit struct {
	ID      string
	Title   string
	TopicID string
	Model   string
	Score   float64
}

// vectorSimilarCatalog is an optional extension of CatalogPort backed by PG18 pgvector HNSW.
type vectorSimilarCatalog interface {
	ListSimilarItemsByVector(ctx context.Context, queryVec []float64, excludeID string, limit int, retiredPattern string) ([]VectorSimilarHit, error)
}

// ListSimilarByVector queries Postgres pgvector HNSW when the catalog adapter supports it.
// Returns (nil, false, nil) when unavailable so callers fall back to in-process cosine.
func (r *Repository) ListSimilarByVector(ctx context.Context, queryVec []float64, excludeID string, limit int) ([]scoredItem, bool, error) {
	vc, ok := r.catalog.(vectorSimilarCatalog)
	if !ok || vc == nil || len(queryVec) == 0 || limit <= 0 {
		return nil, false, nil
	}
	hits, err := vc.ListSimilarItemsByVector(ctx, queryVec, excludeID, limit, retiredPadMLEmbeddingPattern)
	if err != nil || len(hits) == 0 {
		return nil, false, err
	}
	out := make([]scoredItem, len(hits))
	for i, h := range hits {
		out[i] = scoredItem{
			item:  ItemEmbedded{ID: h.ID, Title: h.Title, TopicID: h.TopicID, Model: h.Model},
			score: h.Score,
		}
	}
	return out, true, nil
}

func (r *Repository) ListItemsWithEmbeddings(ctx context.Context, limit int) ([]ItemEmbedded, error) {
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	if limit <= 0 || limit > contentEmbeddingCatalogCap {
		limit = contentEmbeddingCatalogCap
	}
	return r.catalog.ListEmbeddedItemRows(ctx, limit, retiredPadMLEmbeddingPattern)
}

func (r *Repository) PublishedEmbeddingIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	if len(itemIDs) == 0 {
		return map[string]struct{}{}, nil
	}
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	return r.catalog.PublishedEmbeddingItemIDs(ctx, itemIDs)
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

func (r *Repository) SaveItemEmbedding(ctx context.Context, itemID string, embedding []float64, model string) error {
	return r.setItemEmbedding(ctx, itemEmbeddingWrite{ItemID: itemID, Embedding: embedding}, model)
}

func (r *Repository) setItemEmbedding(ctx context.Context, write itemEmbeddingWrite, model string) error {
	if r.catalog == nil {
		return errors.New("learning catalog port not configured")
	}
	if err := validateItemEmbeddingWrite(write.ItemID, write.Embedding, model); err != nil {
		return err
	}
	matched, err := r.catalog.SaveItemEmbedding(ctx, CatalogEmbeddingWrite{
		ItemID: write.ItemID, Version: write.Version, Embedding: write.Embedding,
	}, model)
	if err != nil {
		return err
	}
	if !matched {
		return errContentEmbeddingItemMissing
	}
	return nil
}

type itemEmbeddingWrite struct {
	Version   string
	ItemID    string
	Embedding []float64
}

type itemEmbeddingBatchWriter interface {
	SaveItemEmbeddings(ctx context.Context, writes []itemEmbeddingWrite, model string) []error
}

func (r *Repository) SaveItemEmbeddings(ctx context.Context, writes []itemEmbeddingWrite, model string) []error {
	errs := make([]error, len(writes))
	if r.catalog == nil {
		for i := range errs {
			errs[i] = errors.New("learning catalog port not configured")
		}
		return errs
	}
	model = strings.TrimSpace(model)
	queued := make([]int, 0, len(writes))
	payload := make([]CatalogEmbeddingWrite, 0, len(writes))
	for i, w := range writes {
		if err := validateItemEmbeddingWrite(w.ItemID, w.Embedding, model); err != nil {
			errs[i] = err
			continue
		}
		queued = append(queued, i)
		payload = append(payload, CatalogEmbeddingWrite{ItemID: w.ItemID, Version: w.Version, Embedding: w.Embedding})
	}
	if len(queued) == 0 {
		return errs
	}
	matched, failed, err := r.catalog.SaveItemEmbeddingsBatch(ctx, payload, model)
	if err != nil {
		failed = true
	}
	if !failed {
		for pos, i := range queued {
			if !matched[pos] {
				errs[i] = errContentEmbeddingItemMissing
			}
		}
		return errs
	}
	for _, i := range queued {
		errs[i] = r.setItemEmbedding(ctx, writes[i], model)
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
