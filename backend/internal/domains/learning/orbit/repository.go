package orbit

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

// Store is the persistence surface the handlers need. *Repository implements
// it; the seam keeps handler tests free of a live Postgres.
type Store interface {
	UpsertReaction(ctx context.Context, entityType, entityID, profileID, reaction string) error
	DeleteReaction(ctx context.Context, entityType, entityID, profileID string) error
	// Levels returns reaction → count for one entity. Missing reactions are
	// absent, not zero; levels() fills the shells in for the wire.
	Levels(ctx context.Context, entityType, entityID string) (map[string]int, error)
	// MyReaction is "" when the profile has not reacted.
	MyReaction(ctx context.Context, entityType, entityID, profileID string) (string, error)
	// Electrons returns up to perShell reactors per shell, newest first, plus
	// the per-shell count of reactors left out.
	Electrons(ctx context.Context, entityType, entityID string, perShell int) ([]Electron, map[string]int, error)
	ListComments(ctx context.Context, entityType, entityID string, before time.Time, beforeID string, limit int) ([]Comment, error)
	CountComments(ctx context.Context, entityType, entityID string) (int, error)
	// ListCommentsByAuthor returns one profile's live comments across every
	// entity, newest first, paged by the same cursor as ListComments.
	ListCommentsByAuthor(ctx context.Context, profileID string, before time.Time, beforeID string, limit int) ([]Comment, error)
	// InsertCommentWithinBudget inserts the comment unless its author already
	// has `budget` comments since `since` (deleted ones count, or deleting is a
	// way around it), which it answers with ErrCommentBudget. The count and the
	// insert are one unit: checked apart, concurrent posts all passed the count.
	// With vote the reaction is upserted in the same unit, so a refused post
	// leaves the author's vote where it was.
	InsertCommentWithinBudget(ctx context.Context, entityType, entityID, profileID, reaction, body string, vote bool, since time.Time, budget int) (Comment, error)
	// GetComment returns ErrNotFound for a missing or deleted comment.
	GetComment(ctx context.Context, id string) (Comment, error)
	// UpdateComment edits a live comment the profile owns; anything else is
	// ErrNotFound so a stranger's comment id reads as nonexistent.
	UpdateComment(ctx context.Context, id, profileID, body string) (Comment, error)
	// SoftDeleteComment marks a live comment deleted. With ownerOnly the row
	// must belong to actorProfileID; a moderator passes false.
	SoftDeleteComment(ctx context.Context, id, actorProfileID string, ownerOnly bool) (bool, error)
	// RecentCommentCount is the author's live-or-deleted comment count since
	// `since` — the write budget counts deleted rows too, or deleting is a
	// way around it.
	RecentCommentCount(ctx context.Context, profileID string, since time.Time) (int, error)
	// EntityVisible reports whether a vote or comment may land on the entity:
	// it exists and is live where learners can reach it.
	EntityVisible(ctx context.Context, entityType, entityID string) (bool, error)
}

// Repository is the pgx-backed Store for orbit reactions & comments.
type Repository struct {
	db                  *database.DB
	isBundledArticle    func(slug string) bool
	planTemplateVisible func(ctx context.Context, id string) (bool, error)
	catalogVisible      func(ctx context.Context, kind, id string) (bool, error)
	articleStatus       func(ctx context.Context, slug string) (string, bool, error)
	profiles            ProfilePort
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

var _ Store = (*Repository)(nil)

const commentColumns = `
  c.id::text, c.entity_type, c.entity_id, coalesce(c.profile_id::text, ''),
  coalesce(c.reaction, ''), c.body, c.created_at, c.edited_at`

func scanComment(row pgx.Row) (Comment, error) {
	var (
		out      Comment
		authorID string
		editedAt *time.Time
	)
	err := row.Scan(
		&out.ID, &out.EntityType, &out.EntityID, &authorID,
		&out.Reaction, &out.Body, &out.CreatedAt, &editedAt,
	)
	if err != nil {
		return Comment{}, err
	}
	out.CreatedAt = out.CreatedAt.UTC()
	if editedAt != nil {
		t := editedAt.UTC()
		out.EditedAt = &t
	}
	if authorID != "" {
		out.authorID = authorID
		out.Author = &Author{ProfileID: authorID}
	}
	return out, nil
}

// EntityVisible checks an id against its id space before a write: a published,
// live catalog item (a memory room is keyed by its item), course, topic or
// study-plan template, or a published article. A made-up id or a draft would
// otherwise grow a thread, and a vote row per author, that no page reaches.
// Scenes vote in content_reactions, so no orbit write lands on one.
func (r *Repository) EntityVisible(ctx context.Context, entityType, entityID string) (bool, error) {
	switch entityType {
	case EntityItem, EntityMemoryRoom, EntityCourse, EntityTopic:
		if r.catalogVisible == nil {
			return false, errors.New("orbit catalog visibility port not configured")
		}
		return r.catalogVisible(ctx, entityType, entityID)
	case EntityPlanTemplate:
		if r.planTemplateVisible == nil {
			return false, nil
		}
		return r.planTemplateVisible(ctx, entityID)
	case EntityArticle:
		if r.articleStatus == nil {
			return false, errors.New("orbit article status port not configured")
		}
		status, found, err := r.articleStatus(ctx, entityID)
		if err != nil {
			return false, err
		}
		if !found {
			if r.isBundledArticle != nil {
				return r.isBundledArticle(entityID), nil
			}
			return false, nil
		}
		return status == "published", nil
	default:
		return false, nil
	}
}

func (r *Repository) UpsertReaction(ctx context.Context, entityType, entityID, profileID, reaction string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, upsertReactionSQL, entityType, entityID, uid, reaction)
	return err
}

const upsertReactionSQL = `
insert into public.orbit_reactions (entity_type, entity_id, profile_id, reaction)
values ($1, $2, $3, $4)
on conflict (entity_type, entity_id, profile_id)
do update set reaction = excluded.reaction, updated_at = now()`

func (r *Repository) DeleteReaction(ctx context.Context, entityType, entityID, profileID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
delete from public.orbit_reactions
where entity_type = $1 and entity_id = $2 and profile_id = $3`,
		entityType, entityID, uid)
	return err
}

func (r *Repository) Levels(ctx context.Context, entityType, entityID string) (map[string]int, error) {
	rows, err := r.db.Pool().Query(ctx, `
select reaction, count(*)::int
from public.orbit_reactions
where entity_type = $1 and entity_id = $2
group by reaction`, entityType, entityID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var reaction string
		var count int
		if err := rows.Scan(&reaction, &count); err != nil {
			return nil, err
		}
		out[reaction] = count
	}
	return out, rows.Err()
}

func (r *Repository) MyReaction(ctx context.Context, entityType, entityID, profileID string) (string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	var reaction string
	err = r.db.Pool().QueryRow(ctx, `
select reaction from public.orbit_reactions
where entity_type = $1 and entity_id = $2 and profile_id = $3`,
		entityType, entityID, uid).Scan(&reaction)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return reaction, err
}

// Electrons ranks reactors within each shell so one busy shell cannot crowd
// the others out of the cap, and rides each reactor's latest live comment
// along for the hover card.
func (r *Repository) Electrons(ctx context.Context, entityType, entityID string, perShell int) ([]Electron, map[string]int, error) {
	if perShell <= 0 {
		perShell = electronsPerShell
	}
	if r.profiles == nil {
		return nil, nil, errors.New("orbit profile port not configured")
	}
	rows, err := r.db.Pool().Query(ctx, `
with ranked as (
  select x.profile_id, x.reaction, x.updated_at,
         row_number() over (partition by x.reaction order by x.updated_at desc, x.profile_id) as rn,
         count(*) over (partition by x.reaction)::int as shell_total
  from public.orbit_reactions x
  where x.entity_type = $1 and x.entity_id = $2
)
select k.profile_id::text, k.reaction, k.updated_at, k.shell_total,
       coalesce(c.id::text, ''), coalesce(left(c.body, $4), '')
from ranked k
left join lateral (
  select c.id, c.body
  from public.orbit_comments c
  where c.entity_type = $1 and c.entity_id = $2
    and c.profile_id = k.profile_id and c.deleted_at is null
  order by c.created_at desc
  limit 1
) c on true
where k.rn <= $3
order by k.reaction, k.updated_at desc, k.profile_id`,
		entityType, entityID, int32(perShell), int32(excerptChars))
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	raw := make([]Electron, 0, perShell)
	ids := make([]string, 0, perShell)
	totals := map[string]int{}
	for rows.Next() {
		var e Electron
		var total int
		if err := rows.Scan(&e.ProfileID, &e.Reaction, &e.ReactedAt, &total, &e.CommentID, &e.Excerpt); err != nil {
			return nil, nil, err
		}
		e.ReactedAt = e.ReactedAt.UTC()
		totals[e.Reaction] = total
		ids = append(ids, e.ProfileID)
		raw = append(raw, e)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	summaries, err := r.profiles.SummariesByIDs(ctx, ids)
	if err != nil {
		return nil, nil, err
	}
	electrons := make([]Electron, 0, len(raw))
	seen := map[string]int{}
	for _, e := range raw {
		s, ok := summaries[e.ProfileID]
		if !ok {
			continue
		}
		e.DisplayName = clipRunes(s.DisplayName, identitykit.MaxDisplayNameRunes)
		e.AvatarSeed = clipRunes(s.AvatarSeed, identitykit.MaxAvatarSeedRunes)
		seen[e.Reaction]++
		electrons = append(electrons, e)
	}
	overflow := map[string]int{}
	for reaction, total := range totals {
		if extra := total - seen[reaction]; extra > 0 {
			overflow[reaction] = extra
		}
	}
	return electrons, overflow, nil
}

func (r *Repository) ListComments(ctx context.Context, entityType, entityID string, before time.Time, beforeID string, limit int) ([]Comment, error) {
	if limit <= 0 || limit > maxCommentsPage {
		limit = defaultCommentsPage
	}
	var cursor *time.Time
	if !before.IsZero() {
		cursor = &before
	}
	var cursorID *string
	if cursor != nil && beforeID != "" {
		cursorID = &beforeID
	}
	rows, err := r.db.Pool().Query(ctx, `
select`+commentColumns+`
from public.orbit_comments c
where c.entity_type = $1 and c.entity_id = $2 and c.deleted_at is null
  and (
    $3::timestamptz is null
    or c.created_at < $3::timestamptz
    or ($5::text is not null and c.created_at = $3::timestamptz and c.id::text < $5::text)
  )
order by c.created_at desc, c.id desc
limit $4`, entityType, entityID, cursor, int32(limit), cursorID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Comment, 0, limit)
	for rows.Next() {
		comment, err := scanComment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, comment)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := r.hydrateComments(ctx, out); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) ListCommentsByAuthor(ctx context.Context, profileID string, before time.Time, beforeID string, limit int) ([]Comment, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > maxCommentsPage {
		limit = defaultCommentsPage
	}
	var cursor *time.Time
	if !before.IsZero() {
		cursor = &before
	}
	var cursorID *string
	if cursor != nil && beforeID != "" {
		cursorID = &beforeID
	}
	rows, err := r.db.Pool().Query(ctx, `
select`+commentColumns+`
from public.orbit_comments c
where c.profile_id = $1 and c.deleted_at is null
  and (
    $3::timestamptz is null
    or c.created_at < $3::timestamptz
    or ($4::text is not null and c.created_at = $3::timestamptz and c.id::text < $4::text)
  )
order by c.created_at desc, c.id desc
limit $2`, uid, int32(limit), cursor, cursorID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Comment, 0, limit)
	for rows.Next() {
		comment, err := scanComment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, comment)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := r.hydrateComments(ctx, out); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) CountComments(ctx context.Context, entityType, entityID string) (int, error) {
	var count int
	err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.orbit_comments
where entity_type = $1 and entity_id = $2 and deleted_at is null`,
		entityType, entityID).Scan(&count)
	return count, err
}

var insertCommentSQL = `
with c as (
  insert into public.orbit_comments (entity_type, entity_id, profile_id, reaction, body)
  values ($1, $2, $3, nullif($4, ''), $5)
  returning *
)
select` + commentColumns + `
from c`

// InsertComment writes a comment with no budget check (fixtures and backfills).
func (r *Repository) InsertComment(ctx context.Context, entityType, entityID, profileID, reaction, body string) (Comment, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return Comment{}, err
	}
	c, err := scanComment(r.db.Pool().QueryRow(ctx, insertCommentSQL, entityType, entityID, uid, reaction, body))
	if err != nil {
		return Comment{}, err
	}
	return r.hydrateComment(ctx, c)
}

func (r *Repository) InsertCommentWithinBudget(ctx context.Context, entityType, entityID, profileID, reaction, body string, vote bool, since time.Time, budget int) (Comment, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return Comment{}, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return Comment{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('orbit-comment-budget:' || $1::uuid::text, 0))`, uid); err != nil {
		return Comment{}, err
	}
	var recent int
	if err := tx.QueryRow(ctx, `
select count(*)::int from public.orbit_comments
where profile_id = $1 and created_at > $2`, uid, since).Scan(&recent); err != nil {
		return Comment{}, err
	}
	if recent >= budget {
		return Comment{}, ErrCommentBudget
	}
	if vote {
		if _, err := tx.Exec(ctx, upsertReactionSQL, entityType, entityID, uid, reaction); err != nil {
			return Comment{}, err
		}
	}
	comment, err := scanComment(tx.QueryRow(ctx, insertCommentSQL, entityType, entityID, uid, reaction, body))
	if err != nil {
		return Comment{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Comment{}, err
	}
	return r.hydrateComment(ctx, comment)
}

func (r *Repository) GetComment(ctx context.Context, id string) (Comment, error) {
	cid, ok := database.ResourceUUID(id)
	if !ok {
		return Comment{}, ErrNotFound
	}
	comment, err := scanComment(r.db.Pool().QueryRow(ctx, `
select`+commentColumns+`
from public.orbit_comments c
where c.id = $1 and c.deleted_at is null`, cid))
	if errors.Is(err, pgx.ErrNoRows) {
		return Comment{}, ErrNotFound
	}
	if err != nil {
		return Comment{}, err
	}
	return r.hydrateComment(ctx, comment)
}

func (r *Repository) UpdateComment(ctx context.Context, id, profileID, body string) (Comment, error) {
	cid, ok := database.ResourceUUID(id)
	if !ok {
		return Comment{}, ErrNotFound
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return Comment{}, err
	}
	comment, err := scanComment(r.db.Pool().QueryRow(ctx, `
with c as (
  update public.orbit_comments
  set body = $3, edited_at = now()
  where id = $1 and profile_id = $2 and deleted_at is null
  returning *
)
select`+commentColumns+`
from c`, cid, uid, body))
	if errors.Is(err, pgx.ErrNoRows) {
		return Comment{}, ErrNotFound
	}
	if err != nil {
		return Comment{}, err
	}
	return r.hydrateComment(ctx, comment)
}

func (r *Repository) SoftDeleteComment(ctx context.Context, id, actorProfileID string, ownerOnly bool) (bool, error) {
	cid, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	uid, err := database.ParseUUID(actorProfileID)
	if err != nil {
		return false, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
update public.orbit_comments
set deleted_at = now(), deleted_by_profile_id = $2
where id = $1 and deleted_at is null
  and ($3::boolean = false or profile_id = $2)`, cid, uid, ownerOnly)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) RecentCommentCount(ctx context.Context, profileID string, since time.Time) (int, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	var count int
	err = r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.orbit_comments
where profile_id = $1 and created_at > $2`, uid, since).Scan(&count)
	return count, err
}
