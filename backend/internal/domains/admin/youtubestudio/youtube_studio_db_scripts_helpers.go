package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

type studioScriptTagInput struct {
	Tag   string `json:"tag"`
	Color string `json:"color"`
}

type studioCreateScriptInput struct {
	ID               string                 `json:"id"`
	Title            string                 `json:"title"`
	CategoryID       string                 `json:"categoryId"`
	Series           string                 `json:"series"`
	Pattern          string                 `json:"pattern"`
	Difficulty       string                 `json:"difficulty"`
	LeetcodeNumber   *int                   `json:"leetcodeNumber"`
	ProductionStatus string                 `json:"productionStatus"`
	IsStaged         bool                   `json:"isStaged"`
	StagedNote       string                 `json:"stagedNote"`
	KeyConcept       string                 `json:"keyConcept"`
	ThumbnailIdea    string                 `json:"thumbnailIdea"`
	YouTubeDesc      string                 `json:"youtubeDesc"`
	Transcript       string                 `json:"transcript"`
	Blocks           json.RawMessage        `json:"blocks"`
	Chapters         json.RawMessage        `json:"chapters"`
	VersionLabel     string                 `json:"versionLabel"`
	Stage            string                 `json:"stage"`
	Tags             []studioScriptTagInput `json:"tags"`
}

func buildStudioScriptTags(scriptID string, raw []studioScriptTagInput, now time.Time) []YouTubeScriptTag {
	var tags []YouTubeScriptTag
	seenTags := make(map[string]bool, len(raw))
	for _, t := range raw {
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
			ID:        fmt.Sprintf("%s:tag:%s", scriptID, tagNorm),
			ScriptID:  scriptID,
			Tag:       tagName,
			Color:     color,
			CreatedAt: now,
		})
	}
	return tags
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

const studioTooLargeMessage = "this is too large to save; shorten it or remove embedded images and try again"

// writeStudioDecodeError answers 413 for a body over the limit, which the
// writer can fix, and 400 with invalidMsg for anything else.
func writeStudioDecodeError(w http.ResponseWriter, err error, invalidMsg string) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, studioTooLargeMessage)
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, invalidMsg)
}

// activeScriptVersion is the version an edit starts from: the active one, or
// the newest when the active pointer names none.
func activeScriptVersion(rec *YouTubeScriptRecord) *YouTubeScriptVersion {
	if len(rec.Versions) == 0 {
		return nil
	}
	for i := range rec.Versions {
		if rec.Versions[i].ID == rec.ActiveVersionID {
			return &rec.Versions[i]
		}
	}
	for i := range rec.Versions {
		if rec.Versions[i].VersionNumber == rec.ActiveVersionNumber {
			return &rec.Versions[i]
		}
	}
	return &rec.Versions[len(rec.Versions)-1]
}

const leetcodeNumberRule = "leetcodeNumber must be a whole number from 0 to 100000, or null"

// validLeetcodeNumber keeps the number inside its integer column.
func validLeetcodeNumber(n int) bool { return n >= 0 && n <= 100_000 }

func derefStr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
