package learning

import (
	"cmp"
	"container/heap"
	"context"
	"errors"
	"log/slog"
	"math"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/aispend"
)

// StartContentEmbeddingWorker periodically embeds active catalog items that
// lack vectors. No-op when embeddings are unavailable or the store is not a
// ContentEmbeddingStore.
// onEmbedded, when non-nil, is called after a pass that wrote new vectors so a
// reader-side cache can drop its snapshot.
func StartContentEmbeddingWorker(
	ctx context.Context,
	store ContentEmbeddingStore,
	ai contentEmbedder,
	onEmbedded func(),
) {
	if store == nil || ai == nil || !ai.Enabled() {
		slog.InfoContext(ctx, "learning: content embedding worker disabled (no AI embeddings)")
		return
	}
	run := func() {
		ran, err := store.WithEmbeddingWorkerLock(ctx, func(ctx context.Context) error {
			n, embedErr := embedPendingPass(ctx, store, ai)
			if n > 0 {
				slog.InfoContext(ctx, "learning: content embedding pass", "embedded", n)
				if onEmbedded != nil {
					onEmbedded()
				}
			}
			return embedErr
		})
		if spendCeilingReached(err) {
			// Not a failure: the month's AI budget is spent (or the kill switch
			// is on). The queue waits; nothing is marked, nothing retries hot.
			slog.InfoContext(ctx, "learning: content embedding pass skipped (AI spend ceiling)", "reason", err)
			return
		}
		if err != nil {
			slog.WarnContext(ctx, "learning: content embedding pass failed", "error", err)
			return
		}
		if !ran {
			slog.InfoContext(ctx, "learning: content embedding pass skipped (another replica is running it)")
		}
	}
	if !sleepOrDone(ctx, contentEmbeddingWorkerWait) {
		return
	}
	run()
	ticker := time.NewTicker(contentEmbeddingInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			run()
		}
	}
}

func sleepOrDone(ctx context.Context, d time.Duration) bool {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-t.C:
		return true
	}
}

// maxContentEmbeddingBatchesPerPass bounds one pass. A single batch per pass
// embedded 40 items every interval, so a full catalog (or a model change that
// invalidates every vector) took days to converge.
const maxContentEmbeddingBatchesPerPass = 60

// embedPendingPass embeds batches until nothing pending is left, a batch makes
// no progress (rows the embedder keeps rejecting stay pending and would be
// re-selected forever), or the per-pass cap is reached.
func embedPendingPass(ctx context.Context, store ContentEmbeddingStore, ai contentEmbedder) (int, error) {
	total := 0
	for range maxContentEmbeddingBatchesPerPass {
		if err := ctx.Err(); err != nil {
			return total, err
		}
		n, err := embedPendingItems(ctx, store, ai, contentEmbeddingBatch)
		total += n
		if err != nil || n == 0 {
			return total, err
		}
	}
	return total, nil
}

func embedPendingItems(ctx context.Context, store ContentEmbeddingStore, ai contentEmbedder, limit int) (int, error) {
	if store == nil || ai == nil || !ai.Enabled() {
		return 0, nil
	}
	if limit <= 0 {
		limit = contentEmbeddingBatch
	}
	model := strings.TrimSpace(ai.EmbeddingModel())
	pending, err := store.ListItemsNeedingEmbedding(ctx, limit, model)
	if err != nil {
		return 0, err
	}
	if len(pending) == 0 {
		return 0, nil
	}
	inputs := make([]string, len(pending))
	for i, item := range pending {
		inputs[i] = item.Text
	}
	embedCtx, cancel := context.WithTimeout(ctx, contentEmbeddingCallTimeout)
	vecs, err := ai.Embed(embedCtx, inputs)
	cancel()
	if err != nil {
		return 0, err
	}
	// Prefer the live tag from the response (pad ML may report hash vs MiniLM)
	// so persisted embedding_model matches what EmbeddingModel will ask for next.
	if live := strings.TrimSpace(ai.EmbeddingModel()); live != "" {
		model = live
	}
	writes := make([]itemEmbeddingWrite, 0, len(pending))
	for i, item := range pending {
		if i >= len(vecs) || len(vecs[i]) == 0 {
			continue
		}
		writes = append(writes, itemEmbeddingWrite{ItemID: item.ID, Embedding: vecs[i], Version: item.Version})
	}
	var errs []error
	if batch, ok := store.(itemEmbeddingBatchWriter); ok {
		errs = batch.SaveItemEmbeddings(ctx, writes, model)
	} else {
		errs = make([]error, len(writes))
		for i, write := range writes {
			errs[i] = store.SaveItemEmbedding(ctx, write.ItemID, write.Embedding, model)
		}
	}
	updated := 0
	for i, err := range errs {
		if err != nil {
			slog.WarnContext(ctx, "learning: set content embedding failed", "item", writes[i].ItemID, "error", err)
			continue
		}
		updated++
	}
	return updated, nil
}

func vectorNorm(a []float64) float64 {
	var sum float64
	for _, v := range a {
		sum += v * v
	}
	return math.Sqrt(sum)
}

func cosineSimPrecomputed(a []float64, na float64, b []float64) float64 {
	if len(a) != len(b) || len(b) == 0 || na == 0 {
		return 0
	}
	var dot, nb float64
	for i := range b {
		dot += a[i] * b[i]
		nb += b[i] * b[i]
	}
	if nb == 0 {
		return 0
	}
	return dot / (na * math.Sqrt(nb))
}

func cosineSimWithNorms(a []float64, na float64, b []float64, nb float64) float64 {
	if nb == 0 {
		return cosineSimPrecomputed(a, na, b)
	}
	if len(a) != len(b) || len(b) == 0 || na == 0 {
		return 0
	}
	var dot float64
	for i := range b {
		dot += a[i] * b[i]
	}
	return dot / (na * nb)
}

type scoredItem struct {
	item  ItemEmbedded
	score float64
}

type scoredItemMinHeap []scoredItem

func (h scoredItemMinHeap) Len() int           { return len(h) }
func (h scoredItemMinHeap) Less(i, j int) bool { return h[i].score < h[j].score }
func (h scoredItemMinHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *scoredItemMinHeap) Push(x any) {
	*h = append(*h, x.(scoredItem))
}
func (h *scoredItemMinHeap) Pop() any {
	old := *h
	n := len(old)
	item := old[n-1]
	*h = old[:n-1]
	return item
}

// similarItems returns the top-K items most similar to target (excluding it).
func similarItems(target ItemEmbedded, candidates []ItemEmbedded, topK int) []scoredItem {
	if topK <= 0 {
		return nil
	}
	targetNorm := target.Norm
	if targetNorm == 0 {
		targetNorm = vectorNorm(target.Embedding)
	}
	if targetNorm == 0 {
		return nil
	}
	// When callers request all (or nearly all) candidates, skip container/heap
	// interface boxing and append directly into a preallocated slice before sorting.
	if topK >= len(candidates) {
		best := make([]scoredItem, 0, len(candidates))
		for _, c := range candidates {
			if c.ID == target.ID || c.Model != target.Model || len(c.Embedding) != len(target.Embedding) {
				continue
			}
			best = append(best, scoredItem{
				item:  c,
				score: cosineSimWithNorms(target.Embedding, targetNorm, c.Embedding, c.Norm),
			})
		}
		slices.SortFunc(best, func(a, b scoredItem) int {
			return cmp.Compare(b.score, a.score)
		})
		return best
	}
	best := make(scoredItemMinHeap, 0, topK)
	heap.Init(&best)
	for _, c := range candidates {
		if c.ID == target.ID || c.Model != target.Model || len(c.Embedding) != len(target.Embedding) {
			continue
		}
		item := scoredItem{item: c, score: cosineSimWithNorms(target.Embedding, targetNorm, c.Embedding, c.Norm)}
		if best.Len() < topK {
			heap.Push(&best, item)
			continue
		}
		if item.score > best[0].score {
			best[0] = item
			heap.Fix(&best, 0)
		}
	}
	slices.SortFunc(best, func(a, b scoredItem) int {
		return cmp.Compare(b.score, a.score)
	})
	return best
}

// parseUUIDForContent is a small guard so item-id handlers reject junk early.
func looksLikeItemID(id string) bool {
	id = strings.TrimSpace(id)
	return id != "" && len(id) <= 200 && utf8.ValidString(id) && !strings.ContainsRune(id, 0)
}

// spendCeilingReached reports the two aispend refusals a background pass
// treats as "skip this tick" rather than an error worth a warning.
func spendCeilingReached(err error) bool {
	return errors.Is(err, aispend.ErrSpendCeiling) || errors.Is(err, aispend.ErrKillSwitch)
}
