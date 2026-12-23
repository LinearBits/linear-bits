package youtubestudio

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

func (h *Handler) listResourcesDB(ctx context.Context) ([]*YouTubeResourceRecord, *time.Time, error) {
	pool := h.db.Pool()
	var seededAt *time.Time
	err := pool.QueryRow(ctx, `SELECT seeded_at FROM public.youtube_studio_resource_meta WHERE singleton`).Scan(&seededAt)
	if errors.Is(err, pgx.ErrNoRows) {
		seededAt = nil
	} else if err != nil {
		return nil, nil, err
	}
	rows, err := pool.Query(ctx, `
		SELECT id, name, url, lane, summary, license_note, source_url, source_forge, sort_order, archived_at, updated_at
		FROM public.youtube_studio_resources
		ORDER BY sort_order ASC, name ASC, id ASC
	`)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	list := []*YouTubeResourceRecord{}
	for rows.Next() {
		rec := &YouTubeResourceRecord{}
		var sourceURL, sourceForge string
		if err := rows.Scan(&rec.ID, &rec.Name, &rec.URL, &rec.Lane, &rec.Summary, &rec.License, &sourceURL, &sourceForge, &rec.SortOrder, &rec.ArchivedAt, &rec.UpdatedAt); err != nil {
			return nil, nil, err
		}
		if sourceURL != "" {
			rec.Source = &YouTubeResourceSource{URL: sourceURL, Forge: sourceForge}
		}
		list = append(list, rec)
	}
	return list, seededAt, rows.Err()
}

// seedResourcesDB applies the seed once per database; applied reports whether
// this call was the one that did.
func (h *Handler) seedResourcesDB(ctx context.Context, items []*YouTubeResourceRecord) (list []*YouTubeResourceRecord, seededAt *time.Time, applied bool, err error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `
		INSERT INTO public.youtube_studio_resource_meta (singleton, seeded_at)
		VALUES (TRUE, NULL)
		ON CONFLICT (singleton) DO NOTHING
	`); err != nil {
		return nil, nil, false, err
	}
	if err := tx.QueryRow(ctx, `SELECT seeded_at FROM public.youtube_studio_resource_meta WHERE singleton FOR UPDATE`).Scan(&seededAt); err != nil {
		return nil, nil, false, err
	}
	if seededAt == nil {
		now := time.Now().UTC()
		for _, rec := range items {
			if rec == nil {
				continue
			}
			sourceURL, sourceForge := "", ""
			if rec.Source != nil {
				sourceURL = rec.Source.URL
				sourceForge = rec.Source.Forge
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO public.youtube_studio_resources (
					id, name, url, lane, summary, license_note, source_url, source_forge, sort_order, updated_at
				) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
				ON CONFLICT (id) DO NOTHING
			`, rec.ID, rec.Name, rec.URL, rec.Lane, rec.Summary, rec.License, sourceURL, sourceForge, rec.SortOrder, rec.UpdatedAt); err != nil {
				return nil, nil, false, err
			}
		}
		if _, err := tx.Exec(ctx, `UPDATE public.youtube_studio_resource_meta SET seeded_at = $1 WHERE singleton`, now); err != nil {
			return nil, nil, false, err
		}
		seededAt = &now
		applied = true
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, false, err
	}
	list, seededAt, err = h.listResourcesDB(ctx)
	return list, seededAt, applied, err
}

func (h *Handler) insertResourceDB(ctx context.Context, rec *YouTubeResourceRecord) (*YouTubeResourceRecord, error) {
	if rec.ID == "" {
		rec.ID = newResourceID(rec.Name)
	}
	sourceURL, sourceForge := "", ""
	if rec.Source != nil {
		sourceURL = rec.Source.URL
		sourceForge = rec.Source.Forge
	}
	for attempt := 0; attempt < 3; attempt++ {
		_, err := h.db.Pool().Exec(ctx, `
			INSERT INTO public.youtube_studio_resources (
				id, name, url, lane, summary, license_note, source_url, source_forge, sort_order, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		`, rec.ID, rec.Name, rec.URL, rec.Lane, rec.Summary, rec.License, sourceURL, sourceForge, rec.SortOrder, rec.UpdatedAt)
		if err == nil {
			return cloneResource(rec), nil
		}
		if strings.Contains(err.Error(), "duplicate key") {
			rec.ID = newResourceID(rec.Name)
			continue
		}
		return nil, err
	}
	return nil, errors.New("could not save the link")
}

func (h *Handler) updateResourceDB(ctx context.Context, rec *YouTubeResourceRecord, sortOrder *int, archived *bool) (*YouTubeResourceRecord, error) {
	sourceURL, sourceForge := "", ""
	if rec.Source != nil {
		sourceURL = rec.Source.URL
		sourceForge = rec.Source.Forge
	}
	// sortOrder NULL keeps the stored order. archived NULL keeps the stored
	// archive state; true keeps the first archive time; false restores the
	// link. updated_at moves only when the link itself changed, so an archive
	// or restore never re-dates it.
	err := h.db.Pool().QueryRow(ctx, `
		UPDATE public.youtube_studio_resources
		SET name = $2, url = $3, lane = $4, summary = $5, license_note = $6,
		    source_url = $7, source_forge = $8, sort_order = COALESCE($9::int, sort_order),
		    updated_at = CASE
		        WHEN (name, url, lane, summary, license_note, source_url, source_forge, sort_order)
		             IS NOT DISTINCT FROM ($2, $3, $4, $5, $6, $7, $8, COALESCE($9::int, sort_order)) THEN updated_at
		        ELSE $10
		    END,
		    archived_at = CASE
		        WHEN $11::boolean IS NULL THEN archived_at
		        WHEN $11::boolean THEN COALESCE(archived_at, $10)
		        ELSE NULL
		    END
		WHERE id = $1
		RETURNING sort_order, archived_at, updated_at
	`, rec.ID, rec.Name, rec.URL, rec.Lane, rec.Summary, rec.License, sourceURL, sourceForge, sortOrder, rec.UpdatedAt, archived).Scan(&rec.SortOrder, &rec.ArchivedAt, &rec.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errors.New("missing")
	}
	if err != nil {
		return nil, err
	}
	return cloneResource(rec), nil
}

func (h *Handler) nextResourceSort(ctx context.Context) int {
	if h.dbAvailable() {
		var maxOrder int
		err := h.db.Pool().QueryRow(ctx, `SELECT COALESCE(MAX(sort_order) + 1, 0) FROM public.youtube_studio_resources`).Scan(&maxOrder)
		if err == nil {
			return maxOrder
		}
	}
	return nextResourceSortMem()
}

func (h *Handler) deleteResourceDB(ctx context.Context, id string) (bool, error) {
	tag, err := h.db.Pool().Exec(ctx, `DELETE FROM public.youtube_studio_resources WHERE id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}
