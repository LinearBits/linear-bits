package youtubestudio

import (
	"encoding/json"
	"strings"
	"time"
)

// YouTubeScriptTag represents a color-coded tag attached to a script.
type YouTubeScriptTag struct {
	ID        string    `json:"id"`
	ScriptID  string    `json:"scriptId"`
	Tag       string    `json:"tag"`
	Color     string    `json:"color"`
	CreatedAt time.Time `json:"createdAt"`
}

// YouTubeScriptBookmark represents a line/block-level bookmark with a note inside a script.
type YouTubeScriptBookmark struct {
	ID             string    `json:"id"`
	ScriptID       string    `json:"scriptId"`
	VersionID      string    `json:"versionId"`
	LineIndex      int       `json:"lineIndex"`
	BlockID        string    `json:"blockId"`
	ChapterTitle   string    `json:"chapterTitle"`
	TimestampLabel string    `json:"timestampLabel"`
	Excerpt        string    `json:"excerpt"`
	Note           string    `json:"note"`
	Color          string    `json:"color"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

// YouTubeScriptVersion represents one version snapshot of a YouTube script transcript.
type YouTubeScriptVersion struct {
	ID             string          `json:"id"`
	ScriptID       string          `json:"scriptId"`
	VersionNumber  int             `json:"versionNumber"`
	VersionLabel   string          `json:"versionLabel"`
	Stage          string          `json:"stage"`
	SourceScriptID string          `json:"sourceScriptId"`
	Title          string          `json:"title"`
	DurationLabel  string          `json:"durationLabel"`
	EstSeconds     int             `json:"estSeconds"`
	SpokenWords    int             `json:"spokenWords"`
	Transcript     string          `json:"transcript"`
	BlocksJSON     json.RawMessage `json:"blocks"`
	ChaptersJSON   json.RawMessage `json:"chapters"`
	Notes          string          `json:"notes"`
	CreatedAt      time.Time       `json:"createdAt"`
}

// YouTubeScriptRetake represents a teleprompter retake marker logged against a script line.
type YouTubeScriptRetake struct {
	ID        string `json:"id,omitempty"`
	Time      string `json:"time"`
	LineIndex int    `json:"lineIndex"`
	Text      string `json:"text"`
	VersionID string `json:"versionId,omitempty"`
}

// YouTubeScriptRecord represents a unified YouTube script with multi-version history, tags, and bookmarks.
type YouTubeScriptRecord struct {
	ID                  string                  `json:"id"`
	Title               string                  `json:"title"`
	CategoryID          string                  `json:"categoryId"`
	Series              string                  `json:"series"`
	Pattern             string                  `json:"pattern"`
	Difficulty          string                  `json:"difficulty"`
	LeetcodeNumber      *int                    `json:"leetcodeNumber,omitempty"`
	ProductionStatus    string                  `json:"productionStatus"`
	ActiveVersionID     string                  `json:"activeVersionId"`
	ActiveVersionNumber int                     `json:"activeVersionNumber"`
	IsBookmarked        bool                    `json:"isBookmarked"`
	IsPinned            bool                    `json:"isPinned"`
	IsFeatured          bool                    `json:"isFeatured"`
	IsStaged            bool                    `json:"isStaged"`
	StagedNote          string                  `json:"stagedNote,omitempty"`
	IsArchived          bool                    `json:"isArchived"`
	ArchivedAt          string                  `json:"archivedAt,omitempty"`
	KeyConcept          string                  `json:"keyConcept"`
	ThumbnailIdea       string                  `json:"thumbnailIdea"`
	YouTubeDesc         string                  `json:"youtubeDesc"`
	EstimatedMinutes    int                     `json:"estimatedMinutes,omitempty"`
	VisualCuesJSON      json.RawMessage         `json:"visualCues"`
	SlidesJSON          json.RawMessage         `json:"slides"`
	ReviewJSON          json.RawMessage         `json:"review"`
	MetadataJSON        json.RawMessage         `json:"metadata"`
	Retakes             []YouTubeScriptRetake   `json:"retakes"`
	Versions            []YouTubeScriptVersion  `json:"versions"`
	Tags                []YouTubeScriptTag      `json:"tags"`
	Bookmarks           []YouTubeScriptBookmark `json:"bookmarks"`
	CreatedAt           time.Time               `json:"createdAt"`
	UpdatedAt           time.Time               `json:"updatedAt"`
}

// StudioArticleVersion represents a version snapshot of an article in Articles Studio.
type StudioArticleVersion struct {
	ID            string          `json:"id"`
	ArticleSlug   string          `json:"articleSlug"`
	VersionNumber int             `json:"versionNumber"`
	VersionLabel  string          `json:"versionLabel"`
	Status        string          `json:"status"`
	Title         string          `json:"title"`
	ArticleJSON   json.RawMessage `json:"article,omitempty"`
	Notes         string          `json:"notes"`
	CreatedAt     time.Time       `json:"createdAt"`
}

// StudioArticleRecord represents an article managed inside Linear YouTube & Articles Studio.
type StudioArticleRecord struct {
	Slug                string                 `json:"slug"`
	Title               string                 `json:"title"`
	Subtitle            string                 `json:"subtitle"`
	Status              string                 `json:"status"`
	Category            string                 `json:"category"`
	Difficulty          string                 `json:"difficulty"`
	Pattern             string                 `json:"pattern"`
	ReadMinutes         int                    `json:"readMinutes"`
	Featured            bool                   `json:"featured"`
	IsBookmarked        bool                   `json:"isBookmarked"`
	IsStaged            bool                   `json:"isStaged"`
	StagedNote          string                 `json:"stagedNote,omitempty"`
	IsArchived          bool                   `json:"isArchived"`
	ArchivedAt          string                 `json:"archivedAt,omitempty"`
	Summary             string                 `json:"summary"`
	Invariant           string                 `json:"invariant"`
	ActiveVersionNumber int                    `json:"activeVersionNumber"`
	TagsJSON            json.RawMessage        `json:"tags"`
	ArticleJSON         json.RawMessage        `json:"article"`
	ReviewNotes         string                 `json:"reviewNotes"`
	PublishedAt         *time.Time             `json:"publishedAt,omitempty"`
	Versions            []StudioArticleVersion `json:"versions"`
	CreatedAt           time.Time              `json:"createdAt"`
	UpdatedAt           time.Time              `json:"updatedAt"`
}

// YouTubeStudioPreferences stores per-admin AI and Teleprompter configuration in PostgreSQL.
type YouTubeStudioPreferences struct {
	ProfileID            string          `json:"profileId"`
	AIProvider           string          `json:"aiProvider"`
	AIModel              string          `json:"aiModel"`
	AIAPIKey             string          `json:"-"`
	TeleprompterSettings json.RawMessage `json:"teleprompterSettings,omitempty"`
	UpdatedAt            time.Time       `json:"updatedAt"`
}

func syncScriptMetadataStaged(rec *YouTubeScriptRecord) {
	if rec == nil {
		return
	}
	meta := make(map[string]any)
	if len(rec.MetadataJSON) > 0 {
		_ = json.Unmarshal(rec.MetadataJSON, &meta)
	}
	if rec.IsStaged {
		meta["isStaged"] = true
	} else {
		delete(meta, "isStaged")
	}
	if strings.TrimSpace(rec.StagedNote) != "" {
		meta["stagedNote"] = strings.TrimSpace(rec.StagedNote)
	} else {
		delete(meta, "stagedNote")
	}
	if rec.IsArchived {
		meta["isArchived"] = true
		meta["archivedAt"] = rec.ArchivedAt
	} else {
		delete(meta, "isArchived")
		delete(meta, "archivedAt")
	}
	if len(rec.Retakes) > 0 {
		meta["retakes"] = rec.Retakes
	} else {
		delete(meta, "retakes")
	}
	if rec.EstimatedMinutes > 0 {
		meta["estimatedMinutes"] = rec.EstimatedMinutes
	} else {
		delete(meta, "estimatedMinutes")
	}
	if b, err := json.Marshal(meta); err == nil {
		rec.MetadataJSON = b
	}
}

func hydrateScriptMetadataStaged(rec *YouTubeScriptRecord) {
	if rec == nil {
		return
	}
	if rec.Retakes == nil {
		rec.Retakes = []YouTubeScriptRetake{}
	}
	if len(rec.MetadataJSON) == 0 {
		return
	}
	var meta map[string]any
	if err := json.Unmarshal(rec.MetadataJSON, &meta); err != nil {
		return
	}
	if staged, ok := meta["isStaged"].(bool); ok {
		rec.IsStaged = staged
	}
	if note, ok := meta["stagedNote"].(string); ok {
		rec.StagedNote = strings.TrimSpace(note)
	}
	if archived, ok := meta["isArchived"].(bool); ok {
		rec.IsArchived = archived
	}
	if at, ok := meta["archivedAt"].(string); ok {
		rec.ArchivedAt = at
	}
	if minutes, ok := meta["estimatedMinutes"].(float64); ok && minutes > 0 {
		rec.EstimatedMinutes = int(minutes)
	}
	if rawRetakes, ok := meta["retakes"]; ok && rawRetakes != nil {
		if b, err := json.Marshal(rawRetakes); err == nil {
			var parsed []YouTubeScriptRetake
			if err := json.Unmarshal(b, &parsed); err == nil {
				rec.Retakes = parsed
			}
		}
	}
}

func syncArticleJSONStaged(rec *StudioArticleRecord) {
	if rec == nil {
		return
	}
	art := make(map[string]any)
	if len(rec.ArticleJSON) > 0 {
		_ = json.Unmarshal(rec.ArticleJSON, &art)
	}
	if rec.IsStaged {
		art["isStaged"] = true
	} else {
		delete(art, "isStaged")
	}
	if strings.TrimSpace(rec.StagedNote) != "" {
		art["stagedNote"] = strings.TrimSpace(rec.StagedNote)
	} else {
		delete(art, "stagedNote")
	}
	if rec.IsArchived {
		art["isArchived"] = true
		art["archivedAt"] = rec.ArchivedAt
	} else {
		delete(art, "isArchived")
		delete(art, "archivedAt")
	}
	if b, err := json.Marshal(art); err == nil {
		rec.ArticleJSON = b
	}
}

func hydrateArticleJSONStaged(rec *StudioArticleRecord) {
	if rec == nil || len(rec.ArticleJSON) == 0 {
		return
	}
	var art map[string]any
	if err := json.Unmarshal(rec.ArticleJSON, &art); err != nil {
		return
	}
	if staged, ok := art["isStaged"].(bool); ok {
		rec.IsStaged = staged
	}
	if note, ok := art["stagedNote"].(string); ok {
		rec.StagedNote = strings.TrimSpace(note)
	}
	if archived, ok := art["isArchived"].(bool); ok {
		rec.IsArchived = archived
	}
	if at, ok := art["archivedAt"].(string); ok {
		rec.ArchivedAt = at
	}
}

// applyArticleArchive archives or restores an article. Archiving only tidies the
// admin list: it leaves the Current story but never touches the publish status
// or publishedAt, so a published article stays readable by learners.
func applyArticleArchive(rec *StudioArticleRecord, archived *bool, now time.Time) {
	if rec == nil {
		return
	}
	if archived != nil && *archived != rec.IsArchived {
		rec.IsArchived = *archived
		rec.ArchivedAt = ""
		if rec.IsArchived {
			rec.ArchivedAt = now.Format(time.RFC3339)
		}
	}
	// An archived article is never the Current story, whichever field asked.
	if rec.IsArchived {
		rec.IsStaged = false
	}
}

// scriptContentFingerprint is the record minus the fields filing it away
// touches. A save that leaves it unchanged was an archive or restore only, and
// keeps updatedAt so the script sorts back where it was.
func scriptContentFingerprint(rec *YouTubeScriptRecord) string {
	if rec == nil {
		return ""
	}
	c := *rec
	c.IsArchived, c.ArchivedAt, c.IsStaged, c.UpdatedAt = false, "", false, time.Time{}
	c.MetadataJSON = withoutArchiveKeys(c.MetadataJSON)
	b, _ := json.Marshal(c)
	return string(b)
}

// withoutArchiveKeys drops the archive and staging mirrors a record keeps in its
// JSON blob, so they never read as a content change.
func withoutArchiveKeys(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return raw
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		return raw
	}
	delete(m, "isArchived")
	delete(m, "archivedAt")
	delete(m, "isStaged")
	b, err := json.Marshal(m)
	if err != nil {
		return raw
	}
	return b
}

// articleContentFingerprint is scriptContentFingerprint for articles.
func articleContentFingerprint(rec *StudioArticleRecord) string {
	if rec == nil {
		return ""
	}
	c := *rec
	c.IsArchived, c.ArchivedAt, c.IsStaged, c.UpdatedAt = false, "", false, time.Time{}
	c.ArticleJSON = withoutArchiveKeys(c.ArticleJSON)
	b, _ := json.Marshal(c)
	return string(b)
}
