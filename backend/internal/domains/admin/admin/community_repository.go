package admin

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type communityComment struct {
	ID                 string     `json:"id"`
	EntityType         string     `json:"entityType"`
	EntityID           string     `json:"entityId"`
	ProfileID          *string    `json:"profileId"`
	AuthorEmail        string     `json:"authorEmail"`
	AuthorName         string     `json:"authorName"`
	Reaction           string     `json:"reaction"`
	Body               string     `json:"body"`
	CreatedAt          time.Time  `json:"createdAt"`
	EditedAt           *time.Time `json:"editedAt"`
	DeletedAt          *time.Time `json:"deletedAt"`
	DeletedByProfileID *string    `json:"deletedByProfileId"`
	// DeletedBySelf is true when the author removed their own comment.
	DeletedBySelf bool `json:"deletedBySelf"`
}

const communityCommentColumns = `c.id::text, c.entity_type, c.entity_id, c.profile_id::text,
  ''::text, ''::text, coalesce(c.reaction, ''), c.body,
  c.created_at, c.edited_at, c.deleted_at, c.deleted_by_profile_id::text`

type communityCommentFilter struct {
	q          string
	entityType string
	status     string
	profileID  string
}

type communityReactionRow struct {
	EntityType string           `json:"entityType"`
	EntityID   string           `json:"entityId"`
	Counts     map[string]int64 `json:"counts"`
	Total      int64            `json:"total"`
	LastAt     *time.Time       `json:"lastAt"`
}

type communityCommentStats struct {
	Total   int64 `json:"total"`
	Live    int64 `json:"live"`
	Deleted int64 `json:"deleted"`
	Last7d  int64 `json:"last7d"`
	Last30d int64 `json:"last30d"`
}

type communityReactionStats struct {
	OrbitTotal    int64 `json:"orbitTotal"`
	OrbitLast7d   int64 `json:"orbitLast7d"`
	ContentTotal  int64 `json:"contentTotal"`
	ContentLast7d int64 `json:"contentLast7d"`
}

type communityTopEntity struct {
	EntityType string `json:"entityType"`
	EntityID   string `json:"entityId"`
	Comments   int64  `json:"comments"`
	Reactions  int64  `json:"reactions"`
}

func communityCommentWhere(f communityCommentFilter, add func(any) string) string {
	where := []string{"true"}
	switch f.status {
	case "live":
		where = append(where, "c.deleted_at is null")
	case "deleted":
		where = append(where, "c.deleted_at is not null")
	}
	if f.entityType != "" {
		where = append(where, "c.entity_type = "+add(f.entityType))
	}
	if f.profileID != "" {
		where = append(where, "c.profile_id = "+add(f.profileID)+"::uuid")
	}
	if f.q != "" {
		p := add(likeContains(f.q))
		where = append(where, "(c.body ilike "+p+` escape '\'`+" or c.entity_id ilike "+p+` escape '\'`+" or p.email ilike "+p+` escape '\'`+")")
	}
	return strings.Join(where, " and ")
}

func scanCommunityComment(row interface{ Scan(...any) error }) (communityComment, error) {
	var c communityComment
	err := row.Scan(&c.ID, &c.EntityType, &c.EntityID, &c.ProfileID, &c.AuthorEmail, &c.AuthorName,
		&c.Reaction, &c.Body, &c.CreatedAt, &c.EditedAt, &c.DeletedAt, &c.DeletedByProfileID)
	c.DeletedBySelf = communityDeletedBySelf(c)
	return c, err
}

func communityDeletedBySelf(c communityComment) bool {
	return c.DeletedByProfileID != nil && c.ProfileID != nil && *c.DeletedByProfileID == *c.ProfileID
}

func (h *Handler) hydrateCommunityAuthors(ctx context.Context, comments []communityComment) error {
	idsMap := map[string]struct{}{}
	for _, c := range comments {
		if c.ProfileID != nil && *c.ProfileID != "" {
			idsMap[*c.ProfileID] = struct{}{}
		}
	}
	if len(idsMap) == 0 {
		return nil
	}
	ids := make([]string, 0, len(idsMap))
	for id := range idsMap {
		ids = append(ids, id)
	}
	summaries, err := h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), ids)
	if err != nil {
		return err
	}
	for i := range comments {
		if comments[i].ProfileID != nil {
			if s, ok := summaries[*comments[i].ProfileID]; ok {
				comments[i].AuthorEmail = s.Email
				comments[i].AuthorName = s.DisplayName
			}
		}
	}
	return nil
}

func (h *Handler) queryCommunityComments(ctx context.Context, table string, f communityCommentFilter, limit, offset int, count bool) ([]communityComment, int, error) {
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	from := ` from ` + table + ` c where ` +
		communityCommentWhere(f, add)
	total := 0
	if count {
		if err := h.db.Pool().QueryRow(ctx, `select count(*)`+from, args...).Scan(&total); err != nil {
			return nil, 0, err
		}
	}
	rows, err := h.db.Pool().Query(ctx, `select `+communityCommentColumns+from+
		` order by c.created_at desc, c.id desc limit `+add(limit)+` offset `+add(offset), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []communityComment{}
	for rows.Next() {
		c, err := scanCommunityComment(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if err := h.hydrateCommunityAuthors(ctx, out); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}

func (h *Handler) queryCommunityThread(ctx context.Context, table, entityType, entityID string) ([]communityComment, error) {
	rows, err := h.db.Pool().Query(ctx, `select `+communityCommentColumns+` from `+table+` c
where c.entity_type = $1 and c.entity_id = $2 and c.deleted_at is null
order by c.created_at desc, c.id desc limit $3`, entityType, entityID, communityThreadSize)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []communityComment{}
	for rows.Next() {
		c, err := scanCommunityComment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := h.hydrateCommunityAuthors(ctx, out); err != nil {
		return nil, err
	}
	return out, nil
}

func (h *Handler) queryCommunityOverview(ctx context.Context, contentTable string) (communityCommentStats, communityReactionStats, []communityTopEntity, error) {
	var c communityCommentStats
	if err := h.db.Pool().QueryRow(ctx, `select count(*),
  count(*) filter (where deleted_at is null),
  count(*) filter (where deleted_at is not null),
  count(*) filter (where created_at >= now() - interval '7 days'),
  count(*) filter (where created_at >= now() - interval '30 days')
from `+communityCommentTable).Scan(&c.Total, &c.Live, &c.Deleted, &c.Last7d, &c.Last30d); err != nil {
		return communityCommentStats{}, communityReactionStats{}, nil, err
	}
	var re communityReactionStats
	if err := h.db.Pool().QueryRow(ctx, `select count(*),
  count(*) filter (where created_at >= now() - interval '7 days') from `+communityOrbitTable).
		Scan(&re.OrbitTotal, &re.OrbitLast7d); err != nil {
		return communityCommentStats{}, communityReactionStats{}, nil, err
	}
	if contentTable != "" {
		if err := h.db.Pool().QueryRow(ctx, `select count(*),
  count(*) filter (where created_at >= now() - interval '7 days') from `+contentTable).
			Scan(&re.ContentTotal, &re.ContentLast7d); err != nil {
			return communityCommentStats{}, communityReactionStats{}, nil, err
		}
	}
	rows, err := h.db.Pool().Query(ctx, `with c as (
  select entity_type, entity_id, count(*) as n from `+communityCommentTable+`
  where deleted_at is null and created_at >= now() - interval '30 days' group by 1, 2
), r as (
  select entity_type, entity_id, count(*) as n from `+communityOrbitTable+`
  where created_at >= now() - interval '30 days' group by 1, 2
)
select coalesce(c.entity_type, r.entity_type), coalesce(c.entity_id, r.entity_id),
  coalesce(c.n, 0), coalesce(r.n, 0)
from c full outer join r on r.entity_type = c.entity_type and r.entity_id = c.entity_id
order by coalesce(c.n, 0) + coalesce(r.n, 0) desc, 1, 2
limit $1`, communityTopEntities)
	if err != nil {
		return communityCommentStats{}, communityReactionStats{}, nil, err
	}
	defer rows.Close()
	top := []communityTopEntity{}
	for rows.Next() {
		var t communityTopEntity
		if err := rows.Scan(&t.EntityType, &t.EntityID, &t.Comments, &t.Reactions); err != nil {
			return communityCommentStats{}, communityReactionStats{}, nil, err
		}
		top = append(top, t)
	}
	if err := rows.Err(); err != nil {
		return communityCommentStats{}, communityReactionStats{}, nil, err
	}
	return c, re, top, nil
}

func (h *Handler) queryCommunityReactions(ctx context.Context, table, entityType, search, sort string, page, size int) ([]communityReactionRow, int, error) {
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	where := []string{"true"}
	if entityType != "" {
		where = append(where, "entity_type = "+add(entityType))
	}
	if search != "" {
		where = append(where, "entity_id ilike "+add(likeContains(search))+` escape '\'`)
	}
	base := `from ` + table + ` where ` + strings.Join(where, " and ")
	var total int
	if err := h.db.Pool().QueryRow(ctx,
		`select count(*) from (select 1 `+base+` group by entity_type, entity_id) g`, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	order := "total desc, last_at desc"
	if sort == "recent" {
		order = "last_at desc, total desc"
	}
	rows, err := h.db.Pool().Query(ctx, `select entity_type, entity_id, counts, total, last_at from (
  select entity_type, entity_id,
    jsonb_object_agg(reaction, n) as counts, sum(n)::bigint as total, max(last_at) as last_at
  from (
    select entity_type, entity_id, reaction, count(*) as n, max(updated_at) as last_at `+base+`
    group by entity_type, entity_id, reaction
  ) per_reaction
  group by entity_type, entity_id
) agg order by `+order+`, entity_type, entity_id limit `+add(size)+` offset `+add((page-1)*size), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := []communityReactionRow{}
	for rows.Next() {
		var row communityReactionRow
		if err := rows.Scan(&row.EntityType, &row.EntityID, &row.Counts, &row.Total, &row.LastAt); err != nil {
			return nil, 0, err
		}
		if row.Counts == nil {
			row.Counts = map[string]int64{}
		}
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

var (
	errCommunityCommentNotFound       = errors.New("community comment not found")
	errCommunityCommentNotDeleted     = errors.New("comment is not deleted")
	errCommunityCommentAuthorErased   = errors.New("author account was erased")
	errCommunityCommentRemovedBySelf  = errors.New("author removed this comment")
	errCommunityCommentAlreadyDeleted = errors.New("comment is already deleted")
	errCommunityAuditFailed           = errors.New("community audit failed")
)

func (h *Handler) queryCommunityCommentByID(ctx context.Context, table, id string) (communityComment, error) {
	c, err := scanCommunityComment(h.db.Pool().QueryRow(ctx, `select `+communityCommentColumns+
		` from `+table+` c where c.id = $1::uuid`, id))
	if err != nil {
		return c, err
	}
	slice := []communityComment{c}
	if err := h.hydrateCommunityAuthors(ctx, slice); err != nil {
		return c, err
	}
	return slice[0], nil
}

func (h *Handler) mutateCommunityCommentTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	table, id, reason string,
	restore bool,
) (communityComment, error) {
	var zero communityComment
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return zero, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	before, err := scanCommunityComment(tx.QueryRow(ctx, `select `+communityCommentColumns+
		` from `+table+` c where c.id = $1::uuid for update of c`, id))
	if database.IsNoRows(err) {
		return zero, errCommunityCommentNotFound
	}
	if err != nil {
		return zero, err
	}
	if restore && before.DeletedAt == nil {
		return zero, errCommunityCommentNotDeleted
	}
	// Only account erasure clears the author; its comments stay down.
	if restore && before.ProfileID == nil {
		return zero, errCommunityCommentAuthorErased
	}
	if restore && before.DeletedBySelf {
		moderated, err := audit.WasCommentLastRemovedByModeration(ctx, tx, id, auditCommunityCommentDelete, auditCommunityCommentRestore, *before.DeletedAt)
		if err != nil {
			return zero, err
		}
		if !moderated {
			return zero, errCommunityCommentRemovedBySelf
		}
	}
	if !restore && before.DeletedAt != nil {
		return zero, errCommunityCommentAlreadyDeleted
	}
	set := `deleted_at = now(), deleted_by_profile_id = $2::uuid`
	if restore {
		set = `deleted_at = null, deleted_by_profile_id = null`
	}
	args := []any{id}
	if !restore {
		args = append(args, actor.ID)
	}
	if _, err := tx.Exec(ctx, `update `+table+` set `+set+` where id = $1::uuid`, args...); err != nil {
		return zero, err
	}
	after, err := scanCommunityComment(tx.QueryRow(ctx, `select `+communityCommentColumns+
		` from `+table+` c where c.id = $1::uuid`, id))
	if err != nil {
		return zero, err
	}
	if before.ProfileID != nil {
		if summaries, sErr := h.h1.Profiles.ProfileSummariesByIDs(ctx, tx, []string{*before.ProfileID}); sErr == nil {
			if s, ok := summaries[*before.ProfileID]; ok {
				before.AuthorEmail, before.AuthorName = s.Email, s.DisplayName
				after.AuthorEmail, after.AuthorName = s.Email, s.DisplayName
			}
		}
	}
	if !restore {
		after.DeletedBySelf = false
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(map[string]any{"comment": after, "reason": reason})
	action, summary := auditCommunityCommentDelete,
		"Removed a learner comment on "+before.EntityType+" "+before.EntityID+": "+reason
	if restore {
		action, summary = auditCommunityCommentRestore,
			"Restored a learner comment on "+before.EntityType+" "+before.EntityID+": "+reason
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: action, Resource: "orbit_comments", RecordID: id,
		Summary: clipSystemText(summary, systemMessageRunes), Before: beforeJSON, After: afterJSON,
	}); err != nil {
		return zero, errors.Join(errCommunityAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return zero, err
	}
	return after, nil
}
