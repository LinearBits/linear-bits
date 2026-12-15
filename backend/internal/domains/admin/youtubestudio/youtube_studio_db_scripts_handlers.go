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

// POST /api/admin/youtube/scripts
func (h *Handler) handleYouTubeStudioCreateScript(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	var input struct {
		ID               string          `json:"id"`
		Title            string          `json:"title"`
		CategoryID       string          `json:"categoryId"`
		Series           string          `json:"series"`
		Pattern          string          `json:"pattern"`
		Difficulty       string          `json:"difficulty"`
		LeetcodeNumber   *int            `json:"leetcodeNumber"`
		ProductionStatus string          `json:"productionStatus"`
		IsStaged         bool            `json:"isStaged"`
		StagedNote       string          `json:"stagedNote"`
		KeyConcept       string          `json:"keyConcept"`
		ThumbnailIdea    string          `json:"thumbnailIdea"`
		YouTubeDesc      string          `json:"youtubeDesc"`
		Transcript       string          `json:"transcript"`
		Blocks           json.RawMessage `json:"blocks"`
		Chapters         json.RawMessage `json:"chapters"`
		VersionLabel     string          `json:"versionLabel"`
		Stage            string          `json:"stage"`
		Tags             []struct {
			Tag   string `json:"tag"`
			Color string `json:"color"`
		} `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid script payload")
		return
	}
	now := time.Now().UTC()
	id := strings.TrimSpace(input.ID)
	if id == "" {
		id = fmt.Sprintf("script-%d", now.UnixMilli())
	} else if !studioRecordID.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, studioRecordIDRule)
		return
	}
	title := strings.TrimSpace(input.Title)
	if title == "" {
		title = "Untitled Studio Script"
	}
	cat := strings.TrimSpace(input.CategoryID)
	if cat == "" {
		cat = "merged"
	}
	vLabel := strings.TrimSpace(input.VersionLabel)
	if vLabel == "" {
		vLabel = "v1 · Initial Script"
	}
	words := countSpokenWords(input.Transcript)
	estSec := estimateSecondsFromWords(words)
	verID := id + ":v1"
	ver := YouTubeScriptVersion{
		ID:             verID,
		ScriptID:       id,
		VersionNumber:  1,
		VersionLabel:   vLabel,
		Stage:          normalizeVersionStage(input.Stage),
		SourceScriptID: id,
		Title:          title,
		DurationLabel:  formatDurationLabel(estSec),
		EstSeconds:     estSec,
		SpokenWords:    words,
		Transcript:     input.Transcript,
		BlocksJSON:     normalizeJSONOrDefault(input.Blocks, "[]"),
		ChaptersJSON:   normalizeJSONOrDefault(input.Chapters, "[]"),
		Notes:          "Created in Studio Block Editor",
		CreatedAt:      now,
	}
	var tags []YouTubeScriptTag
	seenTags := make(map[string]bool, len(input.Tags))
	for _, t := range input.Tags {
		tagName := strings.TrimSpace(t.Tag)
		tagNorm := strings.ToLower(tagName)
		if tagNorm == "" || seenTags[tagNorm] {
			continue
		}
		seenTags[tagNorm] = true
		color := strings.TrimSpace(t.Color)
		if color == "" {
			color = "emerald"
		}
		tags = append(tags, YouTubeScriptTag{
			ID:        fmt.Sprintf("%s:tag:%s", id, tagNorm),
			ScriptID:  id,
			Tag:       tagName,
			Color:     color,
			CreatedAt: now,
		})
	}

	rec := &YouTubeScriptRecord{
		ID:                  id,
		Title:               title,
		CategoryID:          cat,
		Series:              strings.TrimSpace(input.Series),
		Pattern:             asString(input.Pattern, "General"),
		Difficulty:          asString(input.Difficulty, "Medium"),
		LeetcodeNumber:      input.LeetcodeNumber,
		ProductionStatus:    normalizeProductionStatus(input.ProductionStatus),
		ActiveVersionID:     verID,
		ActiveVersionNumber: 1,
		IsStaged:            input.IsStaged,
		StagedNote:          strings.TrimSpace(input.StagedNote),
		KeyConcept:          input.KeyConcept,
		ThumbnailIdea:       input.ThumbnailIdea,
		YouTubeDesc:         input.YouTubeDesc,
		VisualCuesJSON:      json.RawMessage("[]"),
		SlidesJSON:          json.RawMessage("[]"),
		ReviewJSON:          json.RawMessage("{}"),
		MetadataJSON:        json.RawMessage("{}"),
		Retakes:             []YouTubeScriptRetake{},
		Versions:            []YouTubeScriptVersion{ver},
		Tags:                tags,
		Bookmarks:           []YouTubeScriptBookmark{},
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	// A create never overwrites: posting an id that exists (a retried request,
	// a client id collision) used to replace that script, its versions, tags
	// and bookmarks with a fresh v1. The check and the write share the
	// script's lock; creating a deleted id on purpose lifts its tombstone.
	err := h.withStudioLock(r.Context(), "script:"+id, func(q studioQuerier) error {
		existing, err := h.findScriptRecordIn(r.Context(), q, id)
		if err != nil {
			return err
		}
		if existing != nil {
			return studioConflictError{"a script with this id already exists"}
		}
		if err := h.saveScriptRecordIn(r.Context(), q, rec); err != nil {
			return err
		}
		return clearScriptTombstone(r.Context(), q, id)
	})
	if err != nil {
		writeStudioRecordError(w, "script", err)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, rec)
}

// findScriptRecordIn returns the script, nil when it does not exist, or a
// studioReadError when it could not be read. A failed read used to come back
// as "no such script", and the update handler then rebuilt the script from an
// empty record and saved that over the real one.
func (h *Handler) findScriptRecordIn(ctx context.Context, q studioQuerier, id string) (*YouTubeScriptRecord, error) {
	if h.dbAvailable() {
		rec, err := loadScriptByID(ctx, q, id)
		if err == nil {
			return rec, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, studioReadError{err}
		}
		h.youtubeDBSeedMu.Lock()
		alreadySeeded := h.youtubeDBSeededRoot == youtubeStudioRootDir()
		h.youtubeDBSeedMu.Unlock()
		if !alreadySeeded {
			list, err := h.getScriptsList(ctx)
			if err != nil {
				return nil, studioReadError{err}
			}
			for _, s := range list {
				if s.ID == id {
					return s, nil
				}
			}
		}
		return nil, nil
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	if s, ok := globalYouTubeMemStore.scripts[id]; ok {
		return cloneScriptRecord(s), nil
	}
	return nil, nil
}

// mutateStudioScript is one save of one script as a unit: the read, change and
// write run under the script's lock, so two saves of the same script (the
// block editor and a retake mark, two tabs) can no longer interleave and drop
// the fields the other one changed. change gets nil for a missing script and
// returns the record to write, or an error (errStudioNotFound for a 404,
// studioConflictError for a 409). A save never brings back a deleted id: a
// stale tab's autosave used to rebuild the script from its partial payload and
// lift the tombstone. Only POST /scripts re-creates a deleted id.
func (h *Handler) mutateStudioScript(ctx context.Context, id string, change func(existing *YouTubeScriptRecord) (*YouTubeScriptRecord, error)) (*YouTubeScriptRecord, error) {
	var saved *YouTubeScriptRecord
	err := h.withStudioLock(ctx, "script:"+id, func(q studioQuerier) error {
		existing, err := h.findScriptRecordIn(ctx, q, id)
		if err != nil {
			return err
		}
		next, err := change(existing)
		if err != nil {
			return err
		}
		if existing == nil {
			deleted, err := scriptTombstonedIn(ctx, q, id)
			if err != nil {
				return err
			}
			if deleted {
				return studioConflictError{"this script was deleted; create it again instead of saving over it"}
			}
		}
		if err := h.saveScriptRecordIn(ctx, q, next); err != nil {
			return err
		}
		saved = next
		return nil
	})
	return saved, err
}

// PUT /api/admin/youtube/scripts/{id}
func (h *Handler) handleYouTubeStudioUpdateScript(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing script id")
		return
	}

	var input struct {
		Title               *string                `json:"title"`
		CategoryID          *string                `json:"categoryId"`
		Series              *string                `json:"series"`
		Pattern             *string                `json:"pattern"`
		Difficulty          *string                `json:"difficulty"`
		LeetcodeNumber      json.RawMessage        `json:"leetcodeNumber"`
		ProductionStatus    *string                `json:"productionStatus"`
		IsBookmarked        *bool                  `json:"isBookmarked"`
		IsPinned            *bool                  `json:"isPinned"`
		IsFeatured          *bool                  `json:"isFeatured"`
		IsStaged            *bool                  `json:"isStaged"`
		StagedNote          *string                `json:"stagedNote"`
		IsArchived          *bool                  `json:"isArchived"`
		KeyConcept          *string                `json:"keyConcept"`
		ThumbnailIdea       *string                `json:"thumbnailIdea"`
		YouTubeDesc         *string                `json:"youtubeDesc"`
		EstimatedMinutes    *int                   `json:"estimatedMinutes"`
		VisualCues          json.RawMessage        `json:"visualCues"`
		Slides              json.RawMessage        `json:"slides"`
		Review              json.RawMessage        `json:"review"`
		Retakes             *[]YouTubeScriptRetake `json:"retakes"`
		Transcript          *string                `json:"transcript"`
		Blocks              json.RawMessage        `json:"blocks"`
		Chapters            json.RawMessage        `json:"chapters"`
		CreateNewVersion    bool                   `json:"createNewVersion"`
		VersionLabel        string                 `json:"versionLabel"`
		Stage               string                 `json:"stage"`
		Notes               *string                `json:"notes"`
		ActiveVersionNumber *int                   `json:"activeVersionNumber"`
		ActiveVersionID     *string                `json:"activeVersionId"`
		Tags                *[]struct {
			Tag   string `json:"tag"`
			Color string `json:"color"`
		} `json:"tags"`
		ExpectedUpdatedAt string `json:"expectedUpdatedAt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid update payload")
		return
	}
	expected, err := parseStudioExpectedUpdatedAt(input.ExpectedUpdatedAt)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}

	now := time.Now().UTC()
	saved, err := h.mutateStudioScript(r.Context(), id, func(existing *YouTubeScriptRecord) (*YouTubeScriptRecord, error) {
		if err := checkScriptPrecondition(expected, existing); err != nil {
			return nil, err
		}
		// Every edit of a saved script names the copy it was made from, so a
		// tab holding an old copy is refused instead of overwriting newer work.
		if existing != nil && expected == nil {
			return nil, errStudioPreconditionRequired
		}
		before := scriptContentFingerprint(existing)
		if existing == nil {
			if !studioRecordID.MatchString(id) {
				return nil, studioInputError{studioRecordIDRule}
			}
			existing = &YouTubeScriptRecord{
				ID:                  id,
				Title:               asString(derefStr(input.Title), id),
				CategoryID:          asString(derefStr(input.CategoryID), "merged"),
				Pattern:             "General",
				Difficulty:          "Medium",
				ProductionStatus:    "ready",
				ActiveVersionNumber: 1,
				VisualCuesJSON:      json.RawMessage("[]"),
				SlidesJSON:          json.RawMessage("[]"),
				ReviewJSON:          json.RawMessage("{}"),
				MetadataJSON:        json.RawMessage("{}"),
				Retakes:             []YouTubeScriptRetake{},
				Versions:            []YouTubeScriptVersion{},
				Tags:                []YouTubeScriptTag{},
				Bookmarks:           []YouTubeScriptBookmark{},
				CreatedAt:           now,
			}
		}

		if input.Title != nil && strings.TrimSpace(*input.Title) != "" {
			existing.Title = strings.TrimSpace(*input.Title)
		}
		if input.CategoryID != nil && strings.TrimSpace(*input.CategoryID) != "" {
			existing.CategoryID = strings.TrimSpace(*input.CategoryID)
		}
		if input.Series != nil {
			existing.Series = strings.TrimSpace(*input.Series)
		}
		if input.Pattern != nil && strings.TrimSpace(*input.Pattern) != "" {
			existing.Pattern = strings.TrimSpace(*input.Pattern)
		}
		if input.Difficulty != nil && strings.TrimSpace(*input.Difficulty) != "" {
			existing.Difficulty = strings.TrimSpace(*input.Difficulty)
		}
		// An explicit null clears a wrong number; leaving the field out keeps it.
		if len(input.LeetcodeNumber) > 0 {
			if string(input.LeetcodeNumber) == "null" {
				existing.LeetcodeNumber = nil
			} else {
				var n int
				if err := json.Unmarshal(input.LeetcodeNumber, &n); err != nil {
					return nil, studioInputError{"leetcodeNumber must be a whole number or null"}
				}
				existing.LeetcodeNumber = &n
			}
		}
		if input.ProductionStatus != nil {
			existing.ProductionStatus = normalizeProductionStatus(*input.ProductionStatus)
		}
		if input.IsBookmarked != nil {
			existing.IsBookmarked = *input.IsBookmarked
		}
		if input.IsPinned != nil {
			existing.IsPinned = *input.IsPinned
		}
		if input.IsFeatured != nil {
			existing.IsFeatured = *input.IsFeatured
		}
		if input.IsStaged != nil {
			existing.IsStaged = *input.IsStaged
		}
		if input.StagedNote != nil {
			existing.StagedNote = strings.TrimSpace(*input.StagedNote)
		}
		if input.IsArchived != nil && *input.IsArchived != existing.IsArchived {
			existing.IsArchived = *input.IsArchived
			existing.ArchivedAt = ""
			if existing.IsArchived {
				existing.ArchivedAt = now.Format(time.RFC3339)
			}
		}
		// An archived script is never the Current story, whichever field asked.
		if existing.IsArchived {
			existing.IsStaged = false
		}
		if input.KeyConcept != nil {
			existing.KeyConcept = *input.KeyConcept
		}
		if input.ThumbnailIdea != nil {
			existing.ThumbnailIdea = *input.ThumbnailIdea
		}
		if input.YouTubeDesc != nil {
			existing.YouTubeDesc = *input.YouTubeDesc
		}
		if input.EstimatedMinutes != nil {
			existing.EstimatedMinutes = min(max(*input.EstimatedMinutes, 0), maxStudioEstimatedMinutes)
		}
		if len(input.VisualCues) > 0 {
			existing.VisualCuesJSON = normalizeJSONOrDefault(input.VisualCues, "[]")
		}
		if len(input.Slides) > 0 {
			existing.SlidesJSON = normalizeJSONOrDefault(input.Slides, "[]")
		}
		if len(input.Review) > 0 {
			existing.ReviewJSON = normalizeJSONOrDefault(input.Review, "{}")
		}
		if input.Retakes != nil {
			existing.Retakes = append([]YouTubeScriptRetake(nil), (*input.Retakes)...)
		}
		if err := setScriptActiveVersion(existing, input.ActiveVersionID, input.ActiveVersionNumber); err != nil {
			return nil, err
		}

		hasVersionMutation := input.Transcript != nil ||
			len(input.Blocks) > 0 ||
			len(input.Chapters) > 0 ||
			strings.TrimSpace(input.VersionLabel) != "" ||
			strings.TrimSpace(input.Stage) != "" ||
			input.Notes != nil

		if hasVersionMutation {
			if input.CreateNewVersion || len(existing.Versions) == 0 {
				txText := derefStr(input.Transcript)
				if input.Transcript == nil && len(existing.Versions) > 0 {
					txText = existing.Versions[len(existing.Versions)-1].Transcript
				}
				words := countSpokenWords(txText)
				estSec := estimateSecondsFromWords(words)
				nextNum := 1
				for _, v := range existing.Versions {
					if v.VersionNumber >= nextNum {
						nextNum = v.VersionNumber + 1
					}
				}
				vID := fmt.Sprintf("%s:v%d", existing.ID, nextNum)
				vLabel := strings.TrimSpace(input.VersionLabel)
				if vLabel == "" {
					vLabel = fmt.Sprintf("v%d · Studio Edit", nextNum)
				}
				stage := input.Stage
				if stage == "" {
					stage = "edited"
				}
				newVer := YouTubeScriptVersion{
					ID:             vID,
					ScriptID:       existing.ID,
					VersionNumber:  nextNum,
					VersionLabel:   vLabel,
					Stage:          normalizeVersionStage(stage),
					SourceScriptID: existing.ID,
					Title:          existing.Title,
					DurationLabel:  formatDurationLabel(estSec),
					EstSeconds:     estSec,
					SpokenWords:    words,
					Transcript:     txText,
					BlocksJSON:     normalizeJSONOrDefault(input.Blocks, "[]"),
					ChaptersJSON:   normalizeJSONOrDefault(input.Chapters, "[]"),
					Notes:          strings.TrimSpace(derefStr(input.Notes)),
					CreatedAt:      now,
				}
				existing.Versions = append(existing.Versions, newVer)
				existing.ActiveVersionID = vID
				existing.ActiveVersionNumber = nextNum
			} else {
				applyToVersion := func(v *YouTubeScriptVersion) {
					v.Title = existing.Title
					if input.Transcript != nil {
						txText := *input.Transcript
						words := countSpokenWords(txText)
						estSec := estimateSecondsFromWords(words)
						v.Transcript = txText
						v.SpokenWords = words
						v.EstSeconds = estSec
						v.DurationLabel = formatDurationLabel(estSec)
					}
					if len(input.Blocks) > 0 {
						v.BlocksJSON = normalizeJSONOrDefault(input.Blocks, "[]")
					}
					if len(input.Chapters) > 0 {
						v.ChaptersJSON = normalizeJSONOrDefault(input.Chapters, "[]")
					}
					if strings.TrimSpace(input.VersionLabel) != "" {
						v.VersionLabel = strings.TrimSpace(input.VersionLabel)
					}
					if strings.TrimSpace(input.Stage) != "" {
						v.Stage = normalizeVersionStage(input.Stage)
					}
					if input.Notes != nil {
						v.Notes = strings.TrimSpace(*input.Notes)
					}
				}
				updated := false
				for i := range existing.Versions {
					v := &existing.Versions[i]
					if v.ID == existing.ActiveVersionID || v.VersionNumber == existing.ActiveVersionNumber {
						applyToVersion(v)
						updated = true
						break
					}
				}
				if !updated && len(existing.Versions) > 0 {
					applyToVersion(&existing.Versions[len(existing.Versions)-1])
				}
			}
		}

		if input.Tags != nil {
			newTags := make([]YouTubeScriptTag, 0, len(*input.Tags))
			seen := make(map[string]bool, len(*input.Tags))
			for _, item := range *input.Tags {
				tName := strings.TrimSpace(item.Tag)
				if tName == "" || seen[strings.ToLower(tName)] {
					continue
				}
				seen[strings.ToLower(tName)] = true
				color := strings.TrimSpace(item.Color)
				if color == "" {
					color = "emerald"
				}
				newTags = append(newTags, YouTubeScriptTag{
					ID:        fmt.Sprintf("%s:tag:%s", existing.ID, strings.ToLower(tName)),
					ScriptID:  existing.ID,
					Tag:       tName,
					Color:     color,
					CreatedAt: now,
				})
			}
			existing.Tags = newTags
		}

		if before == "" || before != scriptContentFingerprint(existing) || input.IsArchived == nil {
			existing.UpdatedAt = now
		}
		return existing, nil
	})
	if err != nil {
		writeStudioEditError(w, "script", err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, saved)
}

// setScriptActiveVersion moves the active pointer to a saved version, named by
// id or else by number. A pointer to no version used to be stored as given,
// and the next transcript save then edited the last version instead of the
// one the editor showed.
func setScriptActiveVersion(rec *YouTubeScriptRecord, id *string, number *int) error {
	wantID := strings.TrimSpace(derefStr(id))
	wantNumber := 0
	if number != nil {
		wantNumber = *number
	}
	if wantID == "" && wantNumber < 1 {
		return nil
	}
	if len(rec.Versions) == 0 {
		return nil
	}
	for _, v := range rec.Versions {
		if (wantID != "" && v.ID == wantID) || (wantID == "" && v.VersionNumber == wantNumber) {
			rec.ActiveVersionID = v.ID
			rec.ActiveVersionNumber = v.VersionNumber
			return nil
		}
	}
	return studioInputError{"the active version is not a saved version of this script"}
}

func derefStr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// DELETE /api/admin/youtube/scripts/{id}
func (h *Handler) handleYouTubeStudioDeleteScript(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	actor, ok := h.youtubeTranscriptActor(w, r)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing script id")
		return
	}
	expected, err := parseStudioExpectedUpdatedAt(r.URL.Query().Get("expectedUpdatedAt"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	removed := false
	// The delete and its tombstone land together: the disk seed and the
	// editorial reconcile skip a tombstoned id, so a restart no longer brings
	// the script back.
	err = h.withStudioLock(r.Context(), "script:"+id, func(q studioQuerier) error {
		// A delete from a tab whose copy is older than the stored script would
		// throw away work it never saw. A script already gone is deleted.
		if expected != nil {
			existing, err := h.findScriptRecordIn(r.Context(), q, id)
			if err != nil {
				return err
			}
			if existing != nil {
				if err := checkScriptPrecondition(expected, existing); err != nil {
					return err
				}
			}
		}
		if q != nil {
			tag, err := q.Exec(r.Context(), `DELETE FROM public.youtube_scripts WHERE id = $1`, id)
			if err != nil {
				return err
			}
			removed = tag.RowsAffected() > 0
		} else {
			ensureMemStoreSeeded()
			globalYouTubeMemStore.mu.Lock()
			_, removed = globalYouTubeMemStore.scripts[id]
			delete(globalYouTubeMemStore.scripts, id)
			globalYouTubeMemStore.mu.Unlock()
		}
		return tombstoneScript(r.Context(), q, id, time.Now().UTC())
	})
	var conflict studioConflictError
	if errors.As(err, &conflict) {
		writeStudioRecordError(w, "script", err)
		return
	}
	if err != nil {
		slog.Error("admin: youtube studio delete failed", "record", "script", "error", err)
		httputil.WriteErr(w, http.StatusServiceUnavailable, "could not delete the script; try again")
		return
	}
	if removed {
		h.recordAudit(r.Context(), actor, r, auditEntry{
			Action: auditDelete, Resource: "youtube_scripts", RecordID: id,
			Summary: "Deleted studio script " + id,
		})
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"deleted": id})
}
