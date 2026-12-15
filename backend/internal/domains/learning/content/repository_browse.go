package content

import (
	"context"
	"errors"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/sync/singleflight"
)

type browseTaxonomySnapshot struct {
	taxonomy BrowseTaxonomy
	cachedAt time.Time
}

var (
	browseTaxonomyCache atomic.Pointer[browseTaxonomySnapshot]
	browseCacheMu       sync.Mutex
	browseCacheVersion  uint64
	browseRepoSFGroup   singleflight.Group
)

func invalidateBrowseCache() {
	browseCacheMu.Lock()
	browseCacheVersion++
	browseTaxonomyCache.Store(nil)
	browseCacheMu.Unlock()
}

func browseCacheToken() uint64 {
	browseCacheMu.Lock()
	defer browseCacheMu.Unlock()
	return browseCacheVersion
}

func cachedBrowseTaxonomy() (*BrowseTaxonomy, bool) {
	snap := browseTaxonomyCache.Load()
	if snap == nil || time.Since(snap.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	cp := cloneBrowseTaxonomy(snap.taxonomy)
	return &cp, true
}

func storeBrowseTaxonomy(data *BrowseTaxonomy, token uint64) {
	if data == nil {
		return
	}
	cp := cloneBrowseTaxonomy(*data)
	browseCacheMu.Lock()
	defer browseCacheMu.Unlock()
	if browseCacheVersion != token {
		return
	}
	browseTaxonomyCache.Store(&browseTaxonomySnapshot{
		taxonomy: cp,
		cachedAt: time.Now(),
	})
}

// BrowseTaxonomy loads the assembled public browse payload from Postgres.
// An empty edited taxonomy is an authoritative empty catalog.
func (r *Repository) BrowseTaxonomy(ctx context.Context) (*BrowseTaxonomy, error) {
	if cached, ok := cachedBrowseTaxonomy(); ok {
		return cached, nil
	}
	token := browseCacheToken()
	loaded, err := joinPublicLoad(ctx, &browseRepoSFGroup, strconv.FormatUint(token, 10), func(ctx context.Context) (any, error) {
		if cached, ok := cachedBrowseTaxonomy(); ok {
			return cached, nil
		}
		data, err := r.loadBrowseTaxonomy(ctx, false)
		if err != nil {
			return nil, err
		}
		storeBrowseTaxonomy(data, token)
		if data == nil {
			return (*BrowseTaxonomy)(nil), nil
		}
		cp := cloneBrowseTaxonomy(*data)
		return &cp, nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.(*BrowseTaxonomy), nil
}

// AdminBrowseTaxonomy includes archived categories.
func (r *Repository) AdminBrowseTaxonomy(ctx context.Context) (*BrowseTaxonomy, error) {
	return r.loadBrowseTaxonomy(ctx, true)
}

// loadBrowseTaxonomy pipelines the four browse-taxonomy reads in a single pgx
// batch so one request checks out one connection and makes one network round-trip.
// Public callers prune references to archived categories in loadPublicBrowse.
func (r *Repository) loadBrowseTaxonomy(ctx context.Context, includeArchived bool) (*BrowseTaxonomy, error) {
	catQuery := `
		select id, title, coalesce(summary, ''), coalesce(description, ''),
		       coalesce(icon, ''), sort_order, item_mode, curriculum_contract,
		       (archived_at is not null)
		from public.browse_categories`
	if !includeArchived {
		catQuery += ` where archived_at is null`
	}
	catQuery += ` order by sort_order, id`

	trackQuery := `
		select id, title, coalesce(summary, ''), coalesce(icon, ''), sort_order
		from public.browse_tracks`
	if !includeArchived {
		trackQuery += ` where archived_at is null`
	}
	batch := &pgx.Batch{}
	batch.Queue(trackQuery + ` order by sort_order, id`)
	batch.Queue(`
		select track_id, category_id
		from public.browse_track_categories
		order by sort_order, category_id`)
	batch.Queue(catQuery)
	batch.Queue(`
		select category_id, course_id, topic_ids
		from public.browse_category_sources
		order by sort_order, course_id`)

	br := r.db.Pool().SendBatch(ctx, batch)
	defer br.Close()

	rows, err := br.Query()
	if err != nil {
		return nil, err
	}
	tracks := []BrowseTrack{}
	for rows.Next() {
		var t BrowseTrack
		if err := rows.Scan(&t.ID, &t.Title, &t.Summary, &t.Icon, &t.SortOrder); err != nil {
			rows.Close()
			return nil, err
		}
		t.CategoryIDs = []string{}
		tracks = append(tracks, t)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	memberships, err := br.Query()
	if err != nil {
		return nil, err
	}
	byTrack := make(map[string][]string, len(tracks))
	for memberships.Next() {
		var trackID, categoryID string
		if err := memberships.Scan(&trackID, &categoryID); err != nil {
			memberships.Close()
			return nil, err
		}
		byTrack[trackID] = append(byTrack[trackID], categoryID)
	}
	if err := memberships.Err(); err != nil {
		memberships.Close()
		return nil, err
	}
	memberships.Close()

	for i := range tracks {
		if ids, ok := byTrack[tracks[i].ID]; ok {
			tracks[i].CategoryIDs = ids
		}
	}

	catRows, err := br.Query()
	if err != nil {
		return nil, err
	}
	categories := []BrowseCategory{}
	index := make(map[string]int)
	for catRows.Next() {
		var c BrowseCategory
		var archived bool
		if err := catRows.Scan(&c.ID, &c.Title, &c.Summary, &c.Description, &c.Icon,
			&c.SortOrder, &c.ItemMode, &c.CurriculumContract, &archived); err != nil {
			catRows.Close()
			return nil, err
		}
		c.Archived = archived
		c.Sources = []BrowseCategorySource{}
		index[c.ID] = len(categories)
		categories = append(categories, c)
	}
	if err := catRows.Err(); err != nil {
		catRows.Close()
		return nil, err
	}
	catRows.Close()

	srcRows, err := br.Query()
	if err != nil {
		return nil, err
	}
	for srcRows.Next() {
		var categoryID, courseID string
		var topicIDs []string
		if err := srcRows.Scan(&categoryID, &courseID, &topicIDs); err != nil {
			srcRows.Close()
			return nil, err
		}
		i, ok := index[categoryID]
		if !ok {
			continue
		}
		src := BrowseCategorySource{CourseID: courseID}
		if len(topicIDs) > 0 {
			src.TopicIDs = topicIDs
		}
		categories[i].Sources = append(categories[i].Sources, src)
	}
	if err := srcRows.Err(); err != nil {
		srcRows.Close()
		return nil, err
	}
	srcRows.Close()

	if err := br.Close(); err != nil {
		return nil, err
	}
	return &BrowseTaxonomy{Tracks: tracks, Categories: categories}, nil
}

func (r *Repository) UpsertBrowseTrack(ctx context.Context, in BrowseTrackInput) (*BrowseTrack, error) {
	defer invalidateBrowseCache()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	_, err = tx.Exec(ctx, `
		insert into public.browse_tracks (id, title, summary, icon, sort_order)
		values ($1, $2, coalesce($3, ''), coalesce($4, ''), coalesce($5, 0))
		on conflict (id) do update set
		  title = excluded.title,
		  summary = excluded.summary,
		  icon = excluded.icon,
		  sort_order = excluded.sort_order,
		  updated_at = now()`,
		in.ID, in.Title, in.Summary, in.Icon, in.SortOrder)
	if err != nil {
		return nil, err
	}
	if in.CategoryIDs != nil {
		if err := replaceTrackCategories(ctx, tx, in.ID, in.CategoryIDs); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.getBrowseTrack(ctx, in.ID)
}

func (r *Repository) UpdateBrowseTrack(ctx context.Context, id string, in BrowseTrackInput) (*BrowseTrack, error) {
	defer invalidateBrowseCache()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	tag, err := tx.Exec(ctx, `
		update public.browse_tracks set
		  title = coalesce(nullif($2, ''), title),
		  summary = coalesce($3, summary),
		  icon = coalesce($4, icon),
		  sort_order = coalesce($5, sort_order),
		  updated_at = now()
		where id = $1`,
		id, in.Title, in.Summary, in.Icon, in.SortOrder)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, nil
	}
	if in.CategoryIDs != nil {
		if err := replaceTrackCategories(ctx, tx, id, in.CategoryIDs); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.getBrowseTrack(ctx, id)
}

func (r *Repository) DeleteBrowseTrack(ctx context.Context, id string) (bool, error) {
	defer invalidateBrowseCache()
	tag, err := r.db.Pool().Exec(ctx, `delete from public.browse_tracks where id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func replaceTrackCategories(ctx context.Context, tx pgx.Tx, trackID string, categoryIDs []string) error {
	// One round trip for the whole replace instead of one per row.
	batch := &pgx.Batch{}
	batch.Queue(`delete from public.browse_track_categories where track_id = $1`, trackID)
	for i, cid := range categoryIDs {
		if cid == "" {
			continue
		}
		batch.Queue(`
			insert into public.browse_track_categories (track_id, category_id, sort_order)
			values ($1, $2, $3)
			on conflict (track_id, category_id) do update set sort_order = excluded.sort_order`,
			trackID, cid, i)
	}
	return tx.SendBatch(ctx, batch).Close()
}

func (r *Repository) getBrowseTrack(ctx context.Context, id string) (*BrowseTrack, error) {
	var t BrowseTrack
	err := r.db.Pool().QueryRow(ctx, `
		select id, title, coalesce(summary, ''), coalesce(icon, ''), sort_order
		from public.browse_tracks
		where id = $1`, id).Scan(&t.ID, &t.Title, &t.Summary, &t.Icon, &t.SortOrder)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	t.CategoryIDs = []string{}
	memberships, err := r.db.Pool().Query(ctx, `
		select category_id
		from public.browse_track_categories
		where track_id = $1
		order by sort_order, category_id`, id)
	if err != nil {
		return nil, err
	}
	defer memberships.Close()
	for memberships.Next() {
		var categoryID string
		if err := memberships.Scan(&categoryID); err != nil {
			return nil, err
		}
		t.CategoryIDs = append(t.CategoryIDs, categoryID)
	}
	if err := memberships.Err(); err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *Repository) UpsertBrowseCategory(ctx context.Context, in BrowseCategoryInput) (*BrowseCategory, error) {
	defer invalidateBrowseCache()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	_, err = tx.Exec(ctx, `
		insert into public.browse_categories
		  (id, title, summary, description, icon, sort_order, item_mode, curriculum_contract)
		values ($1, $2, $3, $4, $5, coalesce($6, 0),
		        coalesce($7, 'problems'), coalesce($8, 'teach-practice-assess'))
		on conflict (id) do update set
		  title = excluded.title,
		  summary = excluded.summary,
		  description = excluded.description,
		  icon = excluded.icon,
		  sort_order = excluded.sort_order,
		  item_mode = coalesce($7, public.browse_categories.item_mode),
		  curriculum_contract = coalesce($8, public.browse_categories.curriculum_contract),
		  updated_at = now()`,
		in.ID, in.Title, in.Summary, in.Description, in.Icon, in.SortOrder,
		in.ItemMode, in.CurriculumContract)
	if err != nil {
		return nil, err
	}
	if in.Sources != nil {
		if err := replaceCategorySources(ctx, tx, in.ID, in.Sources); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.getBrowseCategory(ctx, in.ID)
}

func (r *Repository) UpdateBrowseCategory(ctx context.Context, id string, in BrowseCategoryInput) (*BrowseCategory, error) {
	defer invalidateBrowseCache()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	tag, err := tx.Exec(ctx, `
		update public.browse_categories set
		  title = coalesce(nullif($2, ''), title),
		  summary = coalesce($3, summary),
		  description = coalesce($4, description),
		  icon = coalesce($5, icon),
		  sort_order = coalesce($6, sort_order),
		  item_mode = coalesce($7, item_mode),
		  curriculum_contract = coalesce($8, curriculum_contract),
		  updated_at = now()
		where id = $1`,
		id, in.Title, in.Summary, in.Description, in.Icon, in.SortOrder,
		in.ItemMode, in.CurriculumContract)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, nil
	}
	if in.Sources != nil {
		if err := replaceCategorySources(ctx, tx, id, in.Sources); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.getBrowseCategory(ctx, id)
}

func (r *Repository) ArchiveBrowseCategory(ctx context.Context, id string) (bool, error) {
	defer invalidateBrowseCache()
	tag, err := r.db.Pool().Exec(ctx, `
		update public.browse_categories
		set archived_at = now(), updated_at = now()
		where id = $1 and archived_at is null`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) UnarchiveBrowseCategory(ctx context.Context, id string) (bool, error) {
	defer invalidateBrowseCache()
	tag, err := r.db.Pool().Exec(ctx, `
		update public.browse_categories
		set archived_at = null, updated_at = now()
		where id = $1 and archived_at is not null`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) DeleteBrowseCategory(ctx context.Context, id string) (bool, error) {
	defer invalidateBrowseCache()
	tag, err := r.db.Pool().Exec(ctx, `delete from public.browse_categories where id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func replaceCategorySources(ctx context.Context, tx pgx.Tx, categoryID string, sources []BrowseCategorySource) error {
	// One round trip for the whole replace instead of one per row.
	batch := &pgx.Batch{}
	batch.Queue(`delete from public.browse_category_sources where category_id = $1`, categoryID)
	for i, src := range sources {
		if src.CourseID == "" {
			continue
		}
		var topicIDs any
		if len(src.TopicIDs) > 0 {
			topicIDs = src.TopicIDs
		}
		batch.Queue(`
			insert into public.browse_category_sources (category_id, course_id, topic_ids, sort_order)
			values ($1, $2, $3, $4)`,
			categoryID, src.CourseID, topicIDs, i)
	}
	return tx.SendBatch(ctx, batch).Close()
}

func (r *Repository) getBrowseCategory(ctx context.Context, id string) (*BrowseCategory, error) {
	var c BrowseCategory
	var archived bool
	err := r.db.Pool().QueryRow(ctx, `
		select id, title, coalesce(summary, ''), coalesce(description, ''),
		       coalesce(icon, ''), sort_order, item_mode, curriculum_contract,
		       (archived_at is not null)
		from public.browse_categories
		where id = $1`, id).Scan(
		&c.ID, &c.Title, &c.Summary, &c.Description, &c.Icon,
		&c.SortOrder, &c.ItemMode, &c.CurriculumContract, &archived,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	c.Archived = archived
	c.Sources = []BrowseCategorySource{}
	srcRows, err := r.db.Pool().Query(ctx, `
		select course_id, topic_ids
		from public.browse_category_sources
		where category_id = $1
		order by sort_order, course_id`, id)
	if err != nil {
		return nil, err
	}
	defer srcRows.Close()
	for srcRows.Next() {
		var courseID string
		var topicIDs []string
		if err := srcRows.Scan(&courseID, &topicIDs); err != nil {
			return nil, err
		}
		src := BrowseCategorySource{CourseID: courseID}
		if len(topicIDs) > 0 {
			src.TopicIDs = topicIDs
		}
		c.Sources = append(c.Sources, src)
	}
	if err := srcRows.Err(); err != nil {
		return nil, err
	}
	return &c, nil
}
