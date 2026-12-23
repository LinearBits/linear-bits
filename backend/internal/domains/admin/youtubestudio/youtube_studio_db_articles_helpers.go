package youtubestudio

import (
	"context"
	"encoding/json"
	"time"
)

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
