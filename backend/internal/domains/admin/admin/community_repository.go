package admin

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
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

func fromOrbitComment(r H2OrbitCommentRow) communityComment {
	c := communityComment{
		ID: r.ID, EntityType: r.EntityType, EntityID: r.EntityID, ProfileID: r.ProfileID,
		Reaction: r.Reaction, Body: r.Body, CreatedAt: r.CreatedAt, EditedAt: r.EditedAt,
		DeletedAt: r.DeletedAt, DeletedByProfileID: r.DeletedByProfileID,
	}
	c.DeletedBySelf = communityDeletedBySelf(c)
	return c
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

func (h *Handler) queryCommunityComments(ctx context.Context, f communityCommentFilter, limit, offset int, count bool) ([]communityComment, int, error) {
	if h.h2.Orbit == nil {
		return nil, 0, errH2PortsUnavailable
	}
	like := ""
	if f.q != "" {
		like = likeContains(f.q)
	}
	rows, total, err := h.h2.Orbit.ListComments(ctx, H2OrbitCommentFilter{
		Like: like, EntityType: f.entityType, Status: f.status, ProfileID: f.profileID,
	}, limit, offset, count)
	if err != nil {
		return nil, 0, err
	}
	out := make([]communityComment, len(rows))
	for i, r := range rows {
		out[i] = fromOrbitComment(r)
	}
	if err := h.hydrateCommunityAuthors(ctx, out); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}

func (h *Handler) queryCommunityThread(ctx context.Context, entityType, entityID string) ([]communityComment, error) {
	if h.h2.Orbit == nil {
		return nil, errH2PortsUnavailable
	}
	rows, err := h.h2.Orbit.ListThread(ctx, entityType, entityID, communityThreadSize)
	if err != nil {
		return nil, err
	}
	out := make([]communityComment, len(rows))
	for i, r := range rows {
		out[i] = fromOrbitComment(r)
	}
	if err := h.hydrateCommunityAuthors(ctx, out); err != nil {
		return nil, err
	}
	return out, nil
}

func (h *Handler) queryCommunityOverview(ctx context.Context) (communityCommentStats, communityReactionStats, []communityTopEntity, error) {
	if h.h2.Orbit == nil || h.h2.Learning == nil {
		return communityCommentStats{}, communityReactionStats{}, nil, errH2PortsUnavailable
	}
	cs, orbitTotal, orbitLast7d, topRows, err := h.h2.Orbit.QueryOverview(ctx, communityTopEntities)
	if err != nil {
		return communityCommentStats{}, communityReactionStats{}, nil, err
	}
	c := communityCommentStats{
		Total: cs.Total, Live: cs.Live, Deleted: cs.Deleted, Last7d: cs.Last7d, Last30d: cs.Last30d,
	}
	re := communityReactionStats{OrbitTotal: orbitTotal, OrbitLast7d: orbitLast7d}
	if avail, total, last7d, err := h.h2.Learning.QueryContentReactionStats(ctx); err != nil {
		return communityCommentStats{}, communityReactionStats{}, nil, err
	} else if avail {
		re.ContentTotal = total
		re.ContentLast7d = last7d
	}
	top := make([]communityTopEntity, len(topRows))
	for i, t := range topRows {
		top[i] = communityTopEntity{
			EntityType: t.EntityType, EntityID: t.EntityID, Comments: t.Comments, Reactions: t.Reactions,
		}
	}
	return c, re, top, nil
}

func (h *Handler) queryCommunityReactions(ctx context.Context, kind, entityType, search, sort string, page, size int) ([]communityReactionRow, int, bool, error) {
	like := ""
	if search != "" {
		like = likeContains(search)
	}
	var rows []H2ReactionRow
	var total int
	var err error
	if kind == communityKindContent {
		if h.h2.Learning == nil {
			return nil, 0, false, errH2PortsUnavailable
		}
		var avail bool
		avail, rows, total, err = h.h2.Learning.ListContentReactions(ctx, entityType, like, sort, page, size)
		if err != nil || !avail {
			return nil, 0, avail, err
		}
	} else {
		if h.h2.Orbit == nil {
			return nil, 0, false, errH2PortsUnavailable
		}
		avail, err := h.h2.Orbit.HasReactionsTable(ctx)
		if err != nil || !avail {
			return nil, 0, avail, err
		}
		rows, total, err = h.h2.Orbit.ListReactions(ctx, entityType, like, sort, page, size)
		if err != nil {
			return nil, 0, true, err
		}
	}
	items := make([]communityReactionRow, len(rows))
	for i, r := range rows {
		items[i] = communityReactionRow{
			EntityType: r.EntityType, EntityID: r.EntityID, Counts: r.Counts, Total: r.Total, LastAt: r.LastAt,
		}
	}
	return items, total, true, nil
}

var (
	errCommunityCommentNotFound       = errors.New("community comment not found")
	errCommunityCommentNotDeleted     = errors.New("comment is not deleted")
	errCommunityCommentAuthorErased   = errors.New("author account was erased")
	errCommunityCommentRemovedBySelf  = errors.New("author removed this comment")
	errCommunityCommentAlreadyDeleted = errors.New("comment is already deleted")
	errCommunityAuditFailed           = errors.New("community audit failed")
)

func (h *Handler) queryCommunityCommentByID(ctx context.Context, id string) (communityComment, error) {
	if h.h2.Orbit == nil {
		return communityComment{}, errH2PortsUnavailable
	}
	r, found, err := h.h2.Orbit.GetCommentByID(ctx, id)
	if err != nil {
		return communityComment{}, err
	}
	if !found {
		return communityComment{}, pgx.ErrNoRows
	}
	slice := []communityComment{fromOrbitComment(r)}
	if err := h.hydrateCommunityAuthors(ctx, slice); err != nil {
		return slice[0], err
	}
	return slice[0], nil
}

func (h *Handler) mutateCommunityCommentTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id, reason string,
	restore bool,
) (communityComment, error) {
	var zero communityComment
	if h.h2.Orbit == nil {
		return zero, errH2PortsUnavailable
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return zero, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	beforeRow, found, err := h.h2.Orbit.LockCommentTx(ctx, tx, id)
	if err != nil {
		return zero, err
	}
	if !found {
		return zero, errCommunityCommentNotFound
	}
	before := fromOrbitComment(beforeRow)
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
	var afterRow H2OrbitCommentRow
	if restore {
		afterRow, err = h.h2.Orbit.RestoreCommentTx(ctx, tx, id)
	} else {
		afterRow, err = h.h2.Orbit.SoftDeleteCommentTx(ctx, tx, id, actor.ID)
	}
	if err != nil {
		return zero, err
	}
	after := fromOrbitComment(afterRow)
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
