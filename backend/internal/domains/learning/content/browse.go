package content

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// browse_taxonomy.json is exported from web/src/content/taxonomy.data.ts
// and used only when no repository is available (offline/dev).
//
//go:embed browse_taxonomy.json
var browseTaxonomyJSON []byte

// BrowseCategorySource mirrors frontend taxonomy category sources.
type BrowseCategorySource struct {
	CourseID string   `json:"courseId"`
	TopicIDs []string `json:"topicIds,omitempty"`
}

// BrowseCategory is a browse taxonomy category.
type BrowseCategory struct {
	ID                 string                 `json:"id"`
	Title              string                 `json:"title"`
	Summary            string                 `json:"summary,omitempty"`
	Description        string                 `json:"description,omitempty"`
	Icon               string                 `json:"icon,omitempty"`
	SortOrder          int                    `json:"sortOrder"`
	ItemMode           string                 `json:"itemMode"`
	CurriculumContract string                 `json:"curriculumContract"`
	Sources            []BrowseCategorySource `json:"sources"`
	Archived           bool                   `json:"archived,omitempty"`
}

// BrowseTrack is a top-level browse track.
type BrowseTrack struct {
	ID          string   `json:"id"`
	Title       string   `json:"title"`
	Summary     string   `json:"summary"`
	Icon        string   `json:"icon"`
	SortOrder   int      `json:"sortOrder"`
	CategoryIDs []string `json:"categoryIds"`
}

// BrowseTaxonomy is the GET /api/content/browse payload.
type BrowseTaxonomy struct {
	Tracks     []BrowseTrack    `json:"tracks"`
	Categories []BrowseCategory `json:"categories"`
}

// BrowseTrackInput is the admin write payload for a track.
type BrowseTrackInput struct {
	ID          string   `json:"id"`
	Title       string   `json:"title"`
	Summary     *string  `json:"summary"`
	Icon        *string  `json:"icon"`
	SortOrder   *int     `json:"sortOrder"`
	CategoryIDs []string `json:"categoryIds"`
}

// BrowseCategoryInput is the admin write payload for a category.
type BrowseCategoryInput struct {
	ID                 string                 `json:"id"`
	Title              string                 `json:"title"`
	Summary            *string                `json:"summary"`
	Description        *string                `json:"description"`
	Icon               *string                `json:"icon"`
	SortOrder          *int                   `json:"sortOrder"`
	ItemMode           *string                `json:"itemMode"`
	CurriculumContract *string                `json:"curriculumContract"`
	Sources            []BrowseCategorySource `json:"sources"`
}

var (
	browseEmbedOnce sync.Once
	browseEmbedData BrowseTaxonomy
	browseEmbedErr  error
)

// cloneBrowseTaxonomy deep-copies the payload. slices.Clone keeps an empty
// non-nil slice non-nil: categoryIds and sources carry no omitempty, so the
// append-to-nil form turned a track with no categories (or a category with no
// sources) into JSON null instead of [].
func cloneBrowseTaxonomy(data BrowseTaxonomy) BrowseTaxonomy {
	cp := data
	cp.Tracks = slices.Clone(data.Tracks)
	for i := range cp.Tracks {
		cp.Tracks[i].CategoryIDs = slices.Clone(data.Tracks[i].CategoryIDs)
	}
	cp.Categories = slices.Clone(data.Categories)
	for i := range cp.Categories {
		cp.Categories[i].Sources = slices.Clone(data.Categories[i].Sources)
		for j := range cp.Categories[i].Sources {
			cp.Categories[i].Sources[j].TopicIDs = slices.Clone(data.Categories[i].Sources[j].TopicIDs)
		}
	}
	return cp
}

// ValidateEmbeddedBrowseTaxonomy verifies the bootstrap taxonomy before the
// service starts accepting traffic.
func ValidateEmbeddedBrowseTaxonomy() error {
	_, err := parseEmbeddedBrowseTaxonomy(browseTaxonomyJSON)
	return err
}

func parseEmbeddedBrowseTaxonomy(body []byte) (BrowseTaxonomy, error) {
	var data BrowseTaxonomy
	if err := json.Unmarshal(body, &data); err != nil {
		return BrowseTaxonomy{}, fmt.Errorf("parse embedded browse taxonomy: %w", err)
	}
	if err := validateEmbeddedBrowseTaxonomy(data); err != nil {
		return BrowseTaxonomy{}, err
	}
	return data, nil
}

func validateEmbeddedBrowseTaxonomy(data BrowseTaxonomy) error {
	if len(data.Tracks) == 0 {
		return errors.New("embedded browse taxonomy has no tracks")
	}
	if len(data.Categories) == 0 {
		return errors.New("embedded browse taxonomy has no categories")
	}

	categoryIDs := make(map[string]struct{}, len(data.Categories))
	for i := range data.Categories {
		category := data.Categories[i]
		id := strings.TrimSpace(category.ID)
		if id == "" {
			return fmt.Errorf("embedded browse category %d has a blank id", i)
		}
		if _, exists := categoryIDs[id]; exists {
			return fmt.Errorf("embedded browse taxonomy has duplicate category id %q", id)
		}
		categoryIDs[id] = struct{}{}
		seenCourseIDs := make(map[string]struct{}, len(category.Sources))
		for _, source := range category.Sources {
			courseID := strings.TrimSpace(source.CourseID)
			if courseID == "" {
				return fmt.Errorf("embedded browse category %q has a blank course id", id)
			}
			if _, exists := seenCourseIDs[courseID]; exists {
				return fmt.Errorf("embedded browse category %q repeats course id %q", id, courseID)
			}
			seenCourseIDs[courseID] = struct{}{}
		}
	}

	trackIDs := make(map[string]struct{}, len(data.Tracks))
	for i := range data.Tracks {
		track := data.Tracks[i]
		id := strings.TrimSpace(track.ID)
		if id == "" {
			return fmt.Errorf("embedded browse track %d has a blank id", i)
		}
		if _, exists := trackIDs[id]; exists {
			return fmt.Errorf("embedded browse taxonomy has duplicate track id %q", id)
		}
		trackIDs[id] = struct{}{}

		seenCategoryIDs := make(map[string]struct{}, len(track.CategoryIDs))
		for _, rawCategoryID := range track.CategoryIDs {
			categoryID := strings.TrimSpace(rawCategoryID)
			if categoryID == "" {
				return fmt.Errorf("embedded browse track %q references a blank category id", id)
			}
			if _, exists := seenCategoryIDs[categoryID]; exists {
				return fmt.Errorf("embedded browse track %q repeats category id %q", id, categoryID)
			}
			seenCategoryIDs[categoryID] = struct{}{}
			if _, exists := categoryIDs[categoryID]; !exists {
				return fmt.Errorf("embedded browse track %q references unknown category id %q", id, categoryID)
			}
		}
	}
	for _, category := range data.Categories {
		if category.ItemMode != "problems" && category.ItemMode != "curriculum" {
			return fmt.Errorf("embedded browse category %q has invalid item mode %q", category.ID, category.ItemMode)
		}
		if category.CurriculumContract != "teach-practice-assess" && category.CurriculumContract != "lesson-only" {
			return fmt.Errorf("embedded browse category %q has invalid curriculum contract %q", category.ID, category.CurriculumContract)
		}
	}
	return nil
}

func loadEmbeddedBrowseTaxonomy() (BrowseTaxonomy, error) {
	browseEmbedOnce.Do(func() {
		browseEmbedData, browseEmbedErr = parseEmbeddedBrowseTaxonomy(browseTaxonomyJSON)
	})
	return browseEmbedData, browseEmbedErr
}

func setBrowseNoStore(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
}

func (h *Handler) loadPublicBrowse(ctx context.Context) (BrowseTaxonomy, error) {
	if h.repo != nil {
		load := func(ctx context.Context) (any, error) {
			data, err := h.repo.BrowseTaxonomy(ctx)
			if err != nil {
				return nil, err
			}
			if data == nil {
				data = &BrowseTaxonomy{}
			}
			if data.Tracks == nil {
				data.Tracks = []BrowseTrack{}
			}
			if data.Categories == nil {
				data.Categories = []BrowseCategory{}
			}
			pruneUnlistedTrackCategories(data)
			return cloneBrowseTaxonomy(*data), nil
		}
		var (
			loaded any
			err    error
		)
		if h.cache != nil {
			loaded, err = joinPublicLoad(ctx, &h.cache.browseLoads, "public", load)
		} else {
			loaded, err = load(ctx)
		}
		if err != nil {
			return BrowseTaxonomy{}, err
		}
		return loaded.(BrowseTaxonomy), nil
	}
	data, err := loadEmbeddedBrowseTaxonomy()
	if err != nil {
		return BrowseTaxonomy{}, err
	}
	return cloneBrowseTaxonomy(data), nil
}

// pruneUnlistedTrackCategories drops track references to categories the
// payload does not carry. Track memberships survive a category archive, so the
// public payload otherwise named archived categories it never listed.
func pruneUnlistedTrackCategories(data *BrowseTaxonomy) {
	listed := make(map[string]struct{}, len(data.Categories))
	for _, category := range data.Categories {
		listed[category.ID] = struct{}{}
	}
	for i := range data.Tracks {
		ids := data.Tracks[i].CategoryIDs
		kept := make([]string, 0, len(ids))
		for _, id := range ids {
			if _, ok := listed[id]; ok {
				kept = append(kept, id)
			}
		}
		data.Tracks[i].CategoryIDs = kept
	}
}

func (h *Handler) handleContentBrowse(w http.ResponseWriter, r *http.Request) {
	data, err := h.loadPublicBrowse(r.Context())
	if err != nil {
		if requestWasCanceled(r, err) {
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "browse taxonomy unavailable")
		return
	}
	setBrowseNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, data)
}

func requestWasCanceled(r *http.Request, err error) bool {
	return httputil.IsRequestCanceled(r, err)
}

func (h *Handler) handleAdminBrowse(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	if h.repo == nil {
		httputil.WriteErr(w, http.StatusInternalServerError, "store unavailable")
		return
	}
	data, err := h.repo.AdminBrowseTaxonomy(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "browse taxonomy unavailable")
		return
	}
	if data == nil {
		data = &BrowseTaxonomy{Tracks: []BrowseTrack{}, Categories: []BrowseCategory{}}
	}
	setBrowseNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, data)
}
