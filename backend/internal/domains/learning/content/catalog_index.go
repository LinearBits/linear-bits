package content

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// catalogIndexView is the `view` query value for the slim learner catalog:
// GET /api/content/catalog?view=index.
//
// The full catalog (~516 KB of JSON for 635 items) is what every learner,
// signed out included, fetched on first paint. The learner app builds its
// catalog from a fixed subset of each item (catalogFromApiCore.ts in
// linear-learn), so the index view drops the per-item fields it never reads
// and keeps everything it does, byte-for-byte, under the same per-viewer
// gating, ETag and Cache-Control. Scripts, the mobile client and the stress
// probes keep the full response on the bare URL.
const catalogIndexView = "index"

// catalogViewIndex reports whether the request asked for the index view. Any
// other value serves the full catalog, so the response cache holds at most two
// bodies per viewer.
func catalogViewIndex(r *http.Request) bool {
	return strings.TrimSpace(r.URL.Query().Get("view")) == catalogIndexView
}

// catalogIndexItem is ContentItem minus what the learner catalog never reads:
// the placement ids it already has from nesting (courseId, topicId), the
// authoring bookkeeping (published, publishedAt, sortOrder, archived,
// updatedAt), problemId when pluginId already names the problem (the client
// reads `pluginId || problemId`), and a contentVersion equal to the client's
// own default. Field names and tags of everything kept are unchanged.
type catalogIndexItem struct {
	Locked     bool                      `json:"locked,omitempty"`
	Unlock     entitlementkit.UnlockHint `json:"unlock,omitempty"`
	AccessTier string                    `json:"accessTier,omitempty"`

	ID                    string          `json:"id"`
	Kind                  string          `json:"kind"`
	ProblemID             *string         `json:"problemId,omitempty"`
	Title                 string          `json:"title"`
	Summary               string          `json:"summary,omitempty"`
	Difficulty            *string         `json:"difficulty,omitempty"`
	EstimatedMinutes      *int            `json:"estimatedMinutes,omitempty"`
	Prereqs               []string        `json:"prereqs,omitempty"`
	CurriculumRole        string          `json:"curriculumRole"`
	RequiredForCompletion bool            `json:"requiredForCompletion"`
	SkillIDs              []string        `json:"skillIds"`
	LearningObjectives    []string        `json:"learningObjectives"`
	ContentVersion        string          `json:"contentVersion,omitempty"`
	PassPct               *int            `json:"passPct,omitempty"`
	Svg                   string          `json:"svg,omitempty"`
	Icon                  string          `json:"icon,omitempty"`
	Gist                  string          `json:"gist,omitempty"`
	PluginID              string          `json:"pluginId,omitempty"`
	LessonBody            json.RawMessage `json:"lessonBody,omitempty"`
}

type catalogIndexTopic struct {
	Locked bool                      `json:"locked,omitempty"`
	Unlock entitlementkit.UnlockHint `json:"unlock,omitempty"`

	ID        string             `json:"id"`
	Title     string             `json:"title"`
	Summary   string             `json:"summary,omitempty"`
	SortOrder int                `json:"sortOrder"`
	Items     []catalogIndexItem `json:"items"`
}

type catalogIndexCourse struct {
	Locked bool                      `json:"locked,omitempty"`
	Unlock entitlementkit.UnlockHint `json:"unlock,omitempty"`

	ID           string              `json:"id"`
	Title        string              `json:"title"`
	Summary      string              `json:"summary,omitempty"`
	Icon         string              `json:"icon,omitempty"`
	Group        string              `json:"group"`
	Family       string              `json:"family"`
	SortOrder    int                 `json:"sortOrder"`
	ProblemCount int                 `json:"problemCount"`
	Topics       []catalogIndexTopic `json:"topics"`
}

// isDefaultContentVersion reports a version the client resolves to the same
// value when it is absent: normalizeContentVersion reads a missing version as
// "1" and prints "1", "1.0" and "1.0.0" alike as "1.0.0".
func isDefaultContentVersion(version string) bool {
	switch strings.TrimSpace(version) {
	case "", "1", "1.0", "1.0.0":
		return true
	default:
		return false
	}
}

func catalogIndexItemOf(it ContentItem) catalogIndexItem {
	out := catalogIndexItem{
		Locked: it.Locked, Unlock: it.Unlock, AccessTier: it.AccessTier,
		ID: it.ID, Kind: it.Kind, Title: it.Title, Summary: it.Summary,
		Difficulty: it.Difficulty, EstimatedMinutes: it.EstimatedMinutes, Prereqs: it.Prereqs,
		CurriculumRole: it.CurriculumRole, RequiredForCompletion: it.RequiredForCompletion,
		SkillIDs: it.SkillIDs, LearningObjectives: it.LearningObjectives,
		ContentVersion: it.ContentVersion, PassPct: it.PassPct,
		Svg: it.Svg, Icon: it.Icon, Gist: it.Gist, PluginID: it.PluginID, LessonBody: it.LessonBody,
	}
	if strings.TrimSpace(it.PluginID) == "" {
		out.ProblemID = it.ProblemID
	}
	// A quiz may carry its version in the lesson body instead; the client only
	// falls back to that when the item names none, so keep it whenever a body
	// rides along.
	if len(it.LessonBody) == 0 && isDefaultContentVersion(it.ContentVersion) {
		out.ContentVersion = ""
	}
	return out
}

// catalogIndexOf projects a gated catalog. It never re-decides access: every
// lock and hint is the one applyCoursePaywalls painted for this viewer.
func catalogIndexOf(courses []ContentCourse) []catalogIndexCourse {
	out := make([]catalogIndexCourse, len(courses))
	for ci, c := range courses {
		course := catalogIndexCourse{
			Locked: c.Locked, Unlock: c.Unlock,
			ID: c.ID, Title: c.Title, Summary: c.Summary, Icon: c.Icon,
			Group: c.Group, Family: c.Family, SortOrder: c.SortOrder, ProblemCount: c.ProblemCount,
			Topics: make([]catalogIndexTopic, len(c.Topics)),
		}
		for ti, t := range c.Topics {
			topic := catalogIndexTopic{
				Locked: t.Locked, Unlock: t.Unlock,
				ID: t.ID, Title: t.Title, Summary: t.Summary, SortOrder: t.SortOrder,
				Items: make([]catalogIndexItem, len(t.Items)),
			}
			for ii, it := range t.Items {
				topic.Items[ii] = catalogIndexItemOf(it)
			}
			course.Topics[ti] = topic
		}
		out[ci] = course
	}
	return out
}

// catalogGzipLevel trades a one-off cost per catalog build for every response
// served from it: the transport's gzip middleware encodes at BestSpeed per
// request, which for this body is ~13% larger on the wire than level 6.
const catalogGzipLevel = gzip.DefaultCompression

func gzipCatalogPayload(payload []byte) []byte {
	var buf bytes.Buffer
	zw, err := gzip.NewWriterLevel(&buf, catalogGzipLevel)
	if err != nil {
		return nil
	}
	if _, err := zw.Write(payload); err != nil {
		return nil
	}
	if err := zw.Close(); err != nil {
		return nil
	}
	return buf.Bytes()
}

// acceptsCatalogGzip mirrors the transport's gzip negotiation (acceptsGzip in
// internal/transport/http): a GET that names gzip and asks for no byte range.
func acceptsCatalogGzip(r *http.Request) bool {
	return r.Method == http.MethodGet && r.Header.Get("Range") == "" &&
		strings.Contains(r.Header.Get("Accept-Encoding"), "gzip")
}
