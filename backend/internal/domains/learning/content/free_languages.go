package content

import (
	"context"
	"slices"
	"strings"
	"sync"
	"time"
)

// freeLanguageCacheTTL bounds how long a replica keeps serving a language list
// after an admin save; the site config read behind it has its own 5s cache.
const freeLanguageCacheTTL = 5 * time.Second

// freeLanguageCache memoizes the free solution languages so stripping a
// problem's solutions does not re-read site config once per solution.
type freeLanguageCache struct {
	mu         sync.Mutex
	source     func(context.Context) []string
	at         time.Time
	langs      []string
	refreshing bool
}

// freeLanguageRefreshTimeout bounds the site-config read behind a refresh.
const freeLanguageRefreshTimeout = 2 * time.Second

// authoredLanguages are free when no site config is wired at all.
var authoredLanguages = []string{"go", "python", "java", "typescript"}

// fallbackFreeLanguages matches the Site Config default. It answers while the
// first read is still in flight, so a cold replica never hands out Pro ports.
var fallbackFreeLanguages = []string{"python"}

// SetFreeSolutionLanguages wires where the free solution languages come from
// (site config). Without a source the authored solution languages are free.
func (h *Handler) SetFreeSolutionLanguages(source func(context.Context) []string) {
	h.freeLanguages.mu.Lock()
	h.freeLanguages.source = source
	h.freeLanguages.at = time.Time{}
	h.freeLanguages.mu.Unlock()
}

// freeSolutionLanguages returns the current list, refreshed at most every
// freeLanguageCacheTTL. The read runs outside the lock with its own deadline,
// and while one refresh is in flight every other caller keeps the last list,
// so a slow database never queues problem reads behind a mutex.
func (h *Handler) freeSolutionLanguages(ctx context.Context) []string {
	c := &h.freeLanguages
	c.mu.Lock()
	source, langs := c.source, c.langs
	if source == nil {
		c.mu.Unlock()
		return authoredLanguages
	}
	fresh := !c.at.IsZero() && time.Since(c.at) < freeLanguageCacheTTL
	if fresh || c.refreshing {
		c.mu.Unlock()
		if len(langs) == 0 {
			return fallbackFreeLanguages
		}
		return langs
	}
	c.refreshing = true
	c.mu.Unlock()

	var next []string
	// Deferred so a panicking source cannot leave refreshing set, which would
	// pin the last list until restart. A panic keeps the previous list.
	defer func() {
		c.mu.Lock()
		if next != nil {
			c.langs = next
		}
		c.at, c.refreshing = time.Now(), false
		c.mu.Unlock()
	}()
	readCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), freeLanguageRefreshTimeout)
	defer cancel()
	next = source(readCtx)
	if len(next) == 0 {
		next = fallbackFreeLanguages
	}
	return next
}

// IsFreeLanguage reports whether every viewer reads solutions in lang.
func (h *Handler) IsFreeLanguage(ctx context.Context, lang string) bool {
	lang = strings.ToLower(strings.TrimSpace(lang))
	if lang == "" {
		return false
	}
	return slices.Contains(h.freeSolutionLanguages(ctx), lang)
}
