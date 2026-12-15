package extkit

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// MemoryDocumentStore stores generic JSON object records in memory per viewer.
// Useful for unit tests, local mode, and stateless modules.
type MemoryDocumentStore struct {
	mu      sync.RWMutex
	byOwner map[string]map[string]map[string]any
}

// NewMemoryDocumentStore initializes an empty thread-safe MemoryDocumentStore.
func NewMemoryDocumentStore() *MemoryDocumentStore {
	return &MemoryDocumentStore{
		byOwner: map[string]map[string]map[string]any{},
	}
}

func (s *MemoryDocumentStore) List(_ context.Context, params ListParams) (ListPage[map[string]any], error) {
	s.mu.RLock()
	ownerMap := s.byOwner[params.ViewerID]
	all := make([]map[string]any, 0, len(ownerMap))
	for _, rec := range ownerMap {
		all = append(all, maps.Clone(rec))
	}
	s.mu.RUnlock()
	return queryDocuments(all, params), nil
}

func (s *MemoryDocumentStore) Get(_ context.Context, viewerID, id string) (map[string]any, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	rec, ok := s.byOwner[viewerID][id]
	if !ok {
		return nil, ErrNotFound
	}
	return maps.Clone(rec), nil
}

func (s *MemoryDocumentStore) Create(_ context.Context, viewerID string, payload json.RawMessage) (map[string]any, error) {
	doc, err := decodeObjectPayload(payload)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	id, _ := doc["id"].(string)
	id = strings.TrimSpace(id)
	if id == "" {
		id, err = pgkit.NewUUID()
		if err != nil {
			return nil, err
		}
	} else if !safeIDPattern.MatchString(id) {
		return nil, fmt.Errorf("%w: invalid id", ErrBadInput)
	}
	doc["id"] = id
	if _, ok := doc["createdAt"]; !ok {
		doc["createdAt"] = now
	}
	doc["updatedAt"] = now

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.byOwner[viewerID] == nil {
		s.byOwner[viewerID] = map[string]map[string]any{}
	}
	if _, exists := s.byOwner[viewerID][id]; exists {
		return nil, ErrConflict
	}
	s.byOwner[viewerID][id] = maps.Clone(doc)
	return doc, nil
}

func (s *MemoryDocumentStore) Update(
	_ context.Context,
	viewerID, id string,
	payload json.RawMessage,
	expectedUpdatedAt string,
) (map[string]any, error) {
	patch, err := decodeObjectPayload(payload)
	if err != nil {
		return nil, err
	}
	delete(patch, "expectedUpdatedAt")

	s.mu.Lock()
	defer s.mu.Unlock()
	existing, ok := s.byOwner[viewerID][id]
	if !ok {
		return nil, ErrNotFound
	}
	if expectedUpdatedAt != "" {
		if curUpdated, _ := existing["updatedAt"].(string); curUpdated != "" && curUpdated != expectedUpdatedAt {
			return nil, ErrConflict
		}
	}
	merged := maps.Clone(existing)
	for k, v := range patch {
		merged[k] = v
	}
	merged["id"] = id
	merged["updatedAt"] = time.Now().UTC().Format(time.RFC3339Nano)
	s.byOwner[viewerID][id] = maps.Clone(merged)
	return merged, nil
}

func (s *MemoryDocumentStore) Delete(_ context.Context, viewerID, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.byOwner[viewerID][id]; !ok {
		return ErrNotFound
	}
	delete(s.byOwner[viewerID], id)
	return nil
}

func queryDocuments(docs []map[string]any, params ListParams) ListPage[map[string]any] {
	page := max(1, params.Page)
	size := params.Size
	if size <= 0 {
		size = 25
	}
	qLower := strings.ToLower(strings.TrimSpace(params.Query))

	matched := make([]map[string]any, 0, len(docs))
	for _, doc := range docs {
		if len(params.Filter) > 0 && !matchesDocFilter(doc, params.Filter) {
			continue
		}
		if qLower != "" && !matchesDocQuery(doc, qLower, params.SearchFields) {
			continue
		}
		matched = append(matched, doc)
	}

	sortField := strings.TrimSpace(params.Sort)
	desc := strings.HasPrefix(sortField, "-")
	sortField = strings.TrimPrefix(sortField, "-")
	if sortField != "" {
		sort.SliceStable(matched, func(i, j int) bool {
			vi := strings.ToLower(fmt.Sprint(matched[i][sortField]))
			vj := strings.ToLower(fmt.Sprint(matched[j][sortField]))
			if matched[i][sortField] == nil {
				vi = ""
			}
			if matched[j][sortField] == nil {
				vj = ""
			}
			if desc {
				return vi > vj
			}
			return vi < vj
		})
	} else {
		sort.SliceStable(matched, func(i, j int) bool {
			ui, _ := matched[i]["updatedAt"].(string)
			uj, _ := matched[j]["updatedAt"].(string)
			if ui != uj {
				return ui > uj
			}
			idi, _ := matched[i]["id"].(string)
			idj, _ := matched[j]["id"].(string)
			return idi < idj
		})
	}

	total := len(matched)
	start := total
	if page-1 <= total/size { // a huge page would overflow (page-1)*size
		start = min((page-1)*size, total)
	}
	end := min(start+size, total)
	return ListPage[map[string]any]{
		Items:   matched[start:end],
		Total:   total,
		Page:    page,
		Size:    size,
		HasMore: end < total,
	}
}

func matchesDocFilter(doc, filter map[string]any) bool {
	for key, want := range filter {
		have := doc[key]
		if sub, ok := want.(map[string]any); ok {
			if rawList, hasIn := sub["$in"]; hasIn {
				list, _ := rawList.([]any)
				if !slices.ContainsFunc(list, func(candidate any) bool {
					return fmt.Sprint(candidate) == fmt.Sprint(have)
				}) {
					return false
				}
				continue
			}
		}
		if have == nil && want != nil {
			return false
		}
		if fmt.Sprint(have) != fmt.Sprint(want) {
			return false
		}
	}
	return true
}

func matchesDocQuery(doc map[string]any, qLower string, fields []string) bool {
	if len(fields) > 0 {
		for _, field := range fields {
			if val, ok := doc[field]; ok && val != nil {
				if strings.Contains(strings.ToLower(fmt.Sprint(val)), qLower) {
					return true
				}
			}
		}
		return false
	}
	for _, val := range doc {
		if val != nil && strings.Contains(strings.ToLower(fmt.Sprint(val)), qLower) {
			return true
		}
	}
	return false
}
