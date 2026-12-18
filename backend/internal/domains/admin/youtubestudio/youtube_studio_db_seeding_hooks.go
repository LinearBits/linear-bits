package youtubestudio

import (
	"context"
	"time"
)

// studioDBHooks allows hermetic unit tests to exercise DB seeding and public-article
// loading paths without altering production SQL execution when nil.
type studioDBHooks struct {
	loadScripts        func(context.Context) ([]*YouTubeScriptRecord, error)
	loadScriptDeleted  func(context.Context) (map[string]bool, error)
	upsertScript       func(context.Context, *YouTubeScriptRecord) error
	persistEditorial   func(context.Context, *YouTubeScriptRecord, *YouTubeScriptRecord) error
	buildSeedScripts   func() []*YouTubeScriptRecord
	loadEditorial      func() []youtubeEditorialScript
	loadArticles       func(context.Context) ([]*StudioArticleRecord, error)
	loadArticleSlugs   func(context.Context) (map[string]bool, error)
	loadPublicArticles func(context.Context) ([]publicStudioArticle, map[string]string, error)
	loadArticleDeleted func(context.Context) (map[string]bool, error)
	upsertArticle      func(context.Context, *StudioArticleRecord) error
	buildSeedArticles  func() []*StudioArticleRecord
}

func (h *Handler) hasStudioDB() bool {
	return h != nil && (h.dbHooks != nil || h.dbAvailable())
}

func (h *Handler) isScriptsSeeded(root string) bool {
	h.youtubeDBSeedMu.Lock()
	seeded := h.youtubeDBSeededRoot == root
	h.youtubeDBSeedMu.Unlock()
	return seeded
}

func (h *Handler) markScriptsSeeded(root string) {
	h.youtubeDBSeedMu.Lock()
	h.youtubeDBSeededRoot = root
	h.youtubeDBSeedMu.Unlock()
}

func (h *Handler) isArticlesSeeded(root string) bool {
	h.youtubeDBSeedMu.Lock()
	seeded := h.articlesDBSeededRoot == root
	h.youtubeDBSeedMu.Unlock()
	return seeded
}

func (h *Handler) markArticlesSeeded(root string) {
	h.youtubeDBSeedMu.Lock()
	h.articlesDBSeededRoot = root
	h.youtubeDBSeedMu.Unlock()
}

func (h *Handler) loadScriptsDB(ctx context.Context) ([]*YouTubeScriptRecord, error) {
	if h.dbHooks != nil && h.dbHooks.loadScripts != nil {
		return h.dbHooks.loadScripts(ctx)
	}
	return h.loadScriptsFromDB(ctx)
}

func (h *Handler) loadScriptTombstonesDB(ctx context.Context) (map[string]bool, error) {
	if h.dbHooks != nil && h.dbHooks.loadScriptDeleted != nil {
		return h.dbHooks.loadScriptDeleted(ctx)
	}
	return h.loadScriptTombstones(ctx)
}

func (h *Handler) upsertScriptDB(ctx context.Context, rec *YouTubeScriptRecord) error {
	if h.dbHooks != nil && h.dbHooks.upsertScript != nil {
		return h.dbHooks.upsertScript(ctx, rec)
	}
	return h.upsertScriptRecordDB(ctx, rec)
}

func (h *Handler) persistEditorialDB(ctx context.Context, prev, next *YouTubeScriptRecord) error {
	if h.dbHooks != nil && h.dbHooks.persistEditorial != nil {
		return h.dbHooks.persistEditorial(ctx, prev, next)
	}
	return h.persistYouTubeEditorialScriptDB(ctx, prev, next)
}

func (h *Handler) seedScriptsFromDisk() []*YouTubeScriptRecord {
	if h.dbHooks != nil && h.dbHooks.buildSeedScripts != nil {
		return h.dbHooks.buildSeedScripts()
	}
	return buildSeedScriptsFromDisk()
}

func (h *Handler) editorialScriptsFromDisk() []youtubeEditorialScript {
	if h.dbHooks != nil && h.dbHooks.loadEditorial != nil {
		return h.dbHooks.loadEditorial()
	}
	return loadYouTubeEditorialScripts()
}

func (h *Handler) reconcileSeedEditorialScripts(
	ctx context.Context,
	list []*YouTubeScriptRecord,
	deleted map[string]bool,
	upsertErr error,
) ([]*YouTubeScriptRecord, error) {
	existingIdxByID := make(map[string]int, len(list))
	for i, script := range list {
		existingIdxByID[script.ID] = i
	}
	for _, item := range h.editorialScriptsFromDisk() {
		index, exists := existingIdxByID[item.ID]
		if !exists && deleted[item.ID] {
			continue
		}
		var previous *YouTubeScriptRecord
		if exists {
			previous = list[index]
		}
		next, changed := reconcileYouTubeEditorialScript(previous, item, time.Now().UTC())
		if !changed {
			continue
		}
		if err := h.persistEditorialDB(ctx, previous, next); err != nil {
			if !exists && upsertErr == nil {
				upsertErr = err
			}
			continue
		}
		if exists {
			list[index] = next
		} else {
			existingIdxByID[item.ID] = len(list)
			list = append(list, next)
		}
	}
	return list, upsertErr
}

func (h *Handler) loadArticlesDB(ctx context.Context) ([]*StudioArticleRecord, error) {
	if h.dbHooks != nil && h.dbHooks.loadArticles != nil {
		return h.dbHooks.loadArticles(ctx)
	}
	return h.loadArticlesFromDB(ctx)
}

func (h *Handler) loadArticleSlugsDB(ctx context.Context) (map[string]bool, error) {
	if h.dbHooks != nil && h.dbHooks.loadArticleSlugs != nil {
		return h.dbHooks.loadArticleSlugs(ctx)
	}
	return h.loadExistingArticleSlugsFromDB(ctx)
}

func (h *Handler) loadPublicArticlesDB(ctx context.Context) ([]publicStudioArticle, map[string]string, error) {
	if h.dbHooks != nil && h.dbHooks.loadPublicArticles != nil {
		return h.dbHooks.loadPublicArticles(ctx)
	}
	return h.loadPublicArticlesFromDB(ctx)
}

func (h *Handler) loadArticleTombstonesDB(ctx context.Context) (map[string]bool, error) {
	if h.dbHooks != nil && h.dbHooks.loadArticleDeleted != nil {
		return h.dbHooks.loadArticleDeleted(ctx)
	}
	return h.loadArticleTombstones(ctx)
}

func (h *Handler) upsertArticleDB(ctx context.Context, rec *StudioArticleRecord) error {
	if h.dbHooks != nil && h.dbHooks.upsertArticle != nil {
		return h.dbHooks.upsertArticle(ctx, rec)
	}
	return h.upsertArticleRecordDB(ctx, rec)
}

func (h *Handler) seedArticlesFromDisk() []*StudioArticleRecord {
	if h.dbHooks != nil && h.dbHooks.buildSeedArticles != nil {
		return h.dbHooks.buildSeedArticles()
	}
	return buildSeedArticlesFromDisk()
}
