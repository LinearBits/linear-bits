package youtubestudio

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// loadScriptsFromDB loads all scripts with their versions, tags, and bookmarks
// from a single read-only repeatable-read snapshot in PostgreSQL.
func (h *Handler) loadScriptsFromDB(ctx context.Context) ([]*YouTubeScriptRecord, error) {
	tx, err := h.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	rows, err := tx.Query(ctx, `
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

	vRows, err := tx.Query(ctx, scriptVersionsSelect+`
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

	tRows, err := tx.Query(ctx, scriptTagsSelect+`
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

	bRows, err := tx.Query(ctx, scriptBookmarksSelect+`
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

func deleteScriptRecordIn(ctx context.Context, q studioQuerier, id string) (bool, error) {
	if q != nil {
		tag, err := q.Exec(ctx, `DELETE FROM public.youtube_scripts WHERE id = $1`, id)
		if err != nil {
			return false, err
		}
		return tag.RowsAffected() > 0, nil
	}
	ensureMemStoreSeeded()
	globalYouTubeMemStore.mu.Lock()
	_, removed := globalYouTubeMemStore.scripts[id]
	delete(globalYouTubeMemStore.scripts, id)
	globalYouTubeMemStore.mu.Unlock()
	return removed, nil
}
