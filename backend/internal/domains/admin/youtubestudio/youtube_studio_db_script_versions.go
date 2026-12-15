package youtubestudio

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// POST /api/admin/youtube/scripts/{id}/versions
func (h *Handler) handleYouTubeStudioCreateVersion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var input struct {
		VersionLabel string          `json:"versionLabel"`
		Stage        string          `json:"stage"`
		Title        string          `json:"title"`
		Transcript   string          `json:"transcript"`
		Blocks       json.RawMessage `json:"blocks"`
		Chapters     json.RawMessage `json:"chapters"`
		Notes        string          `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid version payload")
		return
	}
	saved, err := h.mutateStudioScript(r.Context(), id, func(existing *YouTubeScriptRecord) (*YouTubeScriptRecord, error) {
		if existing == nil {
			return nil, errStudioNotFound
		}
		nextNum := 1
		for _, v := range existing.Versions {
			if v.VersionNumber >= nextNum {
				nextNum = v.VersionNumber + 1
			}
		}
		now := time.Now().UTC()
		vID := fmt.Sprintf("%s:v%d", existing.ID, nextNum)
		label := strings.TrimSpace(input.VersionLabel)
		if label == "" {
			label = fmt.Sprintf("v%d · Snapshot", nextNum)
		}
		title := strings.TrimSpace(input.Title)
		if title == "" {
			title = existing.Title
		}
		words := countSpokenWords(input.Transcript)
		estSec := estimateSecondsFromWords(words)
		existing.Versions = append(existing.Versions, YouTubeScriptVersion{
			ID:             vID,
			ScriptID:       existing.ID,
			VersionNumber:  nextNum,
			VersionLabel:   label,
			Stage:          normalizeVersionStage(input.Stage),
			SourceScriptID: existing.ID,
			Title:          title,
			DurationLabel:  formatDurationLabel(estSec),
			EstSeconds:     estSec,
			SpokenWords:    words,
			Transcript:     input.Transcript,
			BlocksJSON:     normalizeJSONOrDefault(input.Blocks, "[]"),
			ChaptersJSON:   normalizeJSONOrDefault(input.Chapters, "[]"),
			Notes:          input.Notes,
			CreatedAt:      now,
		})
		existing.ActiveVersionID = vID
		existing.ActiveVersionNumber = nextNum
		existing.UpdatedAt = now
		return existing, nil
	})
	if err != nil {
		writeStudioRecordError(w, "script", err)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, saved)
}

// PUT /api/admin/youtube/scripts/{id}/tags
func (h *Handler) handleYouTubeStudioUpdateTags(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var input struct {
		Tags []struct {
			Tag   string `json:"tag"`
			Color string `json:"color"`
		} `json:"tags"`
		ExpectedUpdatedAt string `json:"expectedUpdatedAt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid tags payload")
		return
	}
	expected, err := parseStudioExpectedUpdatedAt(input.ExpectedUpdatedAt)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	saved, err := h.mutateStudioScript(r.Context(), id, func(existing *YouTubeScriptRecord) (*YouTubeScriptRecord, error) {
		if existing == nil {
			return nil, errStudioNotFound
		}
		if err := checkScriptPrecondition(expected, existing); err != nil {
			return nil, err
		}
		now := time.Now().UTC()
		// Non-nil even when empty: writeScriptRecord leaves the stored tags
		// alone for a nil slice, so clearing every tag answered 200 and kept them.
		newTags := make([]YouTubeScriptTag, 0, len(input.Tags))
		seen := make(map[string]bool)
		for _, item := range input.Tags {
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
		existing.UpdatedAt = now
		return existing, nil
	})
	if err != nil {
		writeStudioRecordError(w, "script", err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, saved)
}

// POST /api/admin/youtube/scripts/{id}/bookmarks
func (h *Handler) handleYouTubeStudioAddBookmark(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var input struct {
		ID             string `json:"id"`
		VersionID      string `json:"versionId"`
		LineIndex      int    `json:"lineIndex"`
		BlockID        string `json:"blockId"`
		ChapterTitle   string `json:"chapterTitle"`
		TimestampLabel string `json:"timestampLabel"`
		Excerpt        string `json:"excerpt"`
		Note           string `json:"note"`
		Color          string `json:"color"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid bookmark payload")
		return
	}
	saved, err := h.mutateStudioScript(r.Context(), id, func(existing *YouTubeScriptRecord) (*YouTubeScriptRecord, error) {
		if existing == nil {
			return nil, errStudioNotFound
		}
		now := time.Now().UTC()
		bmID := strings.TrimSpace(input.ID)
		// A client-chosen id that is neither one of this script's bookmarks
		// nor in its namespace could name another script's bookmark; the
		// server mints one instead.
		if bmID != "" && !strings.HasPrefix(bmID, existing.ID+":") &&
			!slices.ContainsFunc(existing.Bookmarks, func(b YouTubeScriptBookmark) bool { return b.ID == bmID }) {
			bmID = ""
		}
		if bmID == "" {
			bmID = fmt.Sprintf("%s:bm:%d:%d", existing.ID, input.LineIndex, now.UnixMilli())
		}
		color := strings.TrimSpace(input.Color)
		if color == "" {
			color = "amber"
		}
		ts := strings.TrimSpace(input.TimestampLabel)
		if ts == "" {
			ts = "00:00"
		}
		verID := strings.TrimSpace(input.VersionID)
		if verID == "" {
			verID = existing.ActiveVersionID
		}
		bm := YouTubeScriptBookmark{
			ID:             bmID,
			ScriptID:       existing.ID,
			VersionID:      verID,
			LineIndex:      max(0, input.LineIndex),
			BlockID:        input.BlockID,
			ChapterTitle:   input.ChapterTitle,
			TimestampLabel: ts,
			Excerpt:        input.Excerpt,
			Note:           input.Note,
			Color:          color,
			CreatedAt:      now,
			UpdatedAt:      now,
		}

		replaced := false
		for i := range existing.Bookmarks {
			if existing.Bookmarks[i].ID == bmID || (existing.Bookmarks[i].VersionID == verID && existing.Bookmarks[i].LineIndex == bm.LineIndex) {
				bm.ID = existing.Bookmarks[i].ID
				bm.CreatedAt = existing.Bookmarks[i].CreatedAt
				existing.Bookmarks[i] = bm
				replaced = true
				break
			}
		}
		if !replaced {
			existing.Bookmarks = append(existing.Bookmarks, bm)
		}
		sort.SliceStable(existing.Bookmarks, func(i, j int) bool {
			return existing.Bookmarks[i].LineIndex < existing.Bookmarks[j].LineIndex
		})
		existing.UpdatedAt = now
		return existing, nil
	})
	if err != nil {
		writeStudioRecordError(w, "script", err)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, saved)
}

// DELETE /api/admin/youtube/scripts/{id}/bookmarks/{bookmarkId}
func (h *Handler) handleYouTubeStudioDeleteBookmark(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	bmID := strings.TrimSpace(r.PathValue("bookmarkId"))
	// The script write replaces its whole bookmark set, so dropping the
	// bookmark from the loaded record is the delete; both run under the lock.
	saved, err := h.mutateStudioScript(r.Context(), id, func(existing *YouTubeScriptRecord) (*YouTubeScriptRecord, error) {
		if existing == nil {
			return nil, errStudioNotFound
		}
		filtered := make([]YouTubeScriptBookmark, 0, len(existing.Bookmarks))
		for _, b := range existing.Bookmarks {
			if b.ID != bmID {
				filtered = append(filtered, b)
			}
		}
		existing.Bookmarks = filtered
		existing.UpdatedAt = time.Now().UTC()
		return existing, nil
	})
	if err != nil {
		writeStudioRecordError(w, "script", err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, saved)
}
