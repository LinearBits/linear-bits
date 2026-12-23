package learning

import (
	"context"
	"errors"
	"strconv"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

var (
	errContentEmbeddingItemRequired   = errors.New("content embedding item id required")
	errContentEmbeddingVectorRequired = errors.New("content embedding vector required")
	errContentEmbeddingModelRequired  = errors.New("content embedding model required")
	errContentEmbeddingItemMissing    = errors.New("content embedding item changed or no longer exists")
)

const (
	contentEmbeddingBatch = 40
	// Cap in-process cosine ranking memory/CPU for similar-items. Workers still
	// embed the full library over time; ranking loads at most this many rows.
	contentEmbeddingCatalogCap = 2000
	// Wait briefly after boot before making background provider calls.
	contentEmbeddingWorkerWait = 15 * time.Second
	contentEmbeddingInterval   = 6 * time.Hour
	maxEmbedItemRunes          = 6000
	// contentEmbeddingCallTimeout bounds one ai.Embed batch call. The worker
	// runs on the process root context, which only cancels on shutdown, so
	// without this a degraded/slow embedder can stall a pass for minutes
	// instead of failing it fast and retrying next tick.
	contentEmbeddingCallTimeout = 2 * time.Minute
	embeddedCatalogLoadTimeout  = 10 * time.Second
)

const listItemsNeedingEmbeddingQuery = `
select i.id,
       coalesce(i.title, ''),
       coalesce(i.summary, ''),
       coalesce(i.learning_objectives, '{}'),
       coalesce(i.skill_ids, '{}'),
       i.xmin::text
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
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

// markItemsEmbeddingSkippedQuery stamps rows that produced no embed text. The
// xmin match makes it a no-op for a row edited since it was read: that edit may
// have added text, and its trigger already cleared any stamp.
//
// The rows are locked first, in byte order of id: content publish locks items
// in that same global order (collate "C"), and a bulk update locking in plan
// order could deadlock with it. Locking does not change xmin, so the guard
// still compares against the row version that was read.
const markItemsEmbeddingSkippedQuery = `
with locked as materialized (
  select id from public.items
  where id = any($1::text[])
  order by id collate "C"
  for update
)
update public.items i
set embedding_skipped_at = now()
from unnest($1::text[], $2::text[]) as s(id, row_version), locked l
where i.id = s.id
  and l.id = i.id
  and i.xmin::text = s.row_version
  and i.embedding_dimensions = 0
  and i.embedding_skipped_at is null`

const listItemsWithEmbeddingsQuery = `
select i.id,
       coalesce(i.title, ''),
       coalesce(i.topic_id, ''),
       coalesce(i.skill_ids, '{}'),
       i.embedding, coalesce(i.embedding_model, '')
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
  and i.embedding_dimensions > 0
  and coalesce(i.embedding_model, '') not like '` + retiredPadMLEmbeddingPattern + `'
order by i.topic_id, i.sort_order
limit $1`

const listPublishedEmbeddingIDsQuery = `
select i.id
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where i.id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))`

// contentEmbedder is the embedding surface (satisfied by resumeopenai.Client).
type contentEmbedder interface {
	Enabled() bool
	Embed(ctx context.Context, input []string) ([][]float64, error)
	EmbeddingModel() string
}

// ItemEmbedSource is an item that still needs an embedding.
type ItemEmbedSource struct {
	ID      string
	Text    string
	Version string
}

// ItemEmbedded is an embedded catalog item with its skills.
type ItemEmbedded struct {
	Model     string
	ID        string
	Title     string
	TopicID   string
	SkillIDs  []string
	Embedding []float64
	// Norm caches vectorNorm(Embedding) when loaded into embeddedCatalogCache
	// so similarItems avoids recomputing 2,000 L2 norms per request.
	Norm float64
}

// ContentEmbeddingStore is the data surface for content embeddings.
type ContentEmbeddingStore interface {
	// ListItemsNeedingEmbedding returns items with no vector, or whose
	// embedding_model differs from activeModel (so an embedder swap rewrites
	// stale rows instead of leaving mismatched dimensions permanently unusable).
	// When activeModel is empty, only rows with embedding_dimensions = 0 match.
	// Rows with no embeddable text are never returned: the store sets them
	// aside (until their content changes) so they cannot hold the queue.
	ListItemsNeedingEmbedding(ctx context.Context, limit int, activeModel string) ([]ItemEmbedSource, error)
	ListItemsWithEmbeddings(ctx context.Context, limit int) ([]ItemEmbedded, error)
	PublishedEmbeddingIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error)
	SaveItemEmbedding(ctx context.Context, itemID string, embedding []float64, model string) error
	// WithEmbeddingWorkerLock runs fn only if this process wins a non-blocking
	// advisory lock, so multiple replicas never redo (and re-pay AI provider
	// cost for) the same embedding pass on the same deploy/restart. ran=false
	// means another replica already holds it this tick — not an error, the
	// caller just skips the pass and tries again next tick.
	WithEmbeddingWorkerLock(ctx context.Context, fn func(ctx context.Context) error) (ran bool, err error)
}

// embeddedCatalogTTL bounds how stale the cached snapshot may get. Embeddings are
// only rewritten by the background worker every contentEmbeddingInterval, and
// the worker drops this snapshot after any pass that wrote vectors
// (InvalidateEmbeddedCatalog), so the TTL is only a backstop. At 5 minutes it
// re-pulled ~8 MB of vectors from Postgres up to 288 times a day for nothing.
// Unpublished items are filtered separately (publishedVisibilityTTL).
const embeddedCatalogTTL = time.Hour
const publishedVisibilityTTL = 10 * time.Second

// embeddedCatalogCache holds one shared snapshot of the embedded catalog. Every
// request used to pull up to contentEmbeddingCatalogCap rows, each carrying a
// full embedding vector, straight out of Postgres.
type embeddedCatalogCache struct {
	mu    sync.RWMutex
	items []ItemEmbedded
	// fetchedAt stamps items; visibleFor names the snapshot filtered was cut
	// from, so a filter never outlives the vectors it was built over.
	fetchedAt  time.Time
	filtered   []ItemEmbedded
	visibleFor time.Time
	visibleAt  time.Time
	generation uint64
	loads      singleflight.Group
}

type embeddedCatalogLoadResult struct {
	items      []ItemEmbedded
	fetchedAt  time.Time
	generation uint64
}

// embeddedCatalog returns the cached snapshot, refreshing it when stale. Callers
// must treat the slice as read-only; it is shared. The Postgres scan runs outside
// the cache mutex and is singleflight-coalesced so an expiry does not fan out
// duplicate multi-megabyte catalog queries.
//
// The visibility filter (PublishedEmbeddingIDs) is TTL-cached separately from
// the vector snapshot so unpublish still lands within publishedVisibilityTTL
// without re-scanning thousands of IDs on every similar-items GET.
func (h *Handler) embeddedCatalog(
	ctx context.Context,
	store ContentEmbeddingStore,
) ([]ItemEmbedded, error) {
	c := &h.embeddedItems
	var (
		items     []ItemEmbedded
		fetchedAt time.Time
	)
	for {
		c.mu.RLock()
		items, fetchedAt = c.items, c.fetchedAt
		fresh := items != nil && time.Since(fetchedAt) < embeddedCatalogTTL
		generation := c.generation
		c.mu.RUnlock()
		if fresh {
			break
		}

		loaded := c.loads.DoChan(strconv.FormatUint(generation, 10), func() (any, error) {
			c.mu.RLock()
			cached, cachedAt := c.items, c.fetchedAt
			currentGeneration := c.generation
			c.mu.RUnlock()
			fresh := cached != nil && time.Since(cachedAt) < embeddedCatalogTTL
			if currentGeneration != generation || fresh {
				return embeddedCatalogLoadResult{items: cached, fetchedAt: cachedAt, generation: currentGeneration}, nil
			}

			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), embeddedCatalogLoadTimeout)
			defer cancel()
			refreshed, err := store.ListItemsWithEmbeddings(loadCtx, contentEmbeddingCatalogCap)

			c.mu.Lock()
			defer c.mu.Unlock()
			if c.generation != generation {
				return embeddedCatalogLoadResult{items: c.items, fetchedAt: c.fetchedAt, generation: c.generation}, nil
			}
			if c.items != nil && time.Since(c.fetchedAt) < embeddedCatalogTTL {
				return embeddedCatalogLoadResult{items: c.items, fetchedAt: c.fetchedAt, generation: generation}, nil
			}
			if err != nil {
				if c.items != nil {
					return embeddedCatalogLoadResult{items: c.items, fetchedAt: c.fetchedAt, generation: generation}, nil
				}
				return nil, err
			}
			if refreshed == nil {
				refreshed = []ItemEmbedded{}
			}
			for i := range refreshed {
				refreshed[i].Norm = vectorNorm(refreshed[i].Embedding)
			}
			c.items, c.fetchedAt = refreshed, time.Now()
			return embeddedCatalogLoadResult{items: refreshed, fetchedAt: c.fetchedAt, generation: generation}, nil
		})
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case result := <-loaded:
			if result.Err != nil {
				return nil, result.Err
			}
			loadResult := result.Val.(embeddedCatalogLoadResult)
			c.mu.RLock()
			currentGeneration := c.generation
			c.mu.RUnlock()
			if loadResult.generation != generation || loadResult.generation != currentGeneration {
				continue
			}
			items, fetchedAt = loadResult.items, loadResult.fetchedAt
		}
		break
	}
	return h.visibleEmbeddedItems(ctx, store, items, fetchedAt)
}

// visibleEmbeddedItems is the snapshot minus unpublished items. The filtered
// slice is cached beside the snapshot it was cut from and shared between
// requests; a stale one is rebuilt by a single detached flight.
func (h *Handler) visibleEmbeddedItems(
	ctx context.Context,
	store ContentEmbeddingStore,
	items []ItemEmbedded,
	fetchedAt time.Time,
) ([]ItemEmbedded, error) {
	c := &h.embeddedItems
	cachedFilter := func() ([]ItemEmbedded, bool) {
		c.mu.RLock()
		defer c.mu.RUnlock()
		if c.filtered != nil && c.visibleFor.Equal(fetchedAt) && time.Since(c.visibleAt) < publishedVisibilityTTL {
			return c.filtered, true
		}
		return nil, false
	}
	if filtered, ok := cachedFilter(); ok {
		return filtered, nil
	}
	key := "visible|" + strconv.FormatInt(fetchedAt.UnixNano(), 10)
	loaded := c.loads.DoChan(key, func() (any, error) {
		if filtered, ok := cachedFilter(); ok {
			return filtered, nil
		}
		ids := make([]string, len(items))
		for i := range items {
			ids[i] = items[i].ID
		}
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), embeddedCatalogLoadTimeout)
		defer cancel()
		visible, err := store.PublishedEmbeddingIDs(loadCtx, ids)
		if err != nil {
			return nil, err
		}
		filtered := make([]ItemEmbedded, 0, len(visible))
		for _, item := range items {
			if _, ok := visible[item.ID]; ok {
				filtered = append(filtered, item)
			}
		}
		c.mu.Lock()
		if c.fetchedAt.Equal(fetchedAt) {
			c.filtered, c.visibleFor, c.visibleAt = filtered, fetchedAt, time.Now()
		}
		c.mu.Unlock()
		return filtered, nil
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case result := <-loaded:
		if result.Err != nil {
			return nil, result.Err
		}
		return result.Val.([]ItemEmbedded), nil
	}
}

// InvalidateEmbeddedCatalog drops the snapshot so the next reader reloads. The
// embedding worker calls it after writing new vectors, so freshly embedded items
// become rankable without waiting out embeddedCatalogTTL.
func (h *Handler) InvalidateEmbeddedCatalog() {
	if h == nil {
		return
	}
	h.embeddedItems.mu.Lock()
	h.embeddedItems.items = nil
	h.embeddedItems.fetchedAt = time.Time{}
	h.embeddedItems.filtered = nil
	h.embeddedItems.visibleFor = time.Time{}
	h.embeddedItems.visibleAt = time.Time{}
	h.embeddedItems.generation++
	h.embeddedItems.mu.Unlock()
}
