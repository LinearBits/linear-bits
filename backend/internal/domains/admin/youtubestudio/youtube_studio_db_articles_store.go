package youtubestudio

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"
)

func (h *Handler) loadArticlesFromDB(ctx context.Context) ([]*StudioArticleRecord, error) {
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
		SELECT slug, coalesce(title, ''), subtitle, coalesce(status, 'published'), coalesce(category, 'Mental Model'), difficulty, pattern,
		       read_minutes, featured, is_bookmarked, summary, invariant,
		       active_version_number, tags_json, article_json, coalesce(review_notes, ''),
		       published_at, created_at, updated_at
		FROM crm_ops.documents
		WHERE tenant_id = kernel.system_tenant_id()
		  AND doc_kind = 'studio_article'
		  AND not coalesce(archived, false)
		  AND deleted_at IS NULL
		ORDER BY featured DESC, updated_at DESC, slug ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []*StudioArticleRecord
	bySlug := make(map[string]*StudioArticleRecord)
	for rows.Next() {
		rec := &StudioArticleRecord{
			Versions: []StudioArticleVersion{},
		}
		if err := rows.Scan(
			&rec.Slug, &rec.Title, &rec.Subtitle, &rec.Status, &rec.Category, &rec.Difficulty, &rec.Pattern,
			&rec.ReadMinutes, &rec.Featured, &rec.IsBookmarked, &rec.Summary, &rec.Invariant,
			&rec.ActiveVersionNumber, &rec.TagsJSON, &rec.ArticleJSON, &rec.ReviewNotes,
			&rec.PublishedAt, &rec.CreatedAt, &rec.UpdatedAt,
		); err != nil {
			return nil, err
		}
		hydrateArticleJSONStaged(rec)
		list = append(list, rec)
		bySlug[rec.Slug] = rec
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(list) == 0 {
		return list, nil
	}

	// Version bodies stay in the database: every response sends summaries
	// (articleWithVersionSummaries), and each composer save adds a version, so
	// reading every body made each library load grow without bound.
	vRows, err := pool.Query(ctx, `
		SELECT id, article_slug, version_seq, version_label, status, coalesce(title, ''), notes, created_at
		FROM crm_ops.document_versions
		WHERE article_slug IS NOT NULL AND version_seq IS NOT NULL AND deleted_at IS NULL
		ORDER BY article_slug ASC, version_seq ASC
	`)
	if err := collectStudioRows(vRows, err, func(rows pgx.Rows) error {
		var v StudioArticleVersion
		err := rows.Scan(&v.ID, &v.ArticleSlug, &v.VersionNumber, &v.VersionLabel, &v.Status, &v.Title, &v.Notes, &v.CreatedAt)
		if parent, ok := bySlug[v.ArticleSlug]; ok && err == nil {
			parent.Versions = append(parent.Versions, v)
		}
		return err
	}); err != nil {
		return nil, err
	}

	return list, nil
}

const articleVersionsSelect = `
		SELECT id, article_slug, version_seq, version_label, status, coalesce(title, ''), content, notes, created_at
		FROM crm_ops.document_versions`

func scanArticleVersion(rows pgx.Rows) (StudioArticleVersion, error) {
	var v StudioArticleVersion
	err := rows.Scan(
		&v.ID, &v.ArticleSlug, &v.VersionNumber, &v.VersionLabel, &v.Status, &v.Title, &v.ArticleJSON, &v.Notes, &v.CreatedAt,
	)
	return v, err
}

// loadArticleBySlug loads one article with its versions. A missing article is
// pgx.ErrNoRows; any other error is a failed read, never a partial record.
func loadArticleBySlug(ctx context.Context, pool studioQuerier, slug string) (*StudioArticleRecord, error) {
	rec := &StudioArticleRecord{
		Versions: []StudioArticleVersion{},
	}
	err := pool.QueryRow(ctx, `
		SELECT slug, coalesce(title, ''), subtitle, coalesce(status, 'published'), coalesce(category, 'Mental Model'), difficulty, pattern,
		       read_minutes, featured, is_bookmarked, summary, invariant,
		       active_version_number, tags_json, article_json, coalesce(review_notes, ''),
		       published_at, created_at, updated_at
		FROM crm_ops.documents
		WHERE tenant_id = kernel.system_tenant_id()
		  AND doc_kind = 'studio_article'
		  AND slug = $1
		  AND not coalesce(archived, false)
		  AND deleted_at IS NULL
	`, slug).Scan(
		&rec.Slug, &rec.Title, &rec.Subtitle, &rec.Status, &rec.Category, &rec.Difficulty, &rec.Pattern,
		&rec.ReadMinutes, &rec.Featured, &rec.IsBookmarked, &rec.Summary, &rec.Invariant,
		&rec.ActiveVersionNumber, &rec.TagsJSON, &rec.ArticleJSON, &rec.ReviewNotes,
		&rec.PublishedAt, &rec.CreatedAt, &rec.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	hydrateArticleJSONStaged(rec)

	vRows, err := pool.Query(ctx, articleVersionsSelect+`
		WHERE article_slug = $1 AND version_seq IS NOT NULL AND deleted_at IS NULL
		ORDER BY version_seq ASC
	`, slug)
	if err := collectStudioRows(vRows, err, func(rows pgx.Rows) error {
		v, err := scanArticleVersion(rows)
		if err == nil {
			rec.Versions = append(rec.Versions, v)
		}
		return err
	}); err != nil {
		return nil, err
	}

	return rec, nil
}

func (h *Handler) upsertArticleRecordDB(ctx context.Context, rec *StudioArticleRecord) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := writeArticleRecord(ctx, tx, rec); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// writeArticleRecord writes a whole article inside the caller's transaction.
func writeArticleRecord(ctx context.Context, tx studioQuerier, rec *StudioArticleRecord) error {
	rec.Status = normalizeArticleStatus(rec.Status)
	rec.TagsJSON = normalizeJSONOrDefault(rec.TagsJSON, "[]")
	rec.ArticleJSON = normalizeJSONOrDefault(rec.ArticleJSON, "{}")
	syncArticleJSONStaged(rec)
	if rec.ReadMinutes < 1 {
		rec.ReadMinutes = 8
	}
	if rec.ActiveVersionNumber < 1 {
		rec.ActiveVersionNumber = 1
	}
	now := time.Now().UTC()
	if rec.UpdatedAt.IsZero() {
		rec.UpdatedAt = now
	}
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = rec.UpdatedAt
	}
	if rec.Status == "published" && rec.PublishedAt == nil {
		rec.PublishedAt = &now
	}

	var docID string
	err := tx.QueryRow(ctx, `
		INSERT INTO crm_ops.documents (
			tenant_id, company_id, doc_kind, is_public,
			slug, title, subtitle, status, category, difficulty, pattern,
			read_minutes, featured, is_bookmarked, summary, invariant,
			active_version_number, tags_json, article_json, review_notes,
			published_at, created_at, updated_at
		) VALUES (
			kernel.system_tenant_id(), kernel.system_company_id(), 'studio_article', ($4 = 'published'),
			$1, $2, $3, $4, $5, $6, $7,
			$8, $9, $10, $11, $12,
			$13, $14, $15, $16,
			$17, $18, $19
		)
		ON CONFLICT (tenant_id, slug) WHERE slug IS NOT NULL AND deleted_at IS NULL DO UPDATE SET
			title = EXCLUDED.title,
			subtitle = EXCLUDED.subtitle,
			status = EXCLUDED.status,
			is_public = (EXCLUDED.status = 'published'),
			category = EXCLUDED.category,
			difficulty = EXCLUDED.difficulty,
			pattern = EXCLUDED.pattern,
			read_minutes = EXCLUDED.read_minutes,
			featured = EXCLUDED.featured,
			is_bookmarked = EXCLUDED.is_bookmarked,
			summary = EXCLUDED.summary,
			invariant = EXCLUDED.invariant,
			active_version_number = EXCLUDED.active_version_number,
			tags_json = EXCLUDED.tags_json,
			article_json = EXCLUDED.article_json,
			review_notes = EXCLUDED.review_notes,
			published_at = EXCLUDED.published_at,
			updated_at = EXCLUDED.updated_at
		WHERE crm_ops.documents.doc_kind = 'studio_article'
		RETURNING id
	`,
		rec.Slug, rec.Title, rec.Subtitle, rec.Status, rec.Category, rec.Difficulty, rec.Pattern,
		rec.ReadMinutes, rec.Featured, rec.IsBookmarked, rec.Summary, rec.Invariant,
		rec.ActiveVersionNumber, rec.TagsJSON, rec.ArticleJSON, rec.ReviewNotes,
		rec.PublishedAt, rec.CreatedAt, rec.UpdatedAt,
	).Scan(&docID)
	if err != nil {
		return err
	}

	if len(rec.Versions) == 0 {
		rec.Versions = []StudioArticleVersion{{
			ID:            fmt.Sprintf("%s:v%d", rec.Slug, rec.ActiveVersionNumber),
			ArticleSlug:   rec.Slug,
			VersionNumber: rec.ActiveVersionNumber,
			VersionLabel:  fmt.Sprintf("v%d", rec.ActiveVersionNumber),
			Status:        rec.Status,
			Title:         rec.Title,
			ArticleJSON:   rec.ArticleJSON,
			Notes:         rec.ReviewNotes,
			CreatedAt:     rec.UpdatedAt,
		}}
	}

	for i := range rec.Versions {
		v := &rec.Versions[i]
		v.ArticleSlug = rec.Slug
		if v.VersionNumber < 1 {
			v.VersionNumber = i + 1
		}
		if v.ID == "" {
			v.ID = fmt.Sprintf("%s:v%d", rec.Slug, v.VersionNumber)
		}
		v.Status = normalizeArticleStatus(v.Status)
		v.ArticleJSON = normalizeJSONOrDefault(v.ArticleJSON, "{}")
		if v.CreatedAt.IsZero() {
			v.CreatedAt = rec.UpdatedAt
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO crm_ops.document_versions (
				tenant_id, company_id, document_id,
				id, article_slug, version_seq, version_number, version_label, status, title, content, notes, created_at
			) VALUES (
				kernel.system_tenant_id(), kernel.system_company_id(), $10,
				$1, $2, $3, $11, $4, $5, $6, $7, $8, $9
			)
			ON CONFLICT (article_slug, version_seq) WHERE article_slug IS NOT NULL AND version_seq IS NOT NULL DO UPDATE SET
				document_id = EXCLUDED.document_id,
				version_label = EXCLUDED.version_label,
				status = EXCLUDED.status,
				title = EXCLUDED.title,
				content = EXCLUDED.content,
				notes = EXCLUDED.notes
		`, v.ID, v.ArticleSlug, v.VersionNumber, v.VersionLabel, v.Status, v.Title, v.ArticleJSON, v.Notes, v.CreatedAt, docID, fmt.Sprintf("%d", v.VersionNumber))
		if err != nil {
			return err
		}
	}

	return nil
}

const publicArticlesSelectSQL = `
		SELECT slug,
		       coalesce(status, 'published'),
		       published_at,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN coalesce(title, '') ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN subtitle ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN coalesce(category, 'Mental Model') ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN difficulty ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN pattern ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN read_minutes ELSE 0 END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN featured ELSE false END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN summary ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN invariant ELSE '' END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN active_version_number ELSE 1 END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN tags_json ELSE '[]'::jsonb END,
		       CASE WHEN coalesce(status, 'published') = 'published' THEN article_json ELSE '{}'::jsonb END,
		       updated_at
		FROM crm_ops.documents
		WHERE tenant_id = kernel.system_tenant_id()
		  AND doc_kind = 'studio_article'
		  AND not coalesce(archived, false)
		  AND deleted_at IS NULL
		ORDER BY featured DESC, updated_at DESC, slug ASC
	`

// loadPublicArticlesFromDB fetches public status flags and ONLY published article bodies
// from crm_ops.documents, skipping draft article_json payloads and crm_ops.document_versions.
func (h *Handler) loadPublicArticlesFromDB(ctx context.Context) ([]publicStudioArticle, map[string]string, error) {
	rows, err := h.db.Pool().Query(ctx, publicArticlesSelectSQL)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	var publishedRecs []*StudioArticleRecord
	statusBySlug := make(map[string]string)
	for rows.Next() {
		rec := &StudioArticleRecord{}
		if err := rows.Scan(
			&rec.Slug, &rec.Status, &rec.PublishedAt,
			&rec.Title, &rec.Subtitle, &rec.Category, &rec.Difficulty, &rec.Pattern,
			&rec.ReadMinutes, &rec.Featured, &rec.Summary, &rec.Invariant,
			&rec.ActiveVersionNumber, &rec.TagsJSON, &rec.ArticleJSON, &rec.UpdatedAt,
		); err != nil {
			return nil, nil, err
		}
		if studioStatusIsPublic(rec) {
			statusBySlug[rec.Slug] = rec.Status
		}
		if rec.Status == "published" {
			hydrateArticleJSONStaged(rec)
			publishedRecs = append(publishedRecs, rec)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	sortStudioArticles(publishedRecs)
	published := make([]publicStudioArticle, len(publishedRecs))
	for i, rec := range publishedRecs {
		published[i] = publicStudioArticleOf(rec)
	}
	return published, statusBySlug, nil
}

func (h *Handler) loadExistingArticleSlugsFromDB(ctx context.Context) (map[string]bool, error) {
	rows, err := h.db.Pool().Query(ctx, `
		SELECT slug
		FROM crm_ops.documents
		WHERE tenant_id = kernel.system_tenant_id()
		  AND doc_kind = 'studio_article'
		  AND slug IS NOT NULL
		  AND deleted_at IS NULL
	`)
	out := make(map[string]bool)
	err = collectStudioRows(rows, err, func(rows pgx.Rows) error {
		var slug string
		if err := rows.Scan(&slug); err != nil {
			return err
		}
		out[slug] = true
		return nil
	})
	return out, err
}

func (h *Handler) ensureArticlesSeeded(ctx context.Context) error {
	root := youtubeStudioRootDir()
	if h.isArticlesSeeded(root) {
		return nil
	}
	h.articlesSeedPassMu.Lock()
	defer h.articlesSeedPassMu.Unlock()
	if h.isArticlesSeeded(root) {
		return nil
	}
	existingSlugs, err := h.loadArticleSlugsDB(ctx)
	if err != nil {
		return err
	}
	deleted, err := h.loadArticleTombstonesDB(ctx)
	if err != nil {
		return err
	}
	var upsertErr error
	for _, a := range h.seedArticlesFromDisk() {
		if existingSlugs[a.Slug] || deleted[a.Slug] {
			continue
		}
		if err := h.upsertArticleDB(ctx, a); err != nil {
			slog.Warn("admin: youtube studio article seed failed", "slug", a.Slug, "error", err)
			if upsertErr == nil {
				upsertErr = err
			}
		}
	}
	if len(existingSlugs) == 0 && upsertErr != nil {
		return upsertErr
	}
	if upsertErr == nil {
		h.markArticlesSeeded(root)
	}
	return nil
}

// getArticlesList is the whole article library; a failed database read is an
// error, as for getScriptsList. The disk seed fills in missing seed articles
// once per process, except slugs an operator deleted (studio_article_tombstones).
func (h *Handler) getArticlesList(ctx context.Context) ([]*StudioArticleRecord, error) {
	if h.hasStudioDB() {
		if err := h.ensureArticlesSeeded(ctx); err != nil {
			return nil, err
		}
		list, err := h.loadArticlesDB(ctx)
		if err != nil {
			return nil, err
		}
		sortStudioArticles(list)
		return list, nil
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	out := make([]*StudioArticleRecord, 0, len(globalYouTubeMemStore.articles))
	for _, a := range globalYouTubeMemStore.articles {
		out = append(out, cloneArticleRecord(a))
	}
	sortStudioArticles(out)
	return out, nil
}

// getPublicStudioArticles returns published articles (without draft bodies or version scans)
// and the public status map after ensuring the one-time disk seed has run.
func (h *Handler) getPublicStudioArticles(ctx context.Context) ([]publicStudioArticle, map[string]string, error) {
	if h.hasStudioDB() {
		if err := h.ensureArticlesSeeded(ctx); err != nil {
			return nil, nil, err
		}
		return h.loadPublicArticlesDB(ctx)
	}
	all, err := h.getArticlesList(ctx)
	if err != nil {
		return nil, nil, err
	}
	published := make([]publicStudioArticle, 0, len(all))
	statusBySlug := make(map[string]string, len(all))
	for _, a := range all {
		if studioStatusIsPublic(a) {
			statusBySlug[a.Slug] = a.Status
		}
		if a.Status == "published" {
			published = append(published, publicStudioArticleOf(a))
		}
	}
	return published, statusBySlug, nil
}

func sortStudioArticles(list []*StudioArticleRecord) {
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].IsStaged != list[j].IsStaged {
			return list[i].IsStaged
		}
		if list[i].Featured != list[j].Featured {
			return list[i].Featured
		}
		return list[i].Slug < list[j].Slug
	})
}

func (h *Handler) saveArticleRecordIn(ctx context.Context, q studioQuerier, rec *StudioArticleRecord) error {
	syncArticleJSONStaged(rec)
	if h.dbAvailable() {
		// With a database the write is the save: a failure is reported, never
		// parked in process memory that the next read (from the database) ignores.
		if tx, ok := q.(pgx.Tx); ok {
			return writeArticleRecord(ctx, tx, rec)
		}
		return h.upsertArticleRecordDB(ctx, rec)
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	globalYouTubeMemStore.articles[rec.Slug] = cloneArticleRecord(rec)
	return nil
}

// findArticleRecordIn returns the article, nil when it does not exist, or a
// studioReadError when it could not be read (see findScriptRecordIn).
func (h *Handler) findArticleRecordIn(ctx context.Context, q studioQuerier, slug string) (*StudioArticleRecord, error) {
	if h.dbAvailable() {
		rec, err := loadArticleBySlug(ctx, q, slug)
		if err == nil {
			return rec, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, studioReadError{err}
		}
		h.youtubeDBSeedMu.Lock()
		alreadySeeded := h.articlesDBSeededRoot == youtubeStudioRootDir()
		h.youtubeDBSeedMu.Unlock()
		if !alreadySeeded {
			// The list carries version summaries only; a record about to be
			// saved needs its version bodies, so read it again once seeded.
			if _, err := h.getArticlesList(ctx); err != nil {
				return nil, studioReadError{err}
			}
			rec, err := loadArticleBySlug(ctx, q, slug)
			if err == nil {
				return rec, nil
			}
			if !errors.Is(err, pgx.ErrNoRows) {
				return nil, studioReadError{err}
			}
		}
		return nil, nil
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	if a, ok := globalYouTubeMemStore.articles[slug]; ok {
		return cloneArticleRecord(a), nil
	}
	return nil, nil
}

func deleteArticleRecordIn(ctx context.Context, q studioQuerier, slug string) (bool, error) {
	if q != nil {
		tag, err := q.Exec(ctx, `DELETE FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = $1`, slug)
		if err != nil {
			return false, err
		}
		return tag.RowsAffected() > 0, nil
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.Lock()
	_, removed := globalYouTubeMemStore.articles[slug]
	delete(globalYouTubeMemStore.articles, slug)
	globalYouTubeMemStore.mu.Unlock()
	return removed, nil
}
