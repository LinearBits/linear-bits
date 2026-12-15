package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

// sceneTopicCacheTTL bounds how long a replica that did not take a scene admin
// write keeps serving the plates it resolved before it. The replica that took
// the write drops every topic at once.
const sceneTopicCacheTTL = 30 * time.Second

type sceneTopicCacheEntry struct {
	entries []json.RawMessage
	at      time.Time
}

// sceneTopicCache holds activeSceneEntries per topic: the embedded book merged
// with retirements, overrides and display order. It is bounded by the number
// of embedded topics, and holds nothing per viewer — the allowance redaction
// runs on every request after the lookup.
type sceneTopicCache struct {
	mu             sync.RWMutex
	gen            uint64
	byTopic        map[string]sceneTopicCacheEntry
	loads          singleflight.Group
	pruneScheduled bool
	// index is the topic rail (visible problem counts per topic). Without it
	// every unauthenticated GET /api/learn/scenes loaded the whole scene state
	// and re-merged all ~385 embedded entries (a ~3 MB JSON walk) per request.
	index   []sceneTopicSummary
	indexAt time.Time
}

var errSceneTopicRetry = errors.New("scene topic cache invalidated or leader canceled")

func (c *sceneTopicCache) invalidate() {
	c.mu.Lock()
	c.gen++
	c.byTopic = nil
	c.index = nil
	c.mu.Unlock()
}

// sceneTopicIndex returns the topic rail with visible problem counts, cached
// for sceneTopicCacheTTL and dropped by the same invalidate() that drops the
// per-topic entries. The slice is shared between requests and must not be
// mutated.
func (h *Handler) sceneTopicIndex(
	ctx context.Context,
	store memorySceneStore,
) ([]sceneTopicSummary, error) {
	c := &h.sceneTopics
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		c.mu.RLock()
		if c.index != nil && time.Since(c.indexAt) < sceneTopicCacheTTL {
			index := c.index
			c.mu.RUnlock()
			return index, nil
		}
		gen := c.gen
		c.mu.RUnlock()

		key := fmt.Sprintf("%d|", gen)
		flight := c.loads.DoChan(key, func() (any, error) {
			c.mu.RLock()
			if c.gen != gen {
				c.mu.RUnlock()
				return nil, errSceneTopicRetry
			}
			if c.index != nil && time.Since(c.indexAt) < sceneTopicCacheTTL {
				index := c.index
				c.mu.RUnlock()
				return index, nil
			}
			c.mu.RUnlock()

			state, err := store.ListMemorySceneState(ctx)
			if err != nil {
				if ctx.Err() != nil {
					return nil, errSceneTopicRetry
				}
				return nil, err
			}
			index := make([]sceneTopicSummary, len(sceneTopicIndex))
			for i, summary := range sceneTopicIndex {
				entries, err := activeSceneEntries(sceneTopicByID[summary.ID].Entries, state)
				if err != nil {
					return nil, sceneEntriesError{err}
				}
				summary.Scenes = len(entries)
				index[i] = summary
			}
			c.mu.Lock()
			defer c.mu.Unlock()
			if c.gen != gen {
				return nil, errSceneTopicRetry
			}
			c.index = index
			c.indexAt = time.Now()
			return index, nil
		})
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case result := <-flight:
			if errors.Is(result.Err, errSceneTopicRetry) {
				continue
			}
			if result.Err != nil {
				return nil, result.Err
			}
			return result.Val.([]sceneTopicSummary), nil
		}
	}
}

func (c *sceneTopicCache) schedulePruneLocked() {
	if c.pruneScheduled || len(c.byTopic) == 0 {
		return
	}
	var next time.Time
	for _, entry := range c.byTopic {
		expiresAt := entry.at.Add(sceneTopicCacheTTL)
		if next.IsZero() || expiresAt.Before(next) {
			next = expiresAt
		}
	}
	c.pruneScheduled = true
	time.AfterFunc(max(time.Until(next), 250*time.Millisecond), func() {
		c.mu.Lock()
		defer c.mu.Unlock()
		c.pruneScheduled = false
		for topicID, entry := range c.byTopic {
			if time.Since(entry.at) >= sceneTopicCacheTTL {
				delete(c.byTopic, topicID)
			}
		}
		if len(c.byTopic) == 0 {
			c.byTopic = nil
			return
		}
		c.schedulePruneLocked()
	})
}

// activeSceneTopicEntries returns the learner-visible entries for one topic.
// The slice is shared between requests and must not be mutated.
func (h *Handler) activeSceneTopicEntries(
	ctx context.Context,
	store memorySceneStore,
	topicID string,
	embedded []json.RawMessage,
) ([]json.RawMessage, error) {
	c := &h.sceneTopics
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		c.mu.RLock()
		if hit, ok := c.byTopic[topicID]; ok && time.Since(hit.at) < sceneTopicCacheTTL {
			c.mu.RUnlock()
			return hit.entries, nil
		}
		gen := c.gen
		c.mu.RUnlock()

		key := fmt.Sprintf("%d|%s", gen, topicID)
		// A canceled leader stops its DB read; live readers then start a fresh flight.
		flight := c.loads.DoChan(key, func() (any, error) {
			c.mu.RLock()
			if c.gen != gen {
				c.mu.RUnlock()
				return nil, errSceneTopicRetry
			}
			if hit, ok := c.byTopic[topicID]; ok && time.Since(hit.at) < sceneTopicCacheTTL {
				c.mu.RUnlock()
				return hit.entries, nil
			}
			c.mu.RUnlock()

			state, err := store.ListMemorySceneStateForTopic(ctx, topicID)
			if err != nil {
				if ctx.Err() != nil {
					return nil, errSceneTopicRetry
				}
				return nil, err
			}
			entries, err := activeSceneEntries(embedded, state)
			if err != nil {
				return nil, sceneEntriesError{err}
			}
			c.mu.Lock()
			defer c.mu.Unlock()
			if c.gen != gen {
				return nil, errSceneTopicRetry
			}
			if c.byTopic == nil {
				c.byTopic = make(map[string]sceneTopicCacheEntry, len(sceneTopicByID))
			}
			c.byTopic[topicID] = sceneTopicCacheEntry{entries: entries, at: time.Now()}
			c.schedulePruneLocked()
			return entries, nil
		})
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case result := <-flight:
			if errors.Is(result.Err, errSceneTopicRetry) {
				continue
			}
			if result.Err != nil {
				return nil, result.Err
			}
			return result.Val.([]json.RawMessage), nil
		}
	}
}

// sceneEntriesError marks a failure to merge the embedded book with the stored
// state, as opposed to a failure to load that state.
type sceneEntriesError struct{ err error }

func (e sceneEntriesError) Error() string { return e.err.Error() }
func (e sceneEntriesError) Unwrap() error { return e.err }

// invalidatesSceneTopics wraps a scene admin write so learner reads reload.
// A 4xx (failed auth, bad input) wrote nothing, so it leaves the cache alone;
// otherwise an anonymous request could flush it and force a reload.
func (h *Handler) invalidatesSceneTopics(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		sw := &sceneWriteStatus{ResponseWriter: w}
		next(sw, r)
		if sw.code < 400 || sw.code >= 500 {
			h.sceneTopics.invalidate()
		}
	}
}

// sceneWriteStatus records the response status a scene admin handler chose.
type sceneWriteStatus struct {
	http.ResponseWriter
	code int
}

func (w *sceneWriteStatus) WriteHeader(code int) {
	if w.code == 0 {
		w.code = code
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *sceneWriteStatus) Write(b []byte) (int, error) {
	if w.code == 0 {
		w.code = http.StatusOK
	}
	return w.ResponseWriter.Write(b)
}

func (w *sceneWriteStatus) Unwrap() http.ResponseWriter { return w.ResponseWriter }
