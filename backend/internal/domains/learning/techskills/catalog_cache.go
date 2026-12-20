package techskills

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

// catalogSnapshotTTL bounds how long a replica serves a catalog another
// replica's editor (or the generic admin resource editor) has since changed.
// Writes through this handler invalidate immediately.
const catalogSnapshotTTL = 30 * time.Second

// catalogLoadTimeout bounds the shared snapshot load, which runs detached from
// any one caller; without it a hung database would hold every public read.
const catalogLoadTimeout = 10 * time.Second

// catalogSnapshot is the assembled public catalog plus everything the public
// reads derive from it. It is shared across requests and must not be mutated.
type catalogSnapshot struct {
	catalog        *Catalog
	categoriesJSON []byte
	full           catalogView
	locked         catalogView
	expires        time.Time
}

// catalogView is the catalog as one kind of viewer may read it.
type catalogView struct {
	catalogJSON []byte
	byID        map[string]*Skill
	lookup      map[string]*Skill
}

func newCatalogView(catalog *Catalog) (catalogView, error) {
	catalogJSON, err := encodeJSONLine(catalog)
	if err != nil {
		return catalogView{}, err
	}
	byID := make(map[string]*Skill, len(catalog.Skills))
	for i := range catalog.Skills {
		if _, exists := byID[catalog.Skills[i].ID]; !exists {
			byID[catalog.Skills[i].ID] = &catalog.Skills[i]
		}
	}
	return catalogView{catalogJSON: catalogJSON, byID: byID, lookup: buildLookupIndex(catalog)}, nil
}

type catalogCache struct {
	mu          sync.RWMutex
	snap        *catalogSnapshot
	expiryTimer *time.Timer
	gen         uint64
	group       singleflight.Group
	now         func() time.Time
}

func (c *catalogCache) clock() time.Time {
	if c.now != nil {
		return c.now()
	}
	return time.Now()
}

// invalidate drops the snapshot; a load that started before the call is not
// stored, so it cannot resurrect pre-write data.
func (c *catalogCache) invalidate() {
	c.mu.Lock()
	c.gen++
	c.snap = nil
	if c.expiryTimer != nil {
		c.expiryTimer.Stop()
		c.expiryTimer = nil
	}
	c.mu.Unlock()
}

func (c *catalogCache) storeSnapshot(gen uint64, snap *catalogSnapshot) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.gen != gen {
		return
	}
	if c.expiryTimer != nil {
		c.expiryTimer.Stop()
	}
	c.snap = snap
	delay := snap.expires.Sub(c.clock())
	if delay < 0 {
		delay = 0
	}
	var timer *time.Timer
	timer = time.AfterFunc(delay, func() {
		c.mu.Lock()
		defer c.mu.Unlock()
		if c.expiryTimer != timer {
			return
		}
		c.expiryTimer = nil
		if c.snap == snap {
			c.snap = nil
		}
	})
	c.expiryTimer = timer
}

func newCatalogSnapshot(catalog *Catalog, expires time.Time) (*catalogSnapshot, error) {
	categoriesJSON, err := encodeJSONLine(catalog.Categories)
	if err != nil {
		return nil, err
	}
	full, err := newCatalogView(catalog)
	if err != nil {
		return nil, err
	}
	locked, err := newCatalogView(withoutProIncidentAnswers(catalog))
	if err != nil {
		return nil, err
	}
	return &catalogSnapshot{
		catalog:        catalog,
		categoriesJSON: categoriesJSON,
		full:           full,
		locked:         locked,
		expires:        expires,
	}, nil
}

// publicCatalog returns the cached snapshot, loading it at most once per
// generation across concurrent callers. The load is detached from the caller
// that started it (so its cancellation cannot fail the others) and bounded by
// catalogLoadTimeout; each caller still stops waiting when its own context ends.
func (h *Handler) publicCatalog(ctx context.Context) (*catalogSnapshot, error) {
	c := &h.cache
	c.mu.RLock()
	if s := c.snap; s != nil && c.clock().Before(s.expires) {
		c.mu.RUnlock()
		return s, nil
	}
	gen := c.gen
	c.mu.RUnlock()
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	detached := context.WithoutCancel(ctx)
	ch := c.group.DoChan(strconv.FormatUint(gen, 10), func() (any, error) {
		c.mu.RLock()
		snap := c.snap
		fresh := c.gen == gen && snap != nil && c.clock().Before(snap.expires)
		c.mu.RUnlock()
		if fresh {
			return snap, nil
		}
		loadCtx, cancel := context.WithTimeout(detached, catalogLoadTimeout)
		defer cancel()
		catalog, err := h.resolveCatalog(loadCtx)
		if err != nil {
			return nil, err
		}
		snap, err = newCatalogSnapshot(catalog, c.clock().Add(catalogSnapshotTTL))
		if err != nil {
			return nil, err
		}
		c.storeSnapshot(gen, snap)
		return snap, nil
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case res := <-ch:
		if res.Err != nil {
			return nil, res.Err
		}
		return res.Val.(*catalogSnapshot), nil
	}
}

// invalidatesCatalog wraps an admin write so the next public read reloads.
// A 4xx (failed auth, bad input) wrote nothing, so it leaves the cache alone;
// otherwise an anonymous request could flush it and force a reload.
func (h *Handler) invalidatesCatalog(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		sw := &statusWriter{ResponseWriter: w}
		next(sw, r)
		if !sw.clientError() {
			h.cache.invalidate()
		}
	}
}

// statusWriter records the response status a handler chose.
type statusWriter struct {
	http.ResponseWriter
	code int
}

func (w *statusWriter) WriteHeader(code int) {
	if w.code == 0 {
		w.code = code
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if w.code == 0 {
		w.code = http.StatusOK
	}
	return w.ResponseWriter.Write(b)
}

func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *statusWriter) clientError() bool { return w.code >= 400 && w.code < 500 }

// encodeJSONLine matches httputil.WriteJSON's wire bytes (Encoder adds "\n").
func encodeJSONLine(v any) ([]byte, error) {
	body, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	return append(body, '\n'), nil
}

func writeJSONBytes(w http.ResponseWriter, body []byte) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}
