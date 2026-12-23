package learning

import (
	"context"
	"errors"
	"math"
	"os"
	"strings"
	"testing"
)

type recordingNeedStore struct {
	activeModel string
	limit       int
	items       []ItemEmbedSource
}

func (s *recordingNeedStore) ListItemsNeedingEmbedding(
	_ context.Context,
	limit int,
	activeModel string,
) ([]ItemEmbedSource, error) {
	s.limit = limit
	s.activeModel = activeModel
	return s.items, nil
}

func (s *recordingNeedStore) ListItemsWithEmbeddings(context.Context, int) ([]ItemEmbedded, error) {
	return nil, nil
}

func (s *recordingNeedStore) PublishedEmbeddingIDs(
	_ context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	for _, id := range itemIDs {
		out[id] = struct{}{}
	}
	return out, nil
}

func (s *recordingNeedStore) SaveItemEmbedding(context.Context, string, []float64, string) error {
	return nil
}

func (s *recordingNeedStore) WithEmbeddingWorkerLock(
	ctx context.Context, fn func(context.Context) error,
) (bool, error) {
	return true, fn(ctx)
}

type fixedEmbedder struct {
	model string
	vecs  [][]float64
}

func (f fixedEmbedder) Enabled() bool          { return true }
func (f fixedEmbedder) EmbeddingModel() string { return f.model }
func (f fixedEmbedder) Embed(context.Context, []string) ([][]float64, error) {
	return f.vecs, nil
}

func TestEmbedPendingItemsPassesActiveModel(t *testing.T) {
	store := &recordingNeedStore{items: nil}
	ai := fixedEmbedder{model: "padml:sentence-transformers:mini"}
	n, err := embedPendingItems(context.Background(), store, ai, 10)
	if err != nil {
		t.Fatalf("embedPendingItems: %v", err)
	}
	if n != 0 {
		t.Fatalf("expected 0 updates with empty pending list, got %d", n)
	}
	if store.activeModel != ai.model {
		t.Fatalf("activeModel = %q, want %q", store.activeModel, ai.model)
	}
	if store.limit != 10 {
		t.Fatalf("limit = %d, want 10", store.limit)
	}
}

func TestValidateItemEmbeddingWriteRejectsNoOpInputs(t *testing.T) {
	for name, test := range map[string]struct {
		itemID    string
		embedding []float64
		model     string
		want      error
	}{
		"empty item":     {itemID: " ", embedding: []float64{1}, model: "model", want: errContentEmbeddingItemRequired},
		"oversized item": {itemID: strings.Repeat("x", maxLearningID+1), embedding: []float64{1}, model: "model", want: errContentEmbeddingItemRequired},
		"empty vector":   {itemID: "item", model: "model", want: errContentEmbeddingVectorRequired},
		"empty model":    {itemID: "item", embedding: []float64{1}, model: " ", want: errContentEmbeddingModelRequired},
	} {
		t.Run(name, func(t *testing.T) {
			if err := validateItemEmbeddingWrite(test.itemID, test.embedding, test.model); !errors.Is(err, test.want) {
				t.Fatalf("err=%v want %v", err, test.want)
			}
		})
	}
	if err := validateItemEmbeddingWrite(" item ", []float64{1, 2}, " model "); err != nil {
		t.Fatalf("valid write rejected: %v", err)
	}
}

func TestEmbeddingQueriesExcludeUnpublishedItems(t *testing.T) {
	srcBytes, err := os.ReadFile("../content/ownership_embedding_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(srcBytes)
	for name, marker := range map[string]string{
		"pending": "listItemsNeedingEmbeddingPortSQL",
		"catalog": "ListEmbeddedItemRows",
		"visible": "PublishedEmbeddingItemIDs",
	} {
		t.Run(name, func(t *testing.T) {
			idx := strings.Index(src, marker)
			if idx < 0 {
				t.Fatalf("missing %s in content/ownership_embedding_ports.go", marker)
			}
			query := src[idx:]
			if !contains(query, "published_at is not null") {
				t.Fatalf("embedding query exposes unpublished items")
			}
			for _, gate := range []string{
				"c.archived_at is null",
				"t.archived_at is null",
				"p.archived_at is null",
			} {
				if !contains(query, gate) {
					t.Fatalf("embedding query omits parent visibility gate %q", gate)
				}
			}
		})
	}
}

func TestCosineSim(t *testing.T) {
	a := []float64{1, 0}
	if got := cosineSimPrecomputed(a, vectorNorm(a), []float64{1, 0}); math.Abs(got-1) > 1e-9 {
		t.Fatalf("identical vectors should be 1, got %v", got)
	}
	if got := cosineSimPrecomputed(a, vectorNorm(a), []float64{0, 1}); math.Abs(got) > 1e-9 {
		t.Fatalf("orthogonal vectors should be 0, got %v", got)
	}
	if got := cosineSimPrecomputed(a, vectorNorm(a), []float64{1}); got != 0 {
		t.Fatalf("mismatched dims should be 0, got %v", got)
	}
}

func TestSimilarItemsRanksAndExcludesSelf(t *testing.T) {
	target := ItemEmbedded{ID: "t", Embedding: []float64{1, 0, 0}}
	candidates := []ItemEmbedded{
		target,
		{ID: "near", Embedding: []float64{0.9, 0.1, 0}},
		{ID: "far", Embedding: []float64{0, 1, 0}},
		{ID: "baddim", Embedding: []float64{1, 0}},
	}
	got := similarItems(target, candidates, 5)
	if len(got) != 2 {
		t.Fatalf("expected 2 comparable candidates, got %d", len(got))
	}
	if got[0].item.ID != "near" || got[1].item.ID != "far" {
		t.Fatalf("expected near before far, got %s then %s", got[0].item.ID, got[1].item.ID)
	}
}

func TestItemEmbedText(t *testing.T) {
	text := itemEmbedText("Two Sum", "Find a pair", []string{"Use a hash map"}, []string{"arrays", "hashing"})
	if text == "" {
		t.Fatal("expected non-empty embed text")
	}
	for _, want := range []string{"Two Sum", "Find a pair", "Use a hash map", "arrays"} {
		if !contains(text, want) {
			t.Fatalf("embed text missing %q: %s", want, text)
		}
	}
}

func contains(haystack, needle string) bool {
	return len(haystack) >= len(needle) && (func() bool {
		for i := 0; i+len(needle) <= len(haystack); i++ {
			if haystack[i:i+len(needle)] == needle {
				return true
			}
		}
		return false
	})()
}

// drainingNeedStore hands out its pending rows a batch at a time and forgets
// each one once embedded; stuck rows stay pending forever.
type drainingNeedStore struct {
	recordingNeedStore
	pending []ItemEmbedSource
	stuck   map[string]bool
	lists   int
}

func (s *drainingNeedStore) ListItemsNeedingEmbedding(
	_ context.Context, limit int, _ string,
) ([]ItemEmbedSource, error) {
	s.lists++
	return append([]ItemEmbedSource(nil), s.pending[:min(limit, len(s.pending))]...), nil
}

func (s *drainingNeedStore) SaveItemEmbedding(_ context.Context, id string, _ []float64, _ string) error {
	if s.stuck[id] {
		return errors.New("rejected")
	}
	for i, item := range s.pending {
		if item.ID == id {
			s.pending = append(s.pending[:i], s.pending[i+1:]...)
			break
		}
	}
	return nil
}

type echoEmbedder struct{}

func (echoEmbedder) Enabled() bool          { return true }
func (echoEmbedder) EmbeddingModel() string { return "m" }
func (echoEmbedder) Embed(_ context.Context, in []string) ([][]float64, error) {
	out := make([][]float64, len(in))
	for i := range in {
		out[i] = []float64{1}
	}
	return out, nil
}

func TestEmbedPendingPassDrainsBatchesAndStopsOnStuckRows(t *testing.T) {
	store := &drainingNeedStore{stuck: map[string]bool{"stuck": true}}
	store.pending = append(store.pending, ItemEmbedSource{ID: "stuck", Text: "x"})
	for i := range contentEmbeddingBatch*2 + 5 {
		store.pending = append(store.pending, ItemEmbedSource{ID: "item-" + strings.Repeat("i", i+1), Text: "x"})
	}
	n, err := embedPendingPass(context.Background(), store, echoEmbedder{})
	if err != nil {
		t.Fatal(err)
	}
	if n != contentEmbeddingBatch*2+5 {
		t.Fatalf("embedded %d, want every embeddable row in one pass", n)
	}
	if len(store.pending) != 1 || store.lists > 5 {
		t.Fatalf("pending=%d lists=%d, want only the stuck row left and a bounded pass", len(store.pending), store.lists)
	}
}
