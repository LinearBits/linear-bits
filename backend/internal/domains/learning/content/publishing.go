package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

type PublishingStore interface {
	UpdateItemPublished(context.Context, string, bool) (*ContentItem, error)
	ListItemRevisions(context.Context, string, int) ([]ContentItemRevision, error)
}

type PublishValidationError struct {
	Issues []string
}

func (e *PublishValidationError) Error() string {
	return "publish blocked: " + strings.Join(e.Issues, "; ")
}

func validateItemPublishContract(item *ContentItem) error {
	issues := []string{}
	if item.Archived {
		issues = append(issues, "unarchive the item first")
	}
	if item.CurriculumRole == "reference" && item.RequiredForCompletion {
		issues = append(issues, "reference items must remain optional")
	}
	if item.CurriculumRole == "assessment" && item.Kind != "quiz" {
		issues = append(issues, "assessment items must be checkpoints")
	}
	if item.Kind == "quiz" && item.CurriculumRole != "assessment" {
		issues = append(issues, "checkpoints must use the assessment role")
	}
	if item.CurriculumRole == "core" || item.CurriculumRole == "assessment" {
		if len(item.SkillIDs) == 0 {
			issues = append(issues, "add at least one skill")
		}
		if len(item.LearningObjectives) == 0 {
			issues = append(issues, "add at least one learning objective")
		}
	}
	if item.Kind == "reading" {
		if len(item.LessonBody) == 0 || !json.Valid(item.LessonBody) {
			issues = append(issues, "add a valid lesson body")
		}
	}
	if item.Kind == "quiz" {
		if _, ok := checkpointFromItem(item); !ok {
			issues = append(issues, "add valid checkpoint questions and a passing score")
		}
	}
	for _, prerequisite := range item.Prereqs {
		if prerequisite == item.ID {
			issues = append(issues, "an item cannot require itself")
			break
		}
	}
	if len(issues) > 0 {
		return &PublishValidationError{Issues: issues}
	}
	return nil
}

// itemQuerier is satisfied by both the pool and a pgx.Tx.
type itemQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// validateItemBindingsForPublish runs inside the publish transaction. The
// prerequisite rows are already share-locked by lockItemsForPublish; this
// share-locks the bound problem, so none of them can be archived or unpublished
// between this check and the commit that publishes the item.
func validateItemBindingsForPublish(ctx context.Context, q itemQuerier, item *ContentItem) error {
	issues := []string{}
	if item.Kind == "problem" {
		if item.ProblemID == nil || strings.TrimSpace(*item.ProblemID) == "" {
			issues = append(issues, "bind a curated problem")
		} else {
			var live bool
			err := q.QueryRow(ctx, `
select archived_at is null from public.problems where id = $1 for share`, *item.ProblemID).Scan(&live)
			if err != nil && !database.IsNoRows(err) {
				return err
			}
			if !live {
				issues = append(issues, "the linked problem is missing or archived")
			}
		}
	}
	if len(item.Prereqs) > 0 {
		available, err := publicItemKindsByIDs(ctx, q, item.Prereqs)
		if err != nil {
			return err
		}
		// Check each stored id verbatim: comparing counts blocked a prereq list
		// that merely repeated an id, since the lookup dedupes.
		for _, prerequisite := range item.Prereqs {
			if _, ok := available[prerequisite]; !ok {
				issues = append(issues, "every prerequisite must be published and visible to learners")
				break
			}
		}
	}
	if len(issues) > 0 {
		return &PublishValidationError{Issues: issues}
	}
	return nil
}

// errPublishLockSetStale means the item's prerequisites changed between
// reading them and locking the item, so the locks taken do not cover them.
var errPublishLockSetStale = errors.New("content: prerequisites changed while taking publish locks")

// publishLockAttempts bounds the retries of a publish whose lock set went stale.
const publishLockAttempts = 3

// lockItemsForPublish takes every item row lock a publish needs, in ascending
// byte order of id (the order every multi-item writer uses; SQL writers sort
// with collate "C"): the item itself for update and, when publishing, each
// prerequisite for share. Taking them in one global order is what keeps two
// publishes that name each other as prerequisites, or a publish racing a
// reorder or bulk archive of its prerequisites, from deadlocking. It returns
// the set of ids it locked or tried to lock, and found=false when the item does
// not exist.
func lockItemsForPublish(ctx context.Context, tx pgx.Tx, id string, published bool) (map[string]struct{}, bool, error) {
	ids := []string{id}
	if published {
		var prereqs []string
		err := tx.QueryRow(ctx, `select prereqs from public.items where id = $1`, id).Scan(&prereqs)
		if database.IsNoRows(err) {
			return nil, false, nil
		}
		if err != nil {
			return nil, false, err
		}
		ids = append(ids, prereqs...)
	}
	ids = dedupeNonEmptyIDs(ids)
	slices.Sort(ids)
	covered := make(map[string]struct{}, len(ids))
	found := false
	for _, lockID := range ids {
		covered[lockID] = struct{}{}
		mode := "share"
		if lockID == id {
			mode = "update"
		}
		var got string
		err := tx.QueryRow(ctx, `select id from public.items where id = $1 for `+mode, lockID).Scan(&got)
		if database.IsNoRows(err) {
			continue
		}
		if err != nil {
			return nil, false, err
		}
		if lockID == id {
			found = true
		}
	}
	return covered, found, nil
}

// lockItemRows exclusively locks the given item rows in the same global id
// order lockItemsForPublish uses.
func lockItemRows(ctx context.Context, tx pgx.Tx, ids []string) error {
	rows, err := tx.Query(ctx, `
select id from public.items where id = any($1::text[]) order by id collate "C" for update`, ids)
	if err != nil {
		return err
	}
	rows.Close()
	return rows.Err()
}

// withPublishLocks runs one publish-state change: it locks the item (and, when
// publishing, its prerequisites) in global order, validates a publish under
// those locks, runs write, and commits. found is false when the item does not
// exist. A lock set made stale by a concurrent prerequisite edit is retried.
func (r *Repository) withPublishLocks(
	ctx context.Context,
	id string,
	published bool,
	write func(pgx.Tx) error,
) (found bool, err error) {
	for attempt := 1; ; attempt++ {
		found, err = r.withPublishLocksOnce(ctx, id, published, write)
		if !errors.Is(err, errPublishLockSetStale) || attempt >= publishLockAttempts {
			return found, err
		}
	}
}

func (r *Repository) withPublishLocksOnce(
	ctx context.Context,
	id string,
	published bool,
	write func(pgx.Tx) error,
) (bool, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	covered, found, err := lockItemsForPublish(ctx, tx, id, published)
	if err != nil || !found {
		return false, err
	}
	if published {
		if err := r.validatePublishInTx(ctx, tx, id, covered); err != nil {
			return true, err
		}
	}
	if err := write(tx); err != nil {
		return true, err
	}
	return true, tx.Commit(ctx)
}

func (r *Repository) adminItemByID(ctx context.Context, id string) (*ContentItem, error) {
	return adminItemByIDWith(ctx, r.db.Q, id)
}

func adminItemByIDWith(ctx context.Context, q *postgres.Queries, id string) (*ContentItem, error) {
	row, err := q.GetItemByID(ctx, id)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return itemFromFields(
		row.ID, row.CourseID, row.TopicID, row.Kind, row.Title, row.Summary, row.Svg, row.Icon,
		row.ProblemID, row.Difficulty, row.CurriculumRole,
		row.EstimatedMinutes, row.PassPct, row.RequiredForCompletion,
		row.Prereqs, row.SkillIds, row.LearningObjectives, row.ContentVersion,
		row.Published, row.PublishedAt,
		row.SortOrder, row.LessonBody, row.Archived,
	), nil
}

// validatePublishInTx validates a publish against the item as it stands inside
// tx. The caller must already hold the item's row lock and have share-locked
// every id in covered; a prerequisite outside covered was added after the
// locks were planned.
func (r *Repository) validatePublishInTx(ctx context.Context, tx pgx.Tx, id string, covered map[string]struct{}) error {
	item, err := adminItemByIDWith(ctx, r.db.Q.WithTx(tx), id)
	if err != nil {
		return err
	}
	if item == nil {
		return pgx.ErrNoRows
	}
	for _, prerequisite := range dedupeNonEmptyIDs(item.Prereqs) {
		if _, ok := covered[prerequisite]; !ok {
			return errPublishLockSetStale
		}
	}
	if err := validateItemPublishContract(item); err != nil {
		return err
	}
	return validateItemBindingsForPublish(ctx, tx, item)
}

// UpdateItemPublished validates and flips published_at in one transaction that
// holds the item's row lock, so an edit landing between the check and the
// write cannot publish an item the check never saw.
func (r *Repository) UpdateItemPublished(
	ctx context.Context,
	id string,
	published bool,
) (*ContentItem, error) {
	defer r.cache.invalidateCatalog()
	found, err := r.withPublishLocks(ctx, id, published, func(tx pgx.Tx) error {
		return setPublishedAt(ctx, tx, id, published)
	})
	if err != nil || !found {
		return nil, err
	}
	return r.adminItemByID(ctx, id)
}

func setPublishedAt(ctx context.Context, tx pgx.Tx, id string, published bool) error {
	_, err := tx.Exec(ctx, `
update public.items
set published_at = case when $2 then coalesce(published_at, now()) else null end,
    updated_at = now()
where id = $1`, id, published)
	return err
}

func (r *Repository) ListItemRevisions(
	ctx context.Context,
	id string,
	limit int,
) ([]ContentItemRevision, error) {
	rows, err := r.db.Pool().Query(ctx, `
select id, item_id, content_version, action, snapshot, created_at
from public.content_item_revisions
where item_id = $1
order by created_at desc, id desc
limit $2`, id, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ContentItemRevision{}
	for rows.Next() {
		var revision ContentItemRevision
		var snapshot []byte
		if err := rows.Scan(
			&revision.ID, &revision.ItemID, &revision.ContentVersion,
			&revision.Action, &snapshot, &revision.CreatedAt,
		); err != nil {
			return nil, err
		}
		revision.Snapshot = rawOrNil(snapshot)
		revision.CreatedAt = revision.CreatedAt.UTC()
		out = append(out, revision)
	}
	return out, rows.Err()
}

func (h *Handler) publishingStore(w http.ResponseWriter) (PublishingStore, bool) {
	store, ok := h.repo.(PublishingStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "publishing unavailable")
		return nil, false
	}
	return store, true
}

func (h *Handler) handleSetItemPublished(w http.ResponseWriter, r *http.Request, published bool) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.publishingStore(w)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var item *ContentItem
	var err error
	_, audited := h.repo.(transactionalPublishAuditStore)
	if auditedStore, ok := h.repo.(transactionalPublishAuditStore); ok {
		item, err = auditedStore.UpdateItemPublishedWithAudit(r.Context(), actor, r, id, published)
	} else {
		item, err = store.UpdateItemPublished(r.Context(), id, published)
	}
	if err != nil {
		var validation *PublishValidationError
		if errors.As(err, &validation) {
			httputil.WriteErr(w, http.StatusBadRequest, validation.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "publish failed")
		return
	}
	if item == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	action := "unpublish"
	if published {
		action = "publish"
	}
	if !audited {
		h.recordContentAudit(actor, r, action, "items", item.ID, item.Title)
	}
	httputil.WriteJSON(w, http.StatusOK, item)
}

func (h *Handler) handlePublishItem(w http.ResponseWriter, r *http.Request) {
	h.handleSetItemPublished(w, r, true)
}

func (h *Handler) handleUnpublishItem(w http.ResponseWriter, r *http.Request) {
	h.handleSetItemPublished(w, r, false)
}

type itemRevisionsResponse struct {
	Revisions []ContentItemRevision `json:"revisions"`
}

func (h *Handler) handleItemRevisions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	store, ok := h.publishingStore(w)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	revisions, err := store.ListItemRevisions(r.Context(), id, 50)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revision query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, itemRevisionsResponse{Revisions: revisions})
}

var _ PublishingStore = (*Repository)(nil)
