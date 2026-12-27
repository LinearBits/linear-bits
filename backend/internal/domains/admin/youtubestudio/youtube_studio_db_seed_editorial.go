package youtubestudio

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/textutil"
)

type youtubeEditorialScript struct {
	ID             string          `json:"id"`
	CategoryID     string          `json:"categoryId"`
	Title          string          `json:"title"`
	Series         string          `json:"series"`
	Pattern        string          `json:"pattern"`
	Difficulty     string          `json:"difficulty"`
	KeyConcept     string          `json:"keyConcept"`
	ThumbnailIdea  string          `json:"thumbnailIdea"`
	YouTubeDesc    string          `json:"youtubeDesc"`
	DurationLabel  string          `json:"durationLabel"`
	Transcript     string          `json:"transcript"`
	ChaptersJSON   json.RawMessage `json:"chapters"`
	BaselineDigest string          `json:"baselineDigest"`
}

var youtubeEditorialScriptsCache struct {
	mu      sync.Mutex
	path    string
	modTime time.Time
	size    int64
	scripts []youtubeEditorialScript
}

func loadYouTubeEditorialScripts() []youtubeEditorialScript {
	path := filepath.Join(youtubeStudioRootDir(), "data", "editorial-scripts.json")
	info, statErr := os.Stat(path)
	if statErr != nil {
		return nil
	}
	youtubeEditorialScriptsCache.mu.Lock()
	if youtubeEditorialScriptsCache.path == path &&
		youtubeEditorialScriptsCache.size == info.Size() &&
		youtubeEditorialScriptsCache.modTime.Equal(info.ModTime()) &&
		youtubeEditorialScriptsCache.scripts != nil {
		cached := make([]youtubeEditorialScript, len(youtubeEditorialScriptsCache.scripts))
		copy(cached, youtubeEditorialScriptsCache.scripts)
		youtubeEditorialScriptsCache.mu.Unlock()
		return cached
	}
	youtubeEditorialScriptsCache.mu.Unlock()

	data, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	var manifest struct {
		SchemaVersion int                      `json:"schemaVersion"`
		Scripts       []youtubeEditorialScript `json:"scripts"`
	}
	if err := json.Unmarshal(data, &manifest); err != nil || manifest.SchemaVersion != 1 {
		return nil
	}

	youtubeEditorialScriptsCache.mu.Lock()
	youtubeEditorialScriptsCache.path = path
	youtubeEditorialScriptsCache.size = info.Size()
	youtubeEditorialScriptsCache.modTime = info.ModTime()
	youtubeEditorialScriptsCache.scripts = make([]youtubeEditorialScript, len(manifest.Scripts))
	copy(youtubeEditorialScriptsCache.scripts, manifest.Scripts)
	youtubeEditorialScriptsCache.mu.Unlock()

	return manifest.Scripts
}

func youtubeEditorialBaselineDigest(rec *YouTubeScriptRecord, version YouTubeScriptVersion) string {
	fields := []string{rec.Title, rec.KeyConcept, rec.ThumbnailIdea, rec.YouTubeDesc, version.Transcript}
	sum := sha256.Sum256([]byte(strings.Join(fields, "\x00")))
	return hex.EncodeToString(sum[:])
}

// youtubeEditorialNotes marks a version the editorial manifest wrote.
const youtubeEditorialNotes = "Adapted from the saved conversation archive. First-person narration is reconstructed, not a verbatim user transcript; human editorial review is pending."

// youtubeEditorialDigest names one manifest draft. The reconcile records it in
// the script's metadata once applied, because an operator may then edit that
// version in place and no version would match the manifest text any more.
func youtubeEditorialDigest(item youtubeEditorialScript) string {
	sum := sha256.Sum256([]byte(item.Transcript))
	return hex.EncodeToString(sum[:])
}

func scriptEditorialDigest(rec *YouTubeScriptRecord) string {
	var meta struct {
		EditorialDigest string `json:"editorialDigest"`
	}
	_ = json.Unmarshal(rec.MetadataJSON, &meta)
	return meta.EditorialDigest
}

func withEditorialDigest(raw json.RawMessage, digest string) json.RawMessage {
	meta := make(map[string]any)
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &meta)
	}
	meta["editorialDigest"] = digest
	b, err := json.Marshal(meta)
	if err != nil {
		return raw
	}
	return b
}

func reconcileYouTubeEditorialScript(existing *YouTubeScriptRecord, item youtubeEditorialScript, now time.Time) (*YouTubeScriptRecord, bool) {
	if item.ID == "" || item.Title == "" || item.Transcript == "" || !json.Valid(item.ChaptersJSON) {
		return existing, false
	}
	digest := youtubeEditorialDigest(item)
	words := countSpokenWords(item.Transcript)
	seconds := estimateSecondsFromWords(words)
	version := YouTubeScriptVersion{
		ScriptID:       item.ID,
		Stage:          "edited",
		SourceScriptID: item.ID,
		Title:          item.Title,
		DurationLabel:  textutil.FirstNonEmpty(item.DurationLabel, formatDurationLabel(seconds)),
		EstSeconds:     seconds,
		SpokenWords:    words,
		Transcript:     item.Transcript,
		BlocksJSON:     json.RawMessage("[]"),
		ChaptersJSON:   item.ChaptersJSON,
		Notes:          youtubeEditorialNotes,
		CreatedAt:      now,
	}
	if existing == nil {
		version.ID = item.ID + ":v1"
		version.VersionNumber = 1
		version.VersionLabel = "v1 · Editorial Draft"
		version.Stage = "raw"
		rec := &YouTubeScriptRecord{
			ID:                  item.ID,
			Title:               item.Title,
			CategoryID:          item.CategoryID,
			Series:              item.Series,
			Pattern:             item.Pattern,
			Difficulty:          item.Difficulty,
			ProductionStatus:    "draft",
			ActiveVersionID:     version.ID,
			ActiveVersionNumber: 1,
			KeyConcept:          item.KeyConcept,
			ThumbnailIdea:       item.ThumbnailIdea,
			YouTubeDesc:         item.YouTubeDesc,
			VisualCuesJSON:      json.RawMessage("[]"),
			SlidesJSON:          json.RawMessage("[]"),
			ReviewJSON:          json.RawMessage("{}"),
			MetadataJSON:        withEditorialDigest(nil, digest),
			Versions:            []YouTubeScriptVersion{version},
			Tags:                []YouTubeScriptTag{{ID: item.ID + ":tag:" + item.CategoryID, ScriptID: item.ID, Tag: item.CategoryID, Color: "violet", CreatedAt: now}},
			Bookmarks:           []YouTubeScriptBookmark{},
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		archiveSeedScript(rec)
		return rec, true
	}
	if len(existing.Versions) == 0 {
		return existing, false
	}
	applied := scriptEditorialDigest(existing)
	if applied == digest {
		return existing, false
	}
	maxVersion := 0
	for _, previous := range existing.Versions {
		if previous.Transcript == item.Transcript {
			return existing, false
		}
		// A row reconciled before the digest was recorded: its editorial
		// version is there, edited in place since.
		if applied == "" && previous.Notes == youtubeEditorialNotes {
			return existing, false
		}
		if previous.VersionNumber > maxVersion {
			maxVersion = previous.VersionNumber
		}
	}
	version.VersionNumber = maxVersion + 1
	version.ID = fmt.Sprintf("%s:v%d", item.ID, version.VersionNumber)
	version.VersionLabel = fmt.Sprintf("v%d · Canonical Editorial Draft", version.VersionNumber)
	next := *existing
	next.Versions = append(append([]YouTubeScriptVersion(nil), existing.Versions...), version)
	next.MetadataJSON = withEditorialDigest(existing.MetadataJSON, digest)
	next.UpdatedAt = now
	if len(existing.Versions) == 1 && existing.Versions[0].VersionNumber == 1 &&
		existing.ActiveVersionID == existing.Versions[0].ID && existing.ActiveVersionNumber == 1 &&
		item.BaselineDigest != "" && youtubeEditorialBaselineDigest(existing, existing.Versions[0]) == item.BaselineDigest {
		next.ActiveVersionID = version.ID
		next.ActiveVersionNumber = version.VersionNumber
		next.Title = item.Title
		next.KeyConcept = item.KeyConcept
		next.ThumbnailIdea = item.ThumbnailIdea
		next.YouTubeDesc = item.YouTubeDesc
		next.ProductionStatus = "review"
	}
	return &next, true
}
