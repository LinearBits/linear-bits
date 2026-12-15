package youtubestudio

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// buildSeedScriptsFromDisk reads the shipped YouTube Studio JS data files and constructs
// multi-version YouTubeScriptRecord entries (grouping problem + method + merged master + flagship variants,
// plus curriculum phases, founder story, shorts, and review ledger records).
func buildSeedScriptsFromDisk() []*YouTubeScriptRecord {
	root := youtubeStudioRootDir()
	now := time.Now().UTC()
	var results []*YouTubeScriptRecord
	seen := make(map[string]bool)

	// Load review ledger records if available
	reviewByID := make(map[string]json.RawMessage)
	if ledger, err := parseJSObjectAssignment(filepath.Join(root, "js", "data", "transcript-review-ledger.js")); err == nil {
		for _, rec := range asMapSlice(ledger["records"]) {
			if id := asString(rec["id"], ""); id != "" {
				if raw, err := json.Marshal(rec); err == nil {
					reviewByID[id] = raw
				}
			}
		}
		for _, rec := range asMapSlice(ledger["mergedMasters"]) {
			if id := asString(rec["id"], ""); id != "" {
				if raw, err := json.Marshal(rec); err == nil {
					reviewByID[id] = raw
				}
			}
		}
	}

	// Read linear-video-imports.js and merged-transcripts.js if available (they are pure JSON arrays after `=`)
	importsByID := make(map[string]map[string]any)
	if imports, err := parseJSArrayAssignment(filepath.Join(root, "js", "data", "linear-video-imports.js")); err == nil {
		for _, item := range imports {
			id := asString(item["id"], "")
			if id != "" {
				importsByID[id] = item
			}
		}
	}

	curatedBundle, _ := parseJSObjectAssignment(filepath.Join(root, "js", "data", "curated-bundle.js"))
	curatedPEByID := make(map[string]map[string]any)
	for _, pe := range asMapSlice(curatedBundle["problemExplanations"]) {
		if id := asString(pe["id"], ""); id != "" {
			curatedPEByID[id] = pe
		}
	}

	mergedList, _ := parseJSArrayAssignment(filepath.Join(root, "js", "data", "merged-transcripts.js"))
	mergedBySlug := make(map[string]map[string]any)
	for _, item := range mergedList {
		id := asString(item["id"], "")
		if id != "" {
			mergedBySlug[id] = item
			for _, prefix := range []string{
				"master-prep-arrays-",
				"master-prep-two-pointers-",
				"master-prep-trees-",
				"lv-merged-prep-arrays-",
				"lv-merged-prep-two-pointers-",
			} {
				if strings.HasPrefix(id, prefix) {
					mergedBySlug[strings.TrimPrefix(id, prefix)] = item
				}
			}
		}
	}

	// 1. Read Flagship Problem Explanations from js/data/problems/*.js (augmented by curated-bundle.js)
	problemFiles, _ := filepath.Glob(filepath.Join(root, "js", "data", "problems", "*.js"))
	var episodes []youtubeStudioEpisode
	for _, file := range problemFiles {
		episodes = append(episodes, readYouTubeEpisode(file))
	}
	sort.SliceStable(episodes, func(i, j int) bool {
		a, b := episodes[i], episodes[j]
		if (a.Order == 0) != (b.Order == 0) {
			return b.Order == 0
		}
		if a.Order != b.Order {
			return a.Order < b.Order
		}
		return a.Slug < b.Slug
	})
	for _, ep := range episodes {
		if ep.ID == "" || seen[ep.ID] {
			continue
		}
		title := ep.Title
		if title == "" {
			title = ep.Slug
		}
		tx := fmt.Sprintf("[00:00] Chapter 1: %s\n[ON CAMERA]\nWelcome to LinearBits Studio for %s.", title, title)
		pattern := "Arrays & Hashing"
		difficulty := "Easy"
		concept := "Check the invariant before mutating state."
		desc := ""
		thumb := ""
		assetBase := ""
		chaptersJSON := json.RawMessage(`[{"time":"00:00","title":"Chapter 1: Introduction"}]`)
		var lcNumber *int
		var extraMeta = map[string]any{
			"slug":  ep.Slug,
			"order": ep.Order,
		}
		if pe, ok := curatedPEByID[ep.ID]; ok {
			tx = firstNonEmpty(asString(pe["transcript"], ""), tx)
			concept = firstNonEmpty(asString(pe["concept"], ""), concept)
			desc = asString(pe["description"], "")
			assetBase = asString(pe["assetBase"], "")
			extraMeta["assetBase"] = assetBase
			for _, k := range []string{"problem", "feature", "targetRuntime", "alternateTitles", "pinnedComment", "sourceFile"} {
				if v, exists := pe[k]; exists && v != nil {
					extraMeta[k] = v
				}
			}
			if prob, ok := pe["problem"].(map[string]any); ok {
				pattern = firstNonEmpty(asString(prob["pattern"], ""), pattern)
				difficulty = firstNonEmpty(asString(prob["difficulty"], ""), difficulty)
				if numFloat, ok := prob["number"].(float64); ok && numFloat > 0 {
					n := int(numFloat)
					lcNumber = &n
				}
			}
			if thStr := asString(pe["thumbnail"], ""); thStr != "" {
				thumb = thStr
			} else if th, ok := pe["thumbnail"].(map[string]any); ok {
				thumb = firstNonEmpty(asString(th["concept"], ""), asString(th["text"], ""))
			}
			if chBytes, err := json.Marshal(pe["chapters"]); err == nil && string(chBytes) != "null" {
				chaptersJSON = chBytes
			}
		}

		// Pair v1 (Problem Narration), v2 (Method Lesson), v3 (Merged Master), and v4 (Flagship Studio Script)
		baseSlug := strings.TrimSuffix(ep.Slug, "-hash-map")
		var versions []YouTubeScriptVersion
		vNum := 1
		if mItem, ok := mergedBySlug[baseSlug]; ok {
			sourceIDs := asStringSlice(mItem["sourceIds"])
			if len(sourceIDs) == 0 {
				sourceIDs = asStringSlice(mItem["supersedes"])
			}
			for _, srcID := range sourceIDs {
				if src, ok := importsByID[srcID]; ok {
					srcTx := asString(src["transcript"], "")
					srcTitle := asString(src["title"], srcID)
					stage := "problem"
					label := fmt.Sprintf("v%d · Problem Narration", vNum)
					if strings.HasPrefix(srcID, "lv-method-") || strings.Contains(asString(src["phase"], ""), "method") {
						stage = "method"
						label = fmt.Sprintf("v%d · Method Lesson", vNum)
					}
					wCount := countSpokenWords(srcTx)
					estSec := estimateSecondsFromWords(wCount)
					chBytes, _ := json.Marshal(src["chapters"])
					versions = append(versions, YouTubeScriptVersion{
						ID:             fmt.Sprintf("%s:v%d", ep.ID, vNum),
						ScriptID:       ep.ID,
						VersionNumber:  vNum,
						VersionLabel:   label,
						Stage:          stage,
						SourceScriptID: srcID,
						Title:          srcTitle,
						DurationLabel:  asString(src["targetRuntime"], formatDurationLabel(estSec)),
						EstSeconds:     estSec,
						SpokenWords:    wCount,
						Transcript:     srcTx,
						BlocksJSON:     json.RawMessage("[]"),
						ChaptersJSON:   normalizeJSONOrDefault(chBytes, "[]"),
						Notes:          fmt.Sprintf("Paired from %s", srcID),
						CreatedAt:      now,
					})
					vNum++
				}
			}
			mTx := asString(mItem["transcript"], "")
			mWords := countSpokenWords(mTx)
			mSec := estimateSecondsFromWords(mWords)
			mCh, _ := json.Marshal(mItem["chapters"])
			versions = append(versions, YouTubeScriptVersion{
				ID:             fmt.Sprintf("%s:v%d", ep.ID, vNum),
				ScriptID:       ep.ID,
				VersionNumber:  vNum,
				VersionLabel:   fmt.Sprintf("v%d · Merged Master", vNum),
				Stage:          "merged",
				SourceScriptID: asString(mItem["id"], ep.ID),
				Title:          asString(mItem["title"], title),
				DurationLabel:  asString(mItem["targetRuntime"], formatDurationLabel(mSec)),
				EstSeconds:     mSec,
				SpokenWords:    mWords,
				Transcript:     mTx,
				BlocksJSON:     json.RawMessage("[]"),
				ChaptersJSON:   normalizeJSONOrDefault(mCh, "[]"),
				Notes:          "Paired Merged Master Script",
				CreatedAt:      now,
			})
			vNum++
		} else {
			v1Tx := fmt.Sprintf("[00:00] Chapter 1: Problem Statement & Constraints\n[ON CAMERA]\nLet's break down %s (%s · %s) and trace why the brute-force scan fails.\n\n[02:15] Chapter 2: The Naive Trap & Monotonic Structure\n[VISUAL]\nHighlight the input constraints and show why nested scanning wastes monotonic ordering.", title, pattern, difficulty)
			v1SrcID := ep.ID
			v1ChJSON := chaptersJSON
			if ep.ID == "pe-two-sum-two-pointers" {
				if src, ok := importsByID["lv-problem-two-sum-sorted"]; ok {
					v1Tx = firstNonEmpty(asString(src["transcript"], ""), v1Tx)
					v1SrcID = "lv-problem-two-sum-sorted"
					if chB, err := json.Marshal(src["chapters"]); err == nil && string(chB) != "null" {
						v1ChJSON = chB
					}
				}
			} else if ep.ID == "pe-three-sum" {
				v1Tx = "[00:00] Chapter 1: Why Three Sum Breaks Naive Hash Lookups\n[ON CAMERA]\nGiven an integer array nums, return all unique triplets [nums[i], nums[j], nums[k]] that sum to zero without duplicate triplets.\n\n[02:10] Chapter 2: The Duplicate Explosion Trap\n[VISUAL]\nShow nums = [-1, 0, 1, 2, -1, -4] producing duplicate [-1, 0, 1] triplets when using an unsorted hash set.\nKEY IDEA: Sorting first groups identical values together so we can skip duplicates deterministically in O(1) extra space."
			}
			v2Tx := fmt.Sprintf("[00:00] Chapter 1: The %s Invariant\n[SCREEN DEMO]\nKEY IDEA: %s\n\n[02:30] Chapter 2: Proof of Safe Elimination\n[VISUAL]\nEvery pointer movement eliminates an entire row or column of the search space because the array is sorted.", pattern, concept)
			v3Tx := fmt.Sprintf("%s\n\n[04:30] Chapter 3: Unified %s Method & Dry Run\n[SCREEN DEMO]\nKEY IDEA: %s\nWalk the pointers step by step until the invariant converges on the exact target.", v1Tx, pattern, concept)
			for idxSynth, synth := range []struct {
				label string
				stage string
				srcID string
				tx    string
				ch    json.RawMessage
				notes string
			}{
				{"v1 · Problem Narration", "problem", v1SrcID, v1Tx, v1ChJSON, "Problem Narration baseline"},
				{"v2 · Method Lesson", "method", ep.ID, v2Tx, chaptersJSON, "Method Invariant lesson"},
				{"v3 · Merged Master", "merged", ep.ID, v3Tx, chaptersJSON, "Unified Problem + Method Master"},
			} {
				_ = idxSynth
				sWords := countSpokenWords(synth.tx)
				sSec := estimateSecondsFromWords(sWords)
				versions = append(versions, YouTubeScriptVersion{
					ID:             fmt.Sprintf("%s:v%d", ep.ID, vNum),
					ScriptID:       ep.ID,
					VersionNumber:  vNum,
					VersionLabel:   synth.label,
					Stage:          synth.stage,
					SourceScriptID: synth.srcID,
					Title:          title,
					DurationLabel:  formatDurationLabel(sSec),
					EstSeconds:     sSec,
					SpokenWords:    sWords,
					Transcript:     synth.tx,
					BlocksJSON:     json.RawMessage("[]"),
					ChaptersJSON:   synth.ch,
					Notes:          synth.notes,
					CreatedAt:      now,
				})
				vNum++
			}
		}

		words := countSpokenWords(tx)
		estSec := estimateSecondsFromWords(words)
		verID := fmt.Sprintf("%s:v%d", ep.ID, vNum)
		ver := YouTubeScriptVersion{
			ID:             verID,
			ScriptID:       ep.ID,
			VersionNumber:  vNum,
			VersionLabel:   fmt.Sprintf("v%d · Flagship Studio Script", vNum),
			Stage:          "flagship",
			SourceScriptID: ep.ID,
			Title:          title,
			DurationLabel:  formatDurationLabel(estSec),
			EstSeconds:     estSec,
			SpokenWords:    words,
			Transcript:     tx,
			BlocksJSON:     json.RawMessage("[]"),
			ChaptersJSON:   chaptersJSON,
			Notes:          "Flagship 20-minute studio walkthrough with live problem screenshots",
			CreatedAt:      now,
		}
		versions = append(versions, ver)

		isStaged := ep.ID == "pe-two-sum-hash-map"
		stagedNote := ""
		if isStaged {
			stagedNote = "Active flagship script — verifying chapter pacing & asset cues"
			extraMeta["isStaged"] = true
			extraMeta["stagedNote"] = stagedNote
		}
		metaBytes, _ := json.Marshal(extraMeta)
		revJSON := json.RawMessage("{}")
		if r, ok := reviewByID[ep.ID]; ok {
			revJSON = r
		}
		rec := &YouTubeScriptRecord{
			ID:                  ep.ID,
			Title:               title,
			CategoryID:          "flagship",
			Series:              "Problem Explanations",
			Pattern:             pattern,
			Difficulty:          difficulty,
			LeetcodeNumber:      lcNumber,
			ProductionStatus:    "ready",
			ActiveVersionID:     verID,
			ActiveVersionNumber: vNum,
			IsBookmarked:        ep.Order == 1,
			IsPinned:            ep.Order <= 2,
			IsFeatured:          true,
			IsStaged:            isStaged,
			StagedNote:          stagedNote,
			KeyConcept:          concept,
			ThumbnailIdea:       thumb,
			YouTubeDesc:         desc,
			VisualCuesJSON:      json.RawMessage("[]"),
			SlidesJSON:          json.RawMessage("[]"),
			ReviewJSON:          revJSON,
			MetadataJSON:        normalizeJSONOrDefault(metaBytes, "{}"),
			Versions:            versions,
			Tags: []YouTubeScriptTag{
				{ID: ep.ID + ":tag:flagship", ScriptID: ep.ID, Tag: "flagship", Color: "emerald", CreatedAt: now},
				{ID: ep.ID + ":tag:ready-to-film", ScriptID: ep.ID, Tag: "ready-to-film", Color: "amber", CreatedAt: now},
			},
			Bookmarks: []YouTubeScriptBookmark{},
			CreatedAt: now,
			UpdatedAt: now,
		}
		results = append(results, rec)
		seen[ep.ID] = true
	}

	// 2. Read merged-transcripts.js (103 Merged Master scripts, each grouping Problem v1 + Method v2 + Merged Master v3)
	supersededIds := make(map[string]bool)
	if len(mergedList) > 0 {
		for idx, item := range mergedList {
			id := asString(item["id"], "")
			if id == "" || seen[id] {
				continue
			}
			title := asString(item["title"], id)
			transcript := asString(item["transcript"], "")
			pattern := firstNonEmpty(asString(item["pattern"], ""), asString(item["sourceCategory"], ""), "Algorithms")
			difficulty := firstNonEmpty(asString(item["difficulty"], ""), asString(item["sourceDifficulty"], ""), "Medium")
			concept := asString(item["concept"], "")
			desc := asString(item["description"], "")
			thumb := asString(item["thumbnail"], "")

			var versions []YouTubeScriptVersion
			vNum := 1
			sourceIDs := asStringSlice(item["sourceIds"])
			if len(sourceIDs) == 0 {
				sourceIDs = asStringSlice(item["supersedes"])
			}
			for _, srcID := range sourceIDs {
				supersededIds[srcID] = true
				if src, ok := importsByID[srcID]; ok {
					srcTx := asString(src["transcript"], "")
					srcTitle := asString(src["title"], srcID)
					srcPhase := asString(src["phase"], "")
					stage := "problem"
					label := fmt.Sprintf("v%d · Problem Narration", vNum)
					if strings.Contains(srcPhase, "method") || strings.HasPrefix(srcID, "lv-method-") {
						stage = "method"
						label = fmt.Sprintf("v%d · Method Lesson", vNum)
					}
					wCount := countSpokenWords(srcTx)
					estSec := estimateSecondsFromWords(wCount)
					chBytes, _ := json.Marshal(src["chapters"])
					versions = append(versions, YouTubeScriptVersion{
						ID:             fmt.Sprintf("%s:v%d", id, vNum),
						ScriptID:       id,
						VersionNumber:  vNum,
						VersionLabel:   label,
						Stage:          stage,
						SourceScriptID: srcID,
						Title:          srcTitle,
						DurationLabel:  asString(src["targetRuntime"], formatDurationLabel(estSec)),
						EstSeconds:     estSec,
						SpokenWords:    wCount,
						Transcript:     srcTx,
						BlocksJSON:     json.RawMessage("[]"),
						ChaptersJSON:   normalizeJSONOrDefault(chBytes, "[]"),
						Notes:          fmt.Sprintf("Imported from %s", srcID),
						CreatedAt:      now,
					})
					vNum++
				}
			}

			wCount := countSpokenWords(transcript)
			estSec := estimateSecondsFromWords(wCount)
			chBytes, _ := json.Marshal(item["chapters"])
			activeVerID := fmt.Sprintf("%s:v%d", id, vNum)
			versions = append(versions, YouTubeScriptVersion{
				ID:             activeVerID,
				ScriptID:       id,
				VersionNumber:  vNum,
				VersionLabel:   fmt.Sprintf("v%d · Merged Master", vNum),
				Stage:          "merged",
				SourceScriptID: id,
				Title:          title,
				DurationLabel:  asString(item["targetRuntime"], formatDurationLabel(estSec)),
				EstSeconds:     estSec,
				SpokenWords:    wCount,
				Transcript:     transcript,
				BlocksJSON:     json.RawMessage("[]"),
				ChaptersJSON:   normalizeJSONOrDefault(chBytes, "[]"),
				Notes:          "Unified Problem + Method Master Script",
				CreatedAt:      now,
			})

			var tags []YouTubeScriptTag
			tags = append(tags, YouTubeScriptTag{
				ID:        id + ":tag:master",
				ScriptID:  id,
				Tag:       "merged-master",
				Color:     "emerald",
				CreatedAt: now,
			})
			if pattern != "" {
				slugTag := strings.ToLower(strings.ReplaceAll(pattern, " ", "-"))
				tags = append(tags, YouTubeScriptTag{
					ID:        id + ":tag:" + slugTag,
					ScriptID:  id,
					Tag:       slugTag,
					Color:     "sky",
					CreatedAt: now,
				})
			}

			revJSON := json.RawMessage("{}")
			if r, ok := reviewByID[id]; ok {
				revJSON = r
			}

			results = append(results, &YouTubeScriptRecord{
				ID:                  id,
				Title:               title,
				CategoryID:          "merged",
				Series:              "Merged Master Scripts",
				Pattern:             pattern,
				Difficulty:          difficulty,
				ProductionStatus:    "ready",
				ActiveVersionID:     activeVerID,
				ActiveVersionNumber: vNum,
				IsBookmarked:        idx < 3,
				IsPinned:            idx < 2,
				IsFeatured:          idx < 5,
				KeyConcept:          concept,
				ThumbnailIdea:       thumb,
				YouTubeDesc:         desc,
				VisualCuesJSON:      json.RawMessage("[]"),
				SlidesJSON:          json.RawMessage("[]"),
				ReviewJSON:          revJSON,
				MetadataJSON:        json.RawMessage("{}"),
				Versions:            versions,
				Tags:                tags,
				Bookmarks:           []YouTubeScriptBookmark{},
				CreatedAt:           now,
				UpdatedAt:           now,
			})
			seen[id] = true
		}
	}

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
			Pattern:             firstNonEmpty(asString(item["pattern"], ""), asString(item["sourceCategory"], ""), "Algorithms"),
			Difficulty:          firstNonEmpty(asString(item["difficulty"], ""), asString(item["sourceDifficulty"], ""), "Medium"),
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
				Series:              firstNonEmpty(asString(item["phaseTitle"], ""), asString(item["series"], ""), defaultSeries),
				Pattern:             firstNonEmpty(asString(item["pattern"], ""), asString(item["category"], ""), defaultSeries),
				Difficulty:          firstNonEmpty(asString(item["difficulty"], ""), "All Levels"),
				ProductionStatus:    "ready",
				ActiveVersionID:     verID,
				ActiveVersionNumber: 1,
				IsBookmarked:        id == "ep-two-sum-narrative" || id == "ep-two-sum-showcase" || id == "doc-00",
				IsPinned:            id == "ep-two-sum-narrative",
				IsFeatured:          defaultCat == "patterns" || id == "doc-00",
				IsStaged:            isStaged,
				StagedNote:          stagedNote,
				KeyConcept:          firstNonEmpty(asString(item["concept"], ""), asString(item["hook"], "")),
				ThumbnailIdea:       firstNonEmpty(asString(item["thumbnailText"], ""), asString(item["thumbnail"], "")),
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

	for _, rec := range results {
		archiveSeedScript(rec)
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
