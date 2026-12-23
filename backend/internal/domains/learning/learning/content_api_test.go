package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type similarEmbedStore struct {
	Store
	items []ItemEmbedded
}

func (s *similarEmbedStore) ListItemsWithEmbeddings(context.Context, int) ([]ItemEmbedded, error) {
	return s.items, nil
}

func (s *similarEmbedStore) ListItemsNeedingEmbedding(context.Context, int, string) ([]ItemEmbedSource, error) {
	return nil, nil
}

func (s *similarEmbedStore) PublishedEmbeddingIDs(_ context.Context, itemIDs []string) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	for _, id := range itemIDs {
		out[id] = struct{}{}
	}
	return out, nil
}

func (s *similarEmbedStore) SaveItemEmbedding(context.Context, string, []float64, string) error {
	return nil
}

func (s *similarEmbedStore) WithEmbeddingWorkerLock(
	ctx context.Context, fn func(context.Context) error,
) (bool, error) {
	return true, fn(ctx)
}

type similarGroundingStub struct {
	item *content.ContentItem
}

func (s *similarGroundingStub) PublicContentItemByID(context.Context, string) (*content.ContentItem, error) {
	return s.item, nil
}

func (s *similarGroundingStub) PublicItemKindsByIDs(_ context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if s.item == nil {
		return out, nil
	}
	for _, id := range ids {
		out[id] = s.item.Kind
	}
	return out, nil
}

type similarItemGateStub struct {
	locked    bool
	lockedIDs map[string]bool
}

func (g similarItemGateStub) ItemLockedForProfile(
	context.Context, *identitykit.Profile, *content.ContentItem,
) bool {
	return g.locked
}

func (g similarItemGateStub) ItemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, kinds map[string]string,
) map[string]bool {
	out := make(map[string]bool, len(kinds))
	for id := range kinds {
		if g.lockedIDs != nil {
			out[id] = g.lockedIDs[id]
			continue
		}
		out[id] = g.locked
	}
	return out
}

func TestGetSimilarUnknownOrLockedItemReturnsEmpty200(t *testing.T) {
	publishedAt := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	store := &similarEmbedStore{items: []ItemEmbedded{{
		ID: "known-item", Title: "Known", Embedding: []float64{1, 0},
	}, {
		ID: "neighbor", Title: "Neighbor", Embedding: []float64{0.9, 0.1},
	}}}
	h := NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")})
	h.aiGrounding = &similarGroundingStub{}
	h.aiItemGate = similarItemGateStub{locked: false}

	rec := httptest.NewRecorder()
	h.handleGetSimilar(rec, httptest.NewRequest(http.MethodGet, "/api/learning/similar?itemId=missing-item", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("unknown status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Items []SimilarItemDTO `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 0 {
		t.Fatalf("unknown item leaked neighbors: %+v", body.Items)
	}

	h.aiGrounding = &similarGroundingStub{item: &content.ContentItem{
		ID: "known-item", Published: true, PublishedAt: &publishedAt,
	}}
	h.aiItemGate = similarItemGateStub{locked: true}
	rec = httptest.NewRecorder()
	h.handleGetSimilar(rec, httptest.NewRequest(http.MethodGet, "/api/learning/similar?itemId=known-item", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("locked status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 0 {
		t.Fatalf("locked item leaked neighbors: %+v", body.Items)
	}
}

func TestGetSimilarReturnsNeighborsForAccessibleItem(t *testing.T) {
	publishedAt := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	store := &similarEmbedStore{items: []ItemEmbedded{{
		ID: "known-item", Title: "Known", Embedding: []float64{1, 0},
	}, {
		ID: "neighbor", Title: "Neighbor", Embedding: []float64{0.9, 0.1},
	}}}
	h := NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")})
	h.aiGrounding = &similarGroundingStub{item: &content.ContentItem{
		ID: "known-item", Published: true, PublishedAt: &publishedAt,
	}}
	h.aiItemGate = similarItemGateStub{locked: false}

	rec := httptest.NewRecorder()
	h.handleGetSimilar(rec, httptest.NewRequest(http.MethodGet, "/api/learning/similar?itemId=known-item", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Items []SimilarItemDTO `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].ItemID != "neighbor" {
		t.Fatalf("items=%+v", body.Items)
	}
}

func TestGetSimilarOmitsLockedNeighbors(t *testing.T) {
	publishedAt := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	store := &similarEmbedStore{items: []ItemEmbedded{{
		ID: "known-item", Title: "Known", Embedding: []float64{1, 0},
	}, {
		ID: "neighbor", Title: "Neighbor", Embedding: []float64{0.9, 0.1},
	}, {
		ID: "free-neighbor", Title: "Free Neighbor", Embedding: []float64{0.85, 0.15},
	}}}
	h := NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")})
	h.aiGrounding = &similarGroundingStub{item: &content.ContentItem{
		ID: "known-item", Published: true, PublishedAt: &publishedAt,
	}}
	h.aiItemGate = similarItemGateStub{lockedIDs: map[string]bool{"neighbor": true}}

	rec := httptest.NewRecorder()
	h.handleGetSimilar(rec, httptest.NewRequest(http.MethodGet, "/api/learning/similar?itemId=known-item", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Items []SimilarItemDTO `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].ItemID != "free-neighbor" {
		t.Fatalf("items=%+v", body.Items)
	}

	// Even when limit=1 is smaller than the number of closer locked neighbors,
	// filtering must happen before slicing so accessible neighbors still fill limit.
	recLimit := httptest.NewRecorder()
	h.handleGetSimilar(recLimit, httptest.NewRequest(http.MethodGet, "/api/learning/similar?itemId=known-item&limit=1", nil))
	if recLimit.Code != http.StatusOK {
		t.Fatalf("limit=1 status=%d body=%s", recLimit.Code, recLimit.Body.String())
	}
	if err := json.Unmarshal(recLimit.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].ItemID != "free-neighbor" {
		t.Fatalf("limit=1 items=%+v, want free-neighbor instead of empty slice", body.Items)
	}
}

type countingSimilarGate struct {
	lockedIDs map[string]bool
	checked   int
	calls     int
}

func (g *countingSimilarGate) ItemLockedForProfile(
	context.Context, *identitykit.Profile, *content.ContentItem,
) bool {
	return false
}

func (g *countingSimilarGate) ItemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, kinds map[string]string,
) map[string]bool {
	g.calls++
	g.checked += len(kinds)
	out := make(map[string]bool, len(kinds))
	for id := range kinds {
		out[id] = g.lockedIDs[id]
	}
	return out
}

func TestGetSimilarGatesOnlyTheRankedWindowItNeeds(t *testing.T) {
	publishedAt := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	items := []ItemEmbedded{{ID: "target", Title: "Target", Embedding: []float64{1, 0}}}
	for i := 0; i < 300; i++ {
		items = append(items, ItemEmbedded{
			ID:        fmt.Sprintf("n%03d", i),
			Title:     fmt.Sprintf("Neighbor %d", i),
			Embedding: []float64{1, float64(i+1) / 100},
		})
	}
	newHandler := func(gate *countingSimilarGate) *Handler {
		h := NewHandler(&similarEmbedStore{items: items}, gradeTestAuth{profile: entitledLearner("learner-1")})
		h.aiGrounding = &similarGroundingStub{item: &content.ContentItem{
			ID: "target", Kind: "problem", Published: true, PublishedAt: &publishedAt,
		}}
		h.aiItemGate = gate
		return h
	}
	get := func(h *Handler) []SimilarItemDTO {
		rec := httptest.NewRecorder()
		h.handleGetSimilar(rec, httptest.NewRequest(http.MethodGet, "/api/learning/similar?itemId=target", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		var body struct {
			Items []SimilarItemDTO `json:"items"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body.Items
	}

	open := &countingSimilarGate{}
	got := get(newHandler(open))
	if len(got) != defaultSimilarTopK || got[0].ItemID != "n000" || got[defaultSimilarTopK-1].ItemID != "n005" {
		t.Fatalf("items=%+v", got)
	}
	if open.checked > similarGateWindow(defaultSimilarTopK) {
		t.Fatalf("gated %d neighbors to return %d; the whole ranking is %d", open.checked, len(got), len(items)-1)
	}

	// Locked neighbors past the first window still cannot use up the limit.
	locked := map[string]bool{}
	for i := 0; i < 40; i++ {
		locked[fmt.Sprintf("n%03d", i)] = true
	}
	walled := &countingSimilarGate{lockedIDs: locked}
	got = get(newHandler(walled))
	if len(got) != defaultSimilarTopK || got[0].ItemID != "n040" || got[defaultSimilarTopK-1].ItemID != "n045" {
		t.Fatalf("items past locked neighbors=%+v", got)
	}
	if walled.checked >= len(items)-1 {
		t.Fatalf("gated the whole ranking (%d) to skip 40 locked neighbors", walled.checked)
	}

	// Only the tail is open: the windows grow, so this is still a few checks.
	locked = map[string]bool{}
	for i := 0; i < 294; i++ {
		locked[fmt.Sprintf("n%03d", i)] = true
	}
	tail := &countingSimilarGate{lockedIDs: locked}
	got = get(newHandler(tail))
	if len(got) != defaultSimilarTopK || got[0].ItemID != "n294" || got[defaultSimilarTopK-1].ItemID != "n299" {
		t.Fatalf("items behind 294 locked neighbors=%+v", got)
	}
	if tail.calls > 3 {
		t.Fatalf("access checks = %d for a mostly locked ranking, want at most 3", tail.calls)
	}
}
