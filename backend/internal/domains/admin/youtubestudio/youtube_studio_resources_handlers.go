package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) handleYouTubeStudioSeedResources(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	items, err := decodeResourceSeed(r)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.dbAvailable() {
		list, seededAt, applied, dbErr := h.seedResourcesDB(r.Context(), items)
		if dbErr != nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "could not save the library")
			return
		}
		if applied {
			h.recordAudit(r.Context(), actor, r, auditEntry{
				Action: auditCreate, Resource: "youtube_studio_resources",
				Summary: "Seeded the studio resource library with " + strconv.Itoa(len(items)) + " links",
			})
		}
		writeResourceLibrary(w, list, seededAt, "database")
		return
	}
	list, seededAt := seedResourcesMem(items)
	writeResourceLibrary(w, list, seededAt, "memory")
}

// upsertResourceMem stores a link. On update, sortOrder nil keeps the stored
// order, archived nil keeps the stored archive state and archived true keeps
// the first archive time.
func upsertResourceMem(rec *YouTubeResourceRecord, creating bool, sortOrder *int, archived *bool) (*YouTubeResourceRecord, error) {
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	if globalYouTubeMemStore.resources == nil {
		globalYouTubeMemStore.resources = map[string]*YouTubeResourceRecord{}
	}
	if creating {
		if rec.ID == "" {
			rec.ID = newResourceID(rec.Name)
		}
		for {
			if _, exists := globalYouTubeMemStore.resources[rec.ID]; !exists {
				break
			}
			rec.ID = newResourceID(rec.Name)
		}
		if globalYouTubeMemStore.resourcesSeededAt == nil {
			now := time.Now().UTC()
			globalYouTubeMemStore.resourcesSeededAt = &now
		}
	} else if existing, exists := globalYouTubeMemStore.resources[rec.ID]; !exists {
		return nil, errors.New("missing")
	} else {
		if sortOrder == nil {
			rec.SortOrder = existing.SortOrder
		}
		if existing.ArchivedAt != nil && (archived == nil || *archived) {
			at := *existing.ArchivedAt
			rec.ArchivedAt = &at
		}
		if sameResourceContent(existing, rec) {
			rec.UpdatedAt = existing.UpdatedAt
		}
	}
	globalYouTubeMemStore.resources[rec.ID] = cloneResource(rec)
	return cloneResource(rec), nil
}

// sameResourceContent reports whether two records differ only in their archive
// state and timestamps.
func sameResourceContent(a, b *YouTubeResourceRecord) bool {
	sourceOf := func(r *YouTubeResourceRecord) [2]string {
		if r.Source == nil {
			return [2]string{}
		}
		return [2]string{r.Source.URL, r.Source.Forge}
	}
	return a.Name == b.Name && a.URL == b.URL && a.Lane == b.Lane && a.Summary == b.Summary &&
		a.License == b.License && a.SortOrder == b.SortOrder && sourceOf(a) == sourceOf(b)
}

func (h *Handler) insertResourceDB(ctx context.Context, rec *YouTubeResourceRecord) (*YouTubeResourceRecord, error) {
	if rec.ID == "" {
		rec.ID = newResourceID(rec.Name)
	}
	sourceURL, sourceForge := "", ""
	if rec.Source != nil {
		sourceURL = rec.Source.URL
		sourceForge = rec.Source.Forge
	}
	for attempt := 0; attempt < 3; attempt++ {
		_, err := h.db.Pool().Exec(ctx, `
			INSERT INTO public.youtube_studio_resources (
				id, name, url, lane, summary, license_note, source_url, source_forge, sort_order, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		`, rec.ID, rec.Name, rec.URL, rec.Lane, rec.Summary, rec.License, sourceURL, sourceForge, rec.SortOrder, rec.UpdatedAt)
		if err == nil {
			return cloneResource(rec), nil
		}
		if strings.Contains(err.Error(), "duplicate key") {
			rec.ID = newResourceID(rec.Name)
			continue
		}
		return nil, err
	}
	return nil, errors.New("could not save the link")
}

func (h *Handler) updateResourceDB(ctx context.Context, rec *YouTubeResourceRecord, sortOrder *int, archived *bool) (*YouTubeResourceRecord, error) {
	sourceURL, sourceForge := "", ""
	if rec.Source != nil {
		sourceURL = rec.Source.URL
		sourceForge = rec.Source.Forge
	}
	// sortOrder NULL keeps the stored order. archived NULL keeps the stored
	// archive state; true keeps the first archive time; false restores the
	// link. updated_at moves only when the link itself changed, so an archive
	// or restore never re-dates it.
	err := h.db.Pool().QueryRow(ctx, `
		UPDATE public.youtube_studio_resources
		SET name = $2, url = $3, lane = $4, summary = $5, license_note = $6,
		    source_url = $7, source_forge = $8, sort_order = COALESCE($9::int, sort_order),
		    updated_at = CASE
		        WHEN (name, url, lane, summary, license_note, source_url, source_forge, sort_order)
		             IS NOT DISTINCT FROM ($2, $3, $4, $5, $6, $7, $8, COALESCE($9::int, sort_order)) THEN updated_at
		        ELSE $10
		    END,
		    archived_at = CASE
		        WHEN $11::boolean IS NULL THEN archived_at
		        WHEN $11::boolean THEN COALESCE(archived_at, $10)
		        ELSE NULL
		    END
		WHERE id = $1
		RETURNING sort_order, archived_at, updated_at
	`, rec.ID, rec.Name, rec.URL, rec.Lane, rec.Summary, rec.License, sourceURL, sourceForge, sortOrder, rec.UpdatedAt, archived).Scan(&rec.SortOrder, &rec.ArchivedAt, &rec.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errors.New("missing")
	}
	if err != nil {
		return nil, err
	}
	return cloneResource(rec), nil
}

func nextResourceSortMem() int {
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	maxOrder := 0
	for _, rec := range globalYouTubeMemStore.resources {
		if rec.SortOrder >= maxOrder {
			maxOrder = rec.SortOrder + 1
		}
	}
	return maxOrder
}

func (h *Handler) nextResourceSort(ctx context.Context) int {
	if h.dbAvailable() {
		var maxOrder int
		err := h.db.Pool().QueryRow(ctx, `SELECT COALESCE(MAX(sort_order) + 1, 0) FROM public.youtube_studio_resources`).Scan(&maxOrder)
		if err == nil {
			return maxOrder
		}
	}
	return nextResourceSortMem()
}

func (h *Handler) handleYouTubeStudioCreateResource(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	var input resourceWrite
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid link")
		return
	}
	input.ID = ""
	rec, _, err := validateResourceWrite(input, false)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if input.SortOrder == nil {
		rec.SortOrder = h.nextResourceSort(r.Context())
	}
	var saved *YouTubeResourceRecord
	persisted := "memory"
	if h.dbAvailable() {
		saved, err = h.insertResourceDB(r.Context(), rec)
		persisted = "database"
	} else {
		saved, err = upsertResourceMem(rec, true, nil, nil)
	}
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "could not save the link")
		return
	}
	if persisted == "database" {
		h.recordAudit(r.Context(), actor, r, auditEntry{
			Action: auditCreate, Resource: "youtube_studio_resources", RecordID: saved.ID,
			Summary: "Added studio resource link " + saved.ID,
		})
	}
	httputil.WriteJSON(w, http.StatusOK, studioResourceResponse{Resource: saved, Persisted: persisted})
}

func (h *Handler) handleYouTubeStudioUpdateResource(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	var input resourceWrite
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid link")
		return
	}
	input.ID = r.PathValue("id")
	rec, _, err := validateResourceWrite(input, true)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if input.Archived != nil && *input.Archived {
		at := rec.UpdatedAt
		rec.ArchivedAt = &at
	}
	var saved *YouTubeResourceRecord
	persisted := "memory"
	if h.dbAvailable() {
		saved, err = h.updateResourceDB(r.Context(), rec, input.SortOrder, input.Archived)
		persisted = "database"
	} else {
		saved, err = upsertResourceMem(rec, false, input.SortOrder, input.Archived)
	}
	if err != nil && err.Error() == "missing" {
		httputil.WriteErr(w, http.StatusNotFound, "link not found")
		return
	}
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "could not save the link")
		return
	}
	if persisted == "database" {
		h.recordAudit(r.Context(), actor, r, auditEntry{
			Action: auditUpdate, Resource: "youtube_studio_resources", RecordID: saved.ID,
			Summary: "Edited studio resource link " + saved.ID,
		})
	}
	httputil.WriteJSON(w, http.StatusOK, studioResourceResponse{Resource: saved, Persisted: persisted})
}

func deleteResourceMem(id string) bool {
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	if _, ok := globalYouTubeMemStore.resources[id]; !ok {
		return false
	}
	delete(globalYouTubeMemStore.resources, id)
	return true
}

func (h *Handler) handleYouTubeStudioDeleteResource(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeStudioActor(w, r)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !resourceIDPattern.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "resource id is invalid")
		return
	}
	if h.dbAvailable() {
		tag, err := h.db.Pool().Exec(r.Context(), `DELETE FROM public.youtube_studio_resources WHERE id = $1`, id)
		if err != nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "could not remove the link")
			return
		}
		if tag.RowsAffected() == 0 {
			httputil.WriteErr(w, http.StatusNotFound, "link not found")
			return
		}
		h.recordAudit(r.Context(), actor, r, auditEntry{
			Action: auditDelete, Resource: "youtube_studio_resources", RecordID: id,
			Summary: "Removed studio resource link " + id,
		})
		httputil.WriteJSON(w, http.StatusOK, studioResourceDeletedResponse{Deleted: id, Persisted: "database"})
		return
	}
	if !deleteResourceMem(id) {
		httputil.WriteErr(w, http.StatusNotFound, "link not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, studioResourceDeletedResponse{Deleted: id, Persisted: "memory"})
}
