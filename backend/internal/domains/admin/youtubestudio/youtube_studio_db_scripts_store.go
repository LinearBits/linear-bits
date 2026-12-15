package youtubestudio

import (
	"context"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// loadScriptsFromDB loads all scripts with their versions, tags, and bookmarks from PostgreSQL.
func (h *Handler) loadScriptsFromDB(ctx context.Context) ([]*YouTubeScriptRecord, error) {
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
		SELECT id, title, category_id, series, pattern, difficulty, leetcode_number,
		       production_status, active_version_id, active_version_number,
		       is_bookmarked, is_pinned, is_featured, key_concept, thumbnail_idea,
		       youtube_desc, visual_cues_json, slides_json, review_json, metadata_json,
		       created_at, updated_at
		FROM public.youtube_scripts
		ORDER BY is_pinned DESC, is_bookmarked DESC, updated_at DESC, id ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []*YouTubeScriptRecord
	byID := make(map[string]*YouTubeScriptRecord)
	for rows.Next() {
		rec := &YouTubeScriptRecord{
			Versions:  []YouTubeScriptVersion{},
			Tags:      []YouTubeScriptTag{},
			Bookmarks: []YouTubeScriptBookmark{},
		}
		if err := rows.Scan(
			&rec.ID, &rec.Title, &rec.CategoryID, &rec.Series, &rec.Pattern, &rec.Difficulty, &rec.LeetcodeNumber,
			&rec.ProductionStatus, &rec.ActiveVersionID, &rec.ActiveVersionNumber,
			&rec.IsBookmarked, &rec.IsPinned, &rec.IsFeatured, &rec.KeyConcept, &rec.ThumbnailIdea,
			&rec.YouTubeDesc, &rec.VisualCuesJSON, &rec.SlidesJSON, &rec.ReviewJSON, &rec.MetadataJSON,
			&rec.CreatedAt, &rec.UpdatedAt,
		); err != nil {
			return nil, err
		}
		hydrateScriptMetadataStaged(rec)
		list = append(list, rec)
		byID[rec.ID] = rec
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(list) == 0 {
		return list, nil
	}

	vRows, err := pool.Query(ctx, scriptVersionsSelect+`
		ORDER BY script_id ASC, version_number ASC
	`)
	if err := collectStudioRows(vRows, err, func(rows pgx.Rows) error {
		v, err := scanScriptVersion(rows)
		if parent, ok := byID[v.ScriptID]; ok && err == nil {
			parent.Versions = append(parent.Versions, v)
		}
		return err
	}); err != nil {
		return nil, err
	}

	tRows, err := pool.Query(ctx, scriptTagsSelect+`
		ORDER BY created_at ASC
	`)
	if err := collectStudioRows(tRows, err, func(rows pgx.Rows) error {
		t, err := scanScriptTag(rows)
		if parent, ok := byID[t.ScriptID]; ok && err == nil {
			parent.Tags = append(parent.Tags, t)
		}
		return err
	}); err != nil {
		return nil, err
	}

	bRows, err := pool.Query(ctx, scriptBookmarksSelect+`
		ORDER BY line_index ASC, created_at ASC
	`)
	if err := collectStudioRows(bRows, err, func(rows pgx.Rows) error {
		b, err := scanScriptBookmark(rows)
		if parent, ok := byID[b.ScriptID]; ok && err == nil {
			parent.Bookmarks = append(parent.Bookmarks, b)
		}
		return err
	}); err != nil {
		return nil, err
	}

	return list, nil
}

const scriptVersionsSelect = `
		SELECT id, script_id, version_number, version_label, stage, source_script_id,
		       title, duration_label, est_seconds, spoken_words, transcript,
		       blocks_json, chapters_json, notes, created_at
		FROM public.youtube_script_versions`

const scriptTagsSelect = `
		SELECT id, script_id, tag, color, created_at
		FROM public.youtube_script_tags`

const scriptBookmarksSelect = `
		SELECT id, script_id, version_id, line_index, block_id, chapter_title,
		       timestamp_label, excerpt, note, color, created_at, updated_at
		FROM public.youtube_script_bookmarks`

func scanScriptVersion(rows pgx.Rows) (YouTubeScriptVersion, error) {
	var v YouTubeScriptVersion
	err := rows.Scan(
		&v.ID, &v.ScriptID, &v.VersionNumber, &v.VersionLabel, &v.Stage, &v.SourceScriptID,
		&v.Title, &v.DurationLabel, &v.EstSeconds, &v.SpokenWords, &v.Transcript,
		&v.BlocksJSON, &v.ChaptersJSON, &v.Notes, &v.CreatedAt,
	)
	return v, err
}

func scanScriptTag(rows pgx.Rows) (YouTubeScriptTag, error) {
	var t YouTubeScriptTag
	err := rows.Scan(&t.ID, &t.ScriptID, &t.Tag, &t.Color, &t.CreatedAt)
	return t, err
}

func scanScriptBookmark(rows pgx.Rows) (YouTubeScriptBookmark, error) {
	var b YouTubeScriptBookmark
	err := rows.Scan(
		&b.ID, &b.ScriptID, &b.VersionID, &b.LineIndex, &b.BlockID, &b.ChapterTitle,
		&b.TimestampLabel, &b.Excerpt, &b.Note, &b.Color, &b.CreatedAt, &b.UpdatedAt,
	)
	return b, err
}

// loadScriptByID loads a single script with its versions, tags, and bookmarks.
// A missing script is pgx.ErrNoRows; any other error is a failed read, never
// a partial record.
func loadScriptByID(ctx context.Context, pool studioQuerier, id string) (*YouTubeScriptRecord, error) {
	rec := &YouTubeScriptRecord{
		Versions:  []YouTubeScriptVersion{},
		Tags:      []YouTubeScriptTag{},
		Bookmarks: []YouTubeScriptBookmark{},
	}
	err := pool.QueryRow(ctx, `
		SELECT id, title, category_id, series, pattern, difficulty, leetcode_number,
		       production_status, active_version_id, active_version_number,
		       is_bookmarked, is_pinned, is_featured, key_concept, thumbnail_idea,
		       youtube_desc, visual_cues_json, slides_json, review_json, metadata_json,
		       created_at, updated_at
		FROM public.youtube_scripts
		WHERE id = $1
	`, id).Scan(
		&rec.ID, &rec.Title, &rec.CategoryID, &rec.Series, &rec.Pattern, &rec.Difficulty, &rec.LeetcodeNumber,
		&rec.ProductionStatus, &rec.ActiveVersionID, &rec.ActiveVersionNumber,
		&rec.IsBookmarked, &rec.IsPinned, &rec.IsFeatured, &rec.KeyConcept, &rec.ThumbnailIdea,
		&rec.YouTubeDesc, &rec.VisualCuesJSON, &rec.SlidesJSON, &rec.ReviewJSON, &rec.MetadataJSON,
		&rec.CreatedAt, &rec.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	hydrateScriptMetadataStaged(rec)

	vRows, err := pool.Query(ctx, scriptVersionsSelect+`
		WHERE script_id = $1
		ORDER BY version_number ASC
	`, id)
	if err := collectStudioRows(vRows, err, func(rows pgx.Rows) error {
		v, err := scanScriptVersion(rows)
		if err == nil {
			rec.Versions = append(rec.Versions, v)
		}
		return err
	}); err != nil {
		return nil, err
	}

	tRows, err := pool.Query(ctx, scriptTagsSelect+`
		WHERE script_id = $1
		ORDER BY created_at ASC
	`, id)
	if err := collectStudioRows(tRows, err, func(rows pgx.Rows) error {
		t, err := scanScriptTag(rows)
		if err == nil {
			rec.Tags = append(rec.Tags, t)
		}
		return err
	}); err != nil {
		return nil, err
	}

	bRows, err := pool.Query(ctx, scriptBookmarksSelect+`
		WHERE script_id = $1
		ORDER BY line_index ASC, created_at ASC
	`, id)
	if err := collectStudioRows(bRows, err, func(rows pgx.Rows) error {
		b, err := scanScriptBookmark(rows)
		if err == nil {
			rec.Bookmarks = append(rec.Bookmarks, b)
		}
		return err
	}); err != nil {
		return nil, err
	}

	return rec, nil
}

func (h *Handler) upsertScriptRecordDB(ctx context.Context, rec *YouTubeScriptRecord) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := writeScriptRecord(ctx, tx, rec); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// writeScriptRecord writes a whole script inside the caller's transaction.
func writeScriptRecord(ctx context.Context, tx studioQuerier, rec *YouTubeScriptRecord) error {
	rec.ProductionStatus = normalizeProductionStatus(rec.ProductionStatus)
	rec.VisualCuesJSON = normalizeJSONOrDefault(rec.VisualCuesJSON, "[]")
	rec.SlidesJSON = normalizeJSONOrDefault(rec.SlidesJSON, "[]")
	rec.ReviewJSON = normalizeJSONOrDefault(rec.ReviewJSON, "{}")
	rec.MetadataJSON = normalizeJSONOrDefault(rec.MetadataJSON, "{}")
	syncScriptMetadataStaged(rec)
	if rec.ActiveVersionNumber < 1 {
		rec.ActiveVersionNumber = 1
	}
	if rec.UpdatedAt.IsZero() {
		rec.UpdatedAt = time.Now().UTC()
	}
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = rec.UpdatedAt
	}

	_, err := tx.Exec(ctx, `
		INSERT INTO public.youtube_scripts (
			id, title, category_id, series, pattern, difficulty, leetcode_number,
			production_status, active_version_id, active_version_number,
			is_bookmarked, is_pinned, is_featured, key_concept, thumbnail_idea,
			youtube_desc, visual_cues_json, slides_json, review_json, metadata_json,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7,
			$8, $9, $10,
			$11, $12, $13, $14, $15,
			$16, $17, $18, $19, $20,
			$21, $22
		)
		ON CONFLICT (id) DO UPDATE SET
			title = EXCLUDED.title,
			category_id = EXCLUDED.category_id,
			series = EXCLUDED.series,
			pattern = EXCLUDED.pattern,
			difficulty = EXCLUDED.difficulty,
			leetcode_number = EXCLUDED.leetcode_number,
			production_status = EXCLUDED.production_status,
			active_version_id = EXCLUDED.active_version_id,
			active_version_number = EXCLUDED.active_version_number,
			is_bookmarked = EXCLUDED.is_bookmarked,
			is_pinned = EXCLUDED.is_pinned,
			is_featured = EXCLUDED.is_featured,
			key_concept = EXCLUDED.key_concept,
			thumbnail_idea = EXCLUDED.thumbnail_idea,
			youtube_desc = EXCLUDED.youtube_desc,
			visual_cues_json = EXCLUDED.visual_cues_json,
			slides_json = EXCLUDED.slides_json,
			review_json = EXCLUDED.review_json,
			metadata_json = EXCLUDED.metadata_json,
			updated_at = EXCLUDED.updated_at
	`,
		rec.ID, rec.Title, rec.CategoryID, rec.Series, rec.Pattern, rec.Difficulty, rec.LeetcodeNumber,
		rec.ProductionStatus, rec.ActiveVersionID, rec.ActiveVersionNumber,
		rec.IsBookmarked, rec.IsPinned, rec.IsFeatured, rec.KeyConcept, rec.ThumbnailIdea,
		rec.YouTubeDesc, rec.VisualCuesJSON, rec.SlidesJSON, rec.ReviewJSON, rec.MetadataJSON,
		rec.CreatedAt, rec.UpdatedAt,
	)
	if err != nil {
		return err
	}

	for i := range rec.Versions {
		v := &rec.Versions[i]
		v.ScriptID = rec.ID
		if v.VersionNumber < 1 {
			v.VersionNumber = i + 1
		}
		if v.ID == "" {
			v.ID = fmt.Sprintf("%s:v%d", rec.ID, v.VersionNumber)
		}
		v.Stage = normalizeVersionStage(v.Stage)
		v.BlocksJSON = normalizeJSONOrDefault(v.BlocksJSON, "[]")
		v.ChaptersJSON = normalizeJSONOrDefault(v.ChaptersJSON, "[]")
		if v.SpokenWords <= 0 && v.Transcript != "" {
			v.SpokenWords = countSpokenWords(v.Transcript)
		}
		if v.EstSeconds <= 0 {
			v.EstSeconds = estimateSecondsFromWords(v.SpokenWords)
		}
		if v.DurationLabel == "" {
			v.DurationLabel = formatDurationLabel(v.EstSeconds)
		}
		if v.CreatedAt.IsZero() {
			v.CreatedAt = rec.UpdatedAt
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO public.youtube_script_versions (
				id, script_id, version_number, version_label, stage, source_script_id,
				title, duration_label, est_seconds, spoken_words, transcript,
				blocks_json, chapters_json, notes, created_at
			) VALUES (
				$1, $2, $3, $4, $5, $6,
				$7, $8, $9, $10, $11,
				$12, $13, $14, $15
			)
			ON CONFLICT (script_id, version_number) DO UPDATE SET
				version_label = EXCLUDED.version_label,
				stage = EXCLUDED.stage,
				source_script_id = EXCLUDED.source_script_id,
				title = EXCLUDED.title,
				duration_label = EXCLUDED.duration_label,
				est_seconds = EXCLUDED.est_seconds,
				spoken_words = EXCLUDED.spoken_words,
				transcript = EXCLUDED.transcript,
				blocks_json = EXCLUDED.blocks_json,
				chapters_json = EXCLUDED.chapters_json,
				notes = EXCLUDED.notes
		`,
			v.ID, v.ScriptID, v.VersionNumber, v.VersionLabel, v.Stage, v.SourceScriptID,
			v.Title, v.DurationLabel, v.EstSeconds, v.SpokenWords, v.Transcript,
			v.BlocksJSON, v.ChaptersJSON, v.Notes, v.CreatedAt,
		)
		if err != nil {
			return err
		}
	}

	if rec.Tags != nil {
		if _, err := tx.Exec(ctx, `DELETE FROM public.youtube_script_tags WHERE script_id = $1`, rec.ID); err != nil {
			return err
		}
		seenTags := make(map[string]bool, len(rec.Tags))
		for i := range rec.Tags {
			t := &rec.Tags[i]
			t.ScriptID = rec.ID
			tagNorm := strings.ToLower(strings.TrimSpace(t.Tag))
			if tagNorm == "" || seenTags[tagNorm] {
				continue
			}
			seenTags[tagNorm] = true
			if t.ID == "" {
				t.ID = fmt.Sprintf("%s:tag:%s", rec.ID, tagNorm)
			}
			if t.Color == "" {
				t.Color = "emerald"
			}
			if t.CreatedAt.IsZero() {
				t.CreatedAt = rec.UpdatedAt
			}
			_, err = tx.Exec(ctx, `
				INSERT INTO public.youtube_script_tags (id, script_id, tag, color, created_at)
				VALUES ($1, $2, $3, $4, $5)
				ON CONFLICT (script_id, tag) DO UPDATE SET color = EXCLUDED.color
			`, t.ID, t.ScriptID, t.Tag, t.Color, t.CreatedAt)
			if err != nil {
				return err
			}
		}
	}

	if rec.Bookmarks != nil {
		if _, err := tx.Exec(ctx, `DELETE FROM public.youtube_script_bookmarks WHERE script_id = $1`, rec.ID); err != nil {
			return err
		}
		for i := range rec.Bookmarks {
			b := &rec.Bookmarks[i]
			b.ScriptID = rec.ID
			if b.ID == "" {
				b.ID = fmt.Sprintf("%s:bm:%d", rec.ID, i+1)
			}
			if b.Color == "" {
				b.Color = "amber"
			}
			if b.CreatedAt.IsZero() {
				b.CreatedAt = rec.UpdatedAt
			}
			if b.UpdatedAt.IsZero() {
				b.UpdatedAt = rec.UpdatedAt
			}
			// Bookmark ids are global, so the update is fenced to this script:
			// an id another script owns must not rewrite that script's row.
			tag, err := tx.Exec(ctx, `
				INSERT INTO public.youtube_script_bookmarks (
					id, script_id, version_id, line_index, block_id, chapter_title,
					timestamp_label, excerpt, note, color, created_at, updated_at
				) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
				ON CONFLICT (id) DO UPDATE SET
					version_id = EXCLUDED.version_id,
					line_index = EXCLUDED.line_index,
					block_id = EXCLUDED.block_id,
					chapter_title = EXCLUDED.chapter_title,
					timestamp_label = EXCLUDED.timestamp_label,
					excerpt = EXCLUDED.excerpt,
					note = EXCLUDED.note,
					color = EXCLUDED.color,
					updated_at = EXCLUDED.updated_at
				WHERE youtube_script_bookmarks.script_id = EXCLUDED.script_id
			`,
				b.ID, b.ScriptID, b.VersionID, b.LineIndex, b.BlockID, b.ChapterTitle,
				b.TimestampLabel, b.Excerpt, b.Note, b.Color, b.CreatedAt, b.UpdatedAt,
			)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				return fmt.Errorf("bookmark %q belongs to another script", b.ID)
			}
		}
	}

	return nil
}

func (h *Handler) persistYouTubeEditorialScriptDB(ctx context.Context, previous, next *YouTubeScriptRecord) error {
	if previous == nil {
		return h.upsertScriptRecordDB(ctx, next)
	}
	if len(next.Versions) <= len(previous.Versions) {
		return fmt.Errorf("editorial version missing for %s", next.ID)
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var updatedAt time.Time
	if err := tx.QueryRow(ctx, `SELECT updated_at FROM public.youtube_scripts WHERE id = $1 FOR UPDATE`, previous.ID).Scan(&updatedAt); err != nil {
		return err
	}
	if !updatedAt.Equal(previous.UpdatedAt) {
		return fmt.Errorf("script changed while reconciling %s", previous.ID)
	}
	version := next.Versions[len(next.Versions)-1]
	tag, err := tx.Exec(ctx, `
		INSERT INTO public.youtube_script_versions (
			id, script_id, version_number, version_label, stage, source_script_id,
			title, duration_label, est_seconds, spoken_words, transcript,
			blocks_json, chapters_json, notes, created_at
		) VALUES (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11,
			$12, $13, $14, $15
		) ON CONFLICT DO NOTHING
	`, version.ID, version.ScriptID, version.VersionNumber, version.VersionLabel, version.Stage, version.SourceScriptID,
		version.Title, version.DurationLabel, version.EstSeconds, version.SpokenWords, version.Transcript,
		normalizeJSONOrDefault(version.BlocksJSON, "[]"), normalizeJSONOrDefault(version.ChaptersJSON, "[]"), version.Notes, version.CreatedAt)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("editorial version collided for %s", previous.ID)
	}
	if next.ActiveVersionID != previous.ActiveVersionID {
		_, err = tx.Exec(ctx, `
			UPDATE public.youtube_scripts SET
				title = $2, key_concept = $3, thumbnail_idea = $4, youtube_desc = $5,
				production_status = $6, active_version_id = $7, active_version_number = $8, updated_at = $9,
				metadata_json = $10
			WHERE id = $1
		`, next.ID, next.Title, next.KeyConcept, next.ThumbnailIdea, next.YouTubeDesc,
			next.ProductionStatus, next.ActiveVersionID, next.ActiveVersionNumber, next.UpdatedAt,
			normalizeJSONOrDefault(next.MetadataJSON, "{}"))
	} else {
		_, err = tx.Exec(ctx, `UPDATE public.youtube_scripts SET updated_at = $2, metadata_json = $3 WHERE id = $1`,
			next.ID, next.UpdatedAt, normalizeJSONOrDefault(next.MetadataJSON, "{}"))
	}
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// getScriptsList is the whole script library. With a database, a failed read
// is returned as an error: answering with the disk seed instead made a failed
// read look like the library, and the studio client prunes local scripts the
// server does not list.
func (h *Handler) getScriptsList(ctx context.Context) ([]*YouTubeScriptRecord, error) {
	if h.dbAvailable() {
		list, err := h.loadScriptsFromDB(ctx)
		if err != nil {
			return nil, err
		}
		root := youtubeStudioRootDir()
		h.youtubeDBSeedMu.Lock()
		alreadySeeded := h.youtubeDBSeededRoot == root
		h.youtubeDBSeedMu.Unlock()

		// The seed (and its legacy "origin" category repair) runs once per
		// process. A row still in "origin" after that is not a seed row the
		// repair can move, and re-running the seed for it re-parsed the whole
		// disk corpus on every library read.
		needsReseed := len(list) == 0 || !alreadySeeded
		if needsReseed {
			// Without the tombstones the seed would restore what an operator
			// deleted, so a failed read skips the seed this time round.
			deleted, err := h.loadScriptTombstones(ctx)
			if err != nil {
				return nil, err
			}
			existingByID := make(map[string]*YouTubeScriptRecord, len(list))
			for _, s := range list {
				existingByID[s.ID] = s
			}
			seeded := make([]*YouTubeScriptRecord, 0)
			for _, s := range buildSeedScriptsFromDisk() {
				if !deleted[s.ID] {
					seeded = append(seeded, s)
				}
			}
			insertedAny := false
			for _, s := range seeded {
				if prev, exists := existingByID[s.ID]; !exists {
					if err := h.upsertScriptRecordDB(ctx, s); err != nil {
						slog.Warn("admin: youtube studio script seed failed", "id", s.ID, "error", err)
					}
					insertedAny = true
				} else if seedCategoryNeedsRepair(prev, s) {
					prev.CategoryID = s.CategoryID
					prev.Series = s.Series
					if err := h.upsertScriptRecordDB(ctx, prev); err != nil {
						slog.Warn("admin: youtube studio script seed failed", "id", prev.ID, "error", err)
					}
					insertedAny = true
				}
			}
			if insertedAny {
				reloaded, err := h.loadScriptsFromDB(ctx)
				if err != nil {
					return nil, err
				}
				if len(reloaded) > 0 {
					list = reloaded
				}
			}
			if len(list) == 0 {
				return seeded, nil
			}
			existingIdxByID := make(map[string]int, len(list))
			for i, script := range list {
				existingIdxByID[script.ID] = i
			}
			for _, item := range loadYouTubeEditorialScripts() {
				index, exists := existingIdxByID[item.ID]
				if !exists && deleted[item.ID] {
					continue
				}
				var previous *YouTubeScriptRecord
				if exists {
					previous = list[index]
				}
				next, changed := reconcileYouTubeEditorialScript(previous, item, time.Now().UTC())
				if !changed || h.persistYouTubeEditorialScriptDB(ctx, previous, next) != nil {
					continue
				}
				if exists {
					list[index] = next
				} else {
					existingIdxByID[item.ID] = len(list)
					list = append(list, next)
				}
			}
			h.youtubeDBSeedMu.Lock()
			h.youtubeDBSeededRoot = root
			h.youtubeDBSeedMu.Unlock()
		}
		sortStudioScripts(list)
		return list, nil
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	out := make([]*YouTubeScriptRecord, 0, len(globalYouTubeMemStore.scripts))
	for _, s := range globalYouTubeMemStore.scripts {
		out = append(out, cloneScriptRecord(s))
	}
	sortStudioScripts(out)
	return out, nil
}

// seedCategoryNeedsRepair reports whether the restart seed may move a stored
// seed script into the seed's category. The repair exists for designation
// changes (the legacy "origin" category, a corpus re-mapping); it used to fire
// on any difference, and since the seed runs on every process start, a script
// an operator moved to another category in the Block Editor went back on the
// next deploy. It now moves only a legacy "origin" row or a row nobody has
// saved since it was seeded (updated_at still equals created_at).
func seedCategoryNeedsRepair(stored, seed *YouTubeScriptRecord) bool {
	if stored.CategoryID == seed.CategoryID {
		return false
	}
	return stored.CategoryID == "origin" || stored.UpdatedAt.Equal(stored.CreatedAt)
}

func sortStudioScripts(list []*YouTubeScriptRecord) {
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].IsStaged != list[j].IsStaged {
			return list[i].IsStaged
		}
		if list[i].IsPinned != list[j].IsPinned {
			return list[i].IsPinned
		}
		if list[i].IsBookmarked != list[j].IsBookmarked {
			return list[i].IsBookmarked
		}
		return list[i].ID < list[j].ID
	})
}

// saveScriptRecordIn writes rec. Inside withStudioLock q is the transaction;
// from the pool the write opens its own.
func (h *Handler) saveScriptRecordIn(ctx context.Context, q studioQuerier, rec *YouTubeScriptRecord) error {
	syncScriptMetadataStaged(rec)
	if h.dbAvailable() {
		// With a database the write is the save: a failure is reported, never
		// parked in process memory that the next read (from the database) ignores.
		if tx, ok := q.(pgx.Tx); ok {
			return writeScriptRecord(ctx, tx, rec)
		}
		return h.upsertScriptRecordDB(ctx, rec)
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	globalYouTubeMemStore.scripts[rec.ID] = cloneScriptRecord(rec)
	return nil
}
