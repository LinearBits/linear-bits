package youtubestudio

import (
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/shared/textutil"
)

func appendImportedAndCuratedSeedScripts(
	results []*YouTubeScriptRecord,
	seen map[string]bool,
	importsByID map[string]map[string]any,
	supersededIds map[string]bool,
	reviewByID map[string]json.RawMessage,
	curatedBundle map[string]any,
	now time.Time,
) []*YouTubeScriptRecord {
	// 3. Include all 305 imported scripts (Problem Narrations, Method Lessons, Campaign Scripts, and Superseded Source Archive)
	// so every category tab in the studio has its exact designation while Merged & Flagship scripts also hold their paired versions.
	for _, id := range sortedKeys(importsByID) {
		if seen[id] {
			continue
		}
		item := importsByID[id]
		title := asString(item["title"], id)
		transcript := asString(item["transcript"], "")
		phase := asString(item["phase"], "video-problems")
		categoryID := "problems"
		stage := "problem"
		label := "v1 · Problem Narration"
		seriesLabel := asString(item["phaseTitle"], "Algorithm Narrations")
		metaMap := map[string]any{}
		if phase == "video-method" {
			categoryID = "methods"
			stage = "method"
			label = "v1 · Method Lesson"
		} else if phase == "video-campaign" {
			categoryID = "campaigns"
			stage = "raw"
			label = "v1 · Campaign Script"
		}
		if supersededIds[id] {
			metaMap["originalCategory"] = categoryID
			metaMap["superseded"] = true
			categoryID = "archive"
			seriesLabel = "Source Archive (Superseded)"
			label = label + " (Source Archive)"
		}
		metaBytes, _ := json.Marshal(metaMap)
		wCount := countSpokenWords(transcript)
		estSec := estimateSecondsFromWords(wCount)
		chBytes, _ := json.Marshal(item["chapters"])
		verID := id + ":v1"
		ver := YouTubeScriptVersion{
			ID:             verID,
			ScriptID:       id,
			VersionNumber:  1,
			VersionLabel:   label,
			Stage:          stage,
			SourceScriptID: id,
			Title:          title,
			DurationLabel:  asString(item["targetRuntime"], formatDurationLabel(estSec)),
			EstSeconds:     estSec,
			SpokenWords:    wCount,
			Transcript:     transcript,
			BlocksJSON:     json.RawMessage("[]"),
			ChaptersJSON:   normalizeJSONOrDefault(chBytes, "[]"),
			Notes:          "Initial imported version",
			CreatedAt:      now,
		}
		revJSON := json.RawMessage("{}")
		if r, ok := reviewByID[id]; ok {
			revJSON = r
		}
		results = append(results, &YouTubeScriptRecord{
			ID:                  id,
			Title:               title,
			CategoryID:          categoryID,
			Series:              seriesLabel,
			Pattern:             textutil.FirstNonEmpty(asString(item["pattern"], ""), asString(item["sourceCategory"], ""), "Algorithms"),
			Difficulty:          textutil.FirstNonEmpty(asString(item["difficulty"], ""), asString(item["sourceDifficulty"], ""), "Medium"),
			ProductionStatus:    "review",
			ActiveVersionID:     verID,
			ActiveVersionNumber: 1,
			KeyConcept:          asString(item["concept"], ""),
			ThumbnailIdea:       asString(item["thumbnail"], ""),
			YouTubeDesc:         asString(item["description"], ""),
			VisualCuesJSON:      json.RawMessage("[]"),
			SlidesJSON:          json.RawMessage("[]"),
			ReviewJSON:          revJSON,
			MetadataJSON:        normalizeJSONOrDefault(metaBytes, "{}"),
			Versions:            []YouTubeScriptVersion{ver},
			Tags: []YouTubeScriptTag{
				{ID: id + ":tag:" + categoryID, ScriptID: id, Tag: categoryID, Color: "violet", CreatedAt: now},
			},
			Bookmarks: []YouTubeScriptBookmark{},
			CreatedAt: now,
			UpdatedAt: now,
		})
		seen[id] = true
	}

	// 4. Include Curriculum Phases (Phase 1..4), Founder Story (founder), and Shorts from curated-bundle.js
	appendCuratedGroup := func(items []map[string]any, defaultCat string, defaultSeries string, defaultStage string, tagColor string) {
		for _, item := range items {
			id := asString(item["id"], "")
			if id == "" || seen[id] {
				continue
			}
			title := asString(item["title"], id)
			tx := asString(item["transcript"], "")
			wCount := countSpokenWords(tx)
			estSec := estimateSecondsFromWords(wCount)
			chBytes, _ := json.Marshal(item["chapters"])
			verID := id + ":v1"
			ver := YouTubeScriptVersion{
				ID:             verID,
				ScriptID:       id,
				VersionNumber:  1,
				VersionLabel:   "v1 · Studio Script",
				Stage:          defaultStage,
				SourceScriptID: id,
				Title:          title,
				DurationLabel:  asString(item["targetRuntime"], formatDurationLabel(estSec)),
				EstSeconds:     estSec,
				SpokenWords:    wCount,
				Transcript:     tx,
				BlocksJSON:     json.RawMessage("[]"),
				ChaptersJSON:   normalizeJSONOrDefault(chBytes, "[]"),
				Notes:          defaultSeries,
				CreatedAt:      now,
			}
			revJSON := json.RawMessage("{}")
			if r, ok := reviewByID[id]; ok {
				revJSON = r
			}
			isStaged := id == "ep-two-sum-narrative"
			stagedNote := ""
			metaJSON := json.RawMessage("{}")
			if isStaged {
				stagedNote = "Polishing narrative masterclass hook and memory room transitions"
				if b, err := json.Marshal(map[string]any{"isStaged": true, "stagedNote": stagedNote}); err == nil {
					metaJSON = b
				}
			}
			results = append(results, &YouTubeScriptRecord{
				ID:                  id,
				Title:               title,
				CategoryID:          defaultCat,
				Series:              textutil.FirstNonEmpty(asString(item["phaseTitle"], ""), asString(item["series"], ""), defaultSeries),
				Pattern:             textutil.FirstNonEmpty(asString(item["pattern"], ""), asString(item["category"], ""), defaultSeries),
				Difficulty:          textutil.FirstNonEmpty(asString(item["difficulty"], ""), "All Levels"),
				ProductionStatus:    "ready",
				ActiveVersionID:     verID,
				ActiveVersionNumber: 1,
				IsBookmarked:        id == "ep-two-sum-narrative" || id == "ep-two-sum-showcase" || id == "doc-00",
				IsPinned:            id == "ep-two-sum-narrative",
				IsFeatured:          defaultCat == "patterns" || id == "doc-00",
				IsStaged:            isStaged,
				StagedNote:          stagedNote,
				KeyConcept:          textutil.FirstNonEmpty(asString(item["concept"], ""), asString(item["hook"], "")),
				ThumbnailIdea:       textutil.FirstNonEmpty(asString(item["thumbnailText"], ""), asString(item["thumbnail"], "")),
				YouTubeDesc:         asString(item["description"], ""),
				VisualCuesJSON:      json.RawMessage("[]"),
				SlidesJSON:          json.RawMessage("[]"),
				ReviewJSON:          revJSON,
				MetadataJSON:        metaJSON,
				Versions:            []YouTubeScriptVersion{ver},
				Tags: []YouTubeScriptTag{
					{ID: id + ":tag:" + defaultCat, ScriptID: id, Tag: defaultCat, Color: tagColor, CreatedAt: now},
				},
				Bookmarks: []YouTubeScriptBookmark{},
				CreatedAt: now,
				UpdatedAt: now,
			})
			seen[id] = true
		}
	}

	if curatedBundle != nil {
		appendCuratedGroup(asMapSlice(curatedBundle["phase3"]), "patterns", "Pattern Masterclasses", "flagship", "sky")
		appendCuratedGroup(asMapSlice(curatedBundle["phase2"]), "curriculum", "Platform Feature Tour", "flagship", "emerald")
		appendCuratedGroup(asMapSlice(curatedBundle["phase1"]), "platform", "Learning Science & Memory", "flagship", "amber")
		appendCuratedGroup(asMapSlice(curatedBundle["phase4"]), "curriculum", "Interview Sprint", "flagship", "rose")
		appendCuratedGroup(asMapSlice(curatedBundle["origin"]), "founder", "Founder Story", "flagship", "violet")
		appendCuratedGroup(asMapSlice(curatedBundle["shorts"]), "shorts", "YouTube Shorts (9:16)", "final", "rose")
	}

	return results
}

// youtubeSeedArchivedAt is when every transcript the studio ships with was
// archived (migration 352 archives the rows already stored). A seed that lands
// later arrives archived too, so the channel catalog never resurfaces on its own.
const youtubeSeedArchivedAt = "2026-11-02T00:00:00Z"

func archiveSeedScript(rec *YouTubeScriptRecord) {
	rec.IsArchived = true
	rec.ArchivedAt = youtubeSeedArchivedAt
	rec.IsStaged = false
	rec.StagedNote = ""
}
