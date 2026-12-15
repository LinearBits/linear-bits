package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// GET /api/admin/youtube/articles
func (h *Handler) handleYouTubeStudioListArticles(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeStudioViewer(w, r) {
		return
	}
	articles, err := h.getArticlesList(r.Context())
	if err != nil {
		writeStudioReadError(w, "articles", err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"articles": articlesWithVersionSummaries(articles),
	})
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

// mutateStudioArticle is one save of one article as a unit, like
// mutateStudioScript. A deleted slug comes back only when the caller says the
// save is an explicit re-creation (recreate); the write then lifts its
// tombstone in the same transaction. Any other save of a deleted slug is a
// stale tab and is refused.
func (h *Handler) mutateStudioArticle(ctx context.Context, slug string, recreate bool, change func(existing *StudioArticleRecord) (*StudioArticleRecord, error)) (*StudioArticleRecord, error) {
	var saved *StudioArticleRecord
	err := h.withStudioLock(ctx, "article:"+slug, func(q studioQuerier) error {
		existing, err := h.findArticleRecordIn(ctx, q, slug)
		if err != nil {
			return err
		}
		next, err := change(existing)
		if err != nil {
			return err
		}
		if existing == nil && !recreate {
			deleted, err := articleTombstonedIn(ctx, q, slug)
			if err != nil {
				return err
			}
			if deleted {
				return studioConflictError{"this article was deleted; create it again instead of saving over it"}
			}
		}
		if err := h.saveArticleRecordIn(ctx, q, next); err != nil {
			return err
		}
		if err := clearArticleTombstone(ctx, q, slug); err != nil {
			return err
		}
		saved = next
		return nil
	})
	return saved, err
}

// PUT /api/admin/youtube/articles/{slug}
func (h *Handler) handleYouTubeStudioUpsertArticle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	slug := strings.TrimSpace(r.PathValue("slug"))
	if slug == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing article slug")
		return
	}
	var input struct {
		Title               string          `json:"title"`
		Subtitle            *string         `json:"subtitle"`
		Status              string          `json:"status"`
		Category            string          `json:"category"`
		Difficulty          string          `json:"difficulty"`
		Pattern             *string         `json:"pattern"`
		ReadMinutes         int             `json:"readMinutes"`
		Featured            *bool           `json:"featured"`
		IsBookmarked        *bool           `json:"isBookmarked"`
		IsStaged            *bool           `json:"isStaged"`
		StagedNote          *string         `json:"stagedNote"`
		IsArchived          *bool           `json:"isArchived"`
		Summary             *string         `json:"summary"`
		Invariant           *string         `json:"invariant"`
		ActiveVersionNumber *int            `json:"activeVersionNumber"`
		Tags                json.RawMessage `json:"tags"`
		Article             json.RawMessage `json:"article"`
		ReviewNotes         *string         `json:"reviewNotes"`
		CreateNewVersion    bool            `json:"createNewVersion"`
		VersionLabel        string          `json:"versionLabel"`
		ExpectedUpdatedAt   string          `json:"expectedUpdatedAt"`
		// Create marks a new article: it never overwrites a stored slug, and it
		// is the explicit re-creation that may bring back a deleted one.
		Create bool `json:"create"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid article payload")
		return
	}
	expected, err := parseStudioExpectedUpdatedAt(input.ExpectedUpdatedAt)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	status, err := parseArticleStatus(input.Status)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	now := time.Now().UTC()
	prevStatus := ""
	saved, err := h.mutateStudioArticle(r.Context(), slug, input.Create, func(existing *StudioArticleRecord) (*StudioArticleRecord, error) {
		if input.Create && existing != nil {
			return nil, studioConflictError{"an article with this slug already exists; choose another slug"}
		}
		if err := checkArticlePrecondition(expected, existing); err != nil {
			return nil, err
		}
		if existing != nil && expected == nil {
			return nil, errStudioPreconditionRequired
		}
		before := articleContentFingerprint(existing)
		if existing != nil {
			prevStatus = existing.Status
		}
		if existing == nil {
			if !validStudioArticleSlug(slug) && !isStudioBundledArticle(slug) {
				return nil, studioInputError{studioArticleSlugRule}
			}
			// A new article waits for review unless it is one the Learn app
			// already ships, whose row is only a status overlay on a live page.
			initial := "review"
			if isStudioBundledArticle(slug) {
				initial = "published"
			}
			existing = &StudioArticleRecord{
				Slug:                slug,
				Status:              initial,
				ActiveVersionNumber: 1,
				CreatedAt:           now,
			}
		}
		if strings.TrimSpace(input.Title) != "" {
			existing.Title = strings.TrimSpace(input.Title)
		}
		if existing.Title == "" {
			existing.Title = slug
		}
		// Text fields left out of the payload keep their value; "" clears one.
		if input.Subtitle != nil {
			existing.Subtitle = *input.Subtitle
		}
		if status != "" {
			existing.Status = status
		}
		if strings.TrimSpace(input.Category) != "" {
			existing.Category = strings.TrimSpace(input.Category)
		}
		if strings.TrimSpace(input.Difficulty) != "" {
			existing.Difficulty = strings.TrimSpace(input.Difficulty)
		}
		if input.Pattern != nil {
			existing.Pattern = *input.Pattern
		}
		if input.ReadMinutes > 0 {
			existing.ReadMinutes = input.ReadMinutes
		} else if existing.ReadMinutes <= 0 {
			existing.ReadMinutes = 8
		}
		if input.Featured != nil {
			existing.Featured = *input.Featured
		}
		if input.IsBookmarked != nil {
			existing.IsBookmarked = *input.IsBookmarked
		}
		if input.IsStaged != nil {
			existing.IsStaged = *input.IsStaged
		}
		if input.StagedNote != nil {
			existing.StagedNote = strings.TrimSpace(*input.StagedNote)
		}
		applyArticleArchive(existing, input.IsArchived, now)
		if input.Summary != nil {
			existing.Summary = *input.Summary
		}
		if input.Invariant != nil {
			existing.Invariant = *input.Invariant
		}
		if len(input.Tags) > 0 {
			existing.TagsJSON = normalizeJSONOrDefault(input.Tags, "[]")
		}
		if len(input.Article) > 0 {
			existing.ArticleJSON = normalizeJSONOrDefault(input.Article, "{}")
		}
		if input.ReviewNotes != nil {
			existing.ReviewNotes = strings.TrimSpace(*input.ReviewNotes)
		}
		if input.ActiveVersionNumber != nil && *input.ActiveVersionNumber >= 1 {
			if !articleHasVersion(existing, *input.ActiveVersionNumber) {
				return nil, studioInputError{"the active version is not a saved version of this article"}
			}
			existing.ActiveVersionNumber = *input.ActiveVersionNumber
			if !input.CreateNewVersion && len(input.Article) == 0 {
				for _, v := range existing.Versions {
					if v.VersionNumber == *input.ActiveVersionNumber {
						if len(v.ArticleJSON) > 2 {
							existing.ArticleJSON = cloneRawMessage(v.ArticleJSON)
						}
						if strings.TrimSpace(input.Title) == "" && strings.TrimSpace(v.Title) != "" {
							existing.Title = v.Title
						}
						if status == "" && strings.TrimSpace(v.Status) != "" {
							existing.Status = v.Status
						}
						if input.ReviewNotes == nil {
							existing.ReviewNotes = v.Notes
						}
						break
					}
				}
			}
		}
		if existing.Status == "published" && existing.PublishedAt == nil {
			existing.PublishedAt = &now
		}

		nextVer := existing.ActiveVersionNumber
		if input.CreateNewVersion || len(existing.Versions) == 0 {
			nextVer = 1
			for _, v := range existing.Versions {
				if v.VersionNumber >= nextVer {
					nextVer = v.VersionNumber + 1
				}
			}
			vLabel := strings.TrimSpace(input.VersionLabel)
			if vLabel == "" {
				vLabel = fmt.Sprintf("v%d · %s", nextVer, strings.Title(existing.Status))
			}
			existing.Versions = append(existing.Versions, StudioArticleVersion{
				ID:            fmt.Sprintf("%s:v%d", slug, nextVer),
				ArticleSlug:   slug,
				VersionNumber: nextVer,
				VersionLabel:  vLabel,
				Status:        existing.Status,
				Title:         existing.Title,
				ArticleJSON:   existing.ArticleJSON,
				Notes:         existing.ReviewNotes,
				CreatedAt:     now,
			})
			existing.ActiveVersionNumber = nextVer
		} else if len(existing.Versions) > 0 {
			updatedVer := false
			for i := range existing.Versions {
				if existing.Versions[i].VersionNumber == existing.ActiveVersionNumber {
					existing.Versions[i].Status = existing.Status
					existing.Versions[i].Title = existing.Title
					existing.Versions[i].ArticleJSON = existing.ArticleJSON
					existing.Versions[i].Notes = existing.ReviewNotes
					if strings.TrimSpace(input.VersionLabel) != "" {
						existing.Versions[i].VersionLabel = strings.TrimSpace(input.VersionLabel)
					}
					updatedVer = true
					break
				}
			}
			if !updatedVer {
				last := &existing.Versions[len(existing.Versions)-1]
				last.Status = existing.Status
				last.Title = existing.Title
				last.ArticleJSON = existing.ArticleJSON
				last.Notes = existing.ReviewNotes
			}
		}

		if before == "" || before != articleContentFingerprint(existing) || input.IsArchived == nil {
			existing.UpdatedAt = now
		}
		return existing, nil
	})
	if err != nil {
		writeStudioEditError(w, "article", err)
		return
	}
	h.auditStudioArticleStatus(r, actor, slug, prevStatus, saved.Status)
	httputil.WriteJSON(w, http.StatusOK, articleWithVersionSummaries(saved))
}

// articleHasVersion reports whether number names a saved version. An article
// with no versions yet takes any pointer: its first save creates v1 and moves
// the pointer there.
func articleHasVersion(rec *StudioArticleRecord, number int) bool {
	if len(rec.Versions) == 0 {
		return true
	}
	for _, v := range rec.Versions {
		if v.VersionNumber == number {
			return true
		}
	}
	return false
}

// PATCH /api/admin/youtube/articles/{slug}/status
func (h *Handler) handleYouTubeStudioPatchArticleStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	slug := strings.TrimSpace(r.PathValue("slug"))
	var input struct {
		Status              string  `json:"status"`
		ReviewNotes         *string `json:"reviewNotes"`
		IsStaged            *bool   `json:"isStaged"`
		StagedNote          *string `json:"stagedNote"`
		IsArchived          *bool   `json:"isArchived"`
		Featured            *bool   `json:"featured"`
		IsBookmarked        *bool   `json:"isBookmarked"`
		ActiveVersionNumber *int    `json:"activeVersionNumber"`
		ExpectedUpdatedAt   string  `json:"expectedUpdatedAt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid status payload")
		return
	}
	expected, err := parseStudioExpectedUpdatedAt(input.ExpectedUpdatedAt)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	status, err := parseArticleStatus(input.Status)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	now := time.Now().UTC()
	prevStatus := ""
	// A status change on a bundled slug is the explicit way to bring its
	// overlay back, so it may lift a tombstone.
	saved, err := h.mutateStudioArticle(r.Context(), slug, isStudioBundledArticle(slug), func(existing *StudioArticleRecord) (*StudioArticleRecord, error) {
		if err := checkArticlePrecondition(expected, existing); err != nil {
			return nil, err
		}
		before := articleContentFingerprint(existing)
		if existing != nil {
			prevStatus = existing.Status
		}
		if existing == nil {
			// A status change creates a row only as the overlay for an article the
			// Learn app bundles. For any other slug it used to create an empty
			// published "article" (title = slug, no body) in the public list.
			if !isStudioBundledArticle(slug) {
				return nil, errStudioNotFound
			}
			initial := status
			if initial == "" {
				initial = "published"
			}
			existing = &StudioArticleRecord{
				Slug:                slug,
				Title:               slug,
				Status:              initial,
				Category:            "Mental Model",
				Difficulty:          "Intermediate",
				ReadMinutes:         8,
				ActiveVersionNumber: 1,
				TagsJSON:            json.RawMessage("[]"),
				ArticleJSON:         json.RawMessage("{}"),
				CreatedAt:           now,
			}
		}
		if status != "" {
			existing.Status = status
		}
		if input.ReviewNotes != nil {
			existing.ReviewNotes = strings.TrimSpace(*input.ReviewNotes)
		}
		if input.IsStaged != nil {
			existing.IsStaged = *input.IsStaged
		}
		if input.StagedNote != nil {
			existing.StagedNote = strings.TrimSpace(*input.StagedNote)
		}
		applyArticleArchive(existing, input.IsArchived, now)
		if input.Featured != nil {
			existing.Featured = *input.Featured
		}
		if input.IsBookmarked != nil {
			existing.IsBookmarked = *input.IsBookmarked
		}
		if input.ActiveVersionNumber != nil && *input.ActiveVersionNumber >= 1 {
			if !articleHasVersion(existing, *input.ActiveVersionNumber) {
				return nil, studioInputError{"the active version is not a saved version of this article"}
			}
			existing.ActiveVersionNumber = *input.ActiveVersionNumber
			for _, v := range existing.Versions {
				if v.VersionNumber == *input.ActiveVersionNumber && len(v.ArticleJSON) > 2 {
					existing.ArticleJSON = cloneRawMessage(v.ArticleJSON)
					break
				}
			}
		}
		// The publish date moves only when the article goes live; toggling a
		// bookmark or the featured flag on a live article must not re-date it.
		if existing.Status == "published" && (prevStatus != "published" || existing.PublishedAt == nil) {
			existing.PublishedAt = &now
		}
		if before == "" || before != articleContentFingerprint(existing) || input.IsArchived == nil {
			existing.UpdatedAt = now
		}
		return existing, nil
	})
	if err != nil {
		writeStudioRecordError(w, "article", err)
		return
	}
	h.auditStudioArticleStatus(r, actor, slug, prevStatus, saved.Status)
	httputil.WriteJSON(w, http.StatusOK, articleWithVersionSummaries(saved))
}

// DELETE /api/admin/youtube/articles/{slug}
func (h *Handler) handleYouTubeStudioDeleteArticle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	slug := strings.TrimSpace(r.PathValue("slug"))
	if slug == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing article slug")
		return
	}
	expected, err := parseStudioExpectedUpdatedAt(r.URL.Query().Get("expectedUpdatedAt"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	removed := false
	var overlay *StudioArticleRecord
	// The delete and its tombstone land together: the disk seed skips a
	// tombstoned slug, so a restart no longer brings the article back.
	err = h.withStudioLock(r.Context(), "article:"+slug, func(q studioQuerier) error {
		if expected != nil {
			existing, err := h.findArticleRecordIn(r.Context(), q, slug)
			if err != nil {
				return err
			}
			if existing != nil {
				if err := checkArticlePrecondition(expected, existing); err != nil {
					return err
				}
			}
		}
		if q != nil {
			tag, err := q.Exec(r.Context(), `DELETE FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = $1`, slug)
			if err != nil {
				return err
			}
			removed = tag.RowsAffected() > 0
		} else {
			ensureMemStoreSeeded()
			globalYouTubeMemStore.mu.Lock()
			_, removed = globalYouTubeMemStore.articles[slug]
			delete(globalYouTubeMemStore.articles, slug)
			globalYouTubeMemStore.mu.Unlock()
		}
		if !isStudioBundledArticle(slug) {
			return tombstoneArticle(r.Context(), q, slug, time.Now().UTC())
		}
		// The Learn app ships a bundled article, so with no row it reads as
		// published again. Deleting it drops the studio copy and leaves a bare
		// unpublished status overlay that keeps it hidden.
		now := time.Now().UTC()
		overlay = &StudioArticleRecord{
			Slug:                slug,
			Title:               slug,
			Status:              "unpublished",
			Category:            "Mental Model",
			Difficulty:          "Intermediate",
			ReadMinutes:         8,
			ActiveVersionNumber: 1,
			TagsJSON:            json.RawMessage("[]"),
			ArticleJSON:         json.RawMessage("{}"),
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		if err := h.saveArticleRecordIn(r.Context(), q, overlay); err != nil {
			return err
		}
		return clearArticleTombstone(r.Context(), q, slug)
	})
	var conflict studioConflictError
	if errors.As(err, &conflict) {
		writeStudioRecordError(w, "article", err)
		return
	}
	if err != nil {
		slog.Error("admin: youtube studio delete failed", "record", "article", "error", err)
		httputil.WriteErr(w, http.StatusServiceUnavailable, "could not delete the article; try again")
		return
	}
	if removed {
		h.recordAudit(r.Context(), actor, r, auditEntry{
			Action: auditDelete, Resource: "studio_articles", RecordID: slug,
			Summary: "Deleted studio article " + slug,
		})
	}
	out := map[string]any{"deleted": slug}
	if overlay != nil {
		out["article"] = overlay
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

// publicStudioArticle is what an anonymous reader may see of a published
// article: the live text and its listing fields. Review and staging notes,
// bookmarks and every saved draft version stay in the admin studio.
type publicStudioArticle struct {
	Slug                string          `json:"slug"`
	Title               string          `json:"title"`
	Subtitle            string          `json:"subtitle"`
	Status              string          `json:"status"`
	Category            string          `json:"category"`
	Difficulty          string          `json:"difficulty"`
	Pattern             string          `json:"pattern"`
	ReadMinutes         int             `json:"readMinutes"`
	Featured            bool            `json:"featured"`
	Summary             string          `json:"summary"`
	Invariant           string          `json:"invariant"`
	ActiveVersionNumber int             `json:"activeVersionNumber"`
	TagsJSON            json.RawMessage `json:"tags"`
	ArticleJSON         json.RawMessage `json:"article"`
	PublishedAt         *time.Time      `json:"publishedAt,omitempty"`
	UpdatedAt           time.Time       `json:"updatedAt"`
}

func publicStudioArticleOf(a *StudioArticleRecord) publicStudioArticle {
	return publicStudioArticle{
		Slug:                a.Slug,
		Title:               a.Title,
		Subtitle:            a.Subtitle,
		Status:              a.Status,
		Category:            a.Category,
		Difficulty:          a.Difficulty,
		Pattern:             a.Pattern,
		ReadMinutes:         a.ReadMinutes,
		Featured:            a.Featured,
		Summary:             a.Summary,
		Invariant:           a.Invariant,
		ActiveVersionNumber: a.ActiveVersionNumber,
		TagsJSON:            a.TagsJSON,
		ArticleJSON:         withoutStudioOnlyKeys(a.ArticleJSON),
		PublishedAt:         a.PublishedAt,
		UpdatedAt:           a.UpdatedAt,
	}
}

// withoutStudioOnlyKeys drops the staging and archive mirrors the studio keeps
// in the article body (syncArticleJSONStaged), so a staging note never reaches
// a reader.
func withoutStudioOnlyKeys(raw json.RawMessage) json.RawMessage {
	var m map[string]any
	if len(raw) == 0 || json.Unmarshal(raw, &m) != nil {
		return raw
	}
	for _, key := range []string{"isStaged", "stagedNote", "isArchived", "archivedAt"} {
		delete(m, key)
	}
	b, err := json.Marshal(m)
	if err != nil {
		return raw
	}
	return b
}

// GET /api/articles/published
// Admin preview endpoint returning published studio articles and the status map so
// `/learn/articles/:slug` only renders published articles while hiding `review`
// and `unpublished` articles.
//
// statusBySlug carries only what a preview reader may know
// (studioStatusIsPublic): it hides a bundled or once-published article that is
// now in review or unpublished, without listing drafts that never went live.
func (h *Handler) handlePublicStudioArticles(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeStudioViewer(w, r) {
		return
	}
	all, err := h.getArticlesList(r.Context())
	if err != nil {
		writeStudioReadError(w, "articles", err)
		return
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"articles":     published,
		"statusBySlug": statusBySlug,
	})
}
