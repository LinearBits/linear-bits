package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

// Repository is the Postgres access layer for product feedback. Queries are
// hand-written (not sqlc) to keep the admin filter matrix in one readable place.
type Repository struct {
	db          *database.DB
	profiles    ProfilePort
	screenshots ScreenshotStorage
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

// selectColumns is the single projection used by every read so scanRow stays
// valid for all of them. Profile fields are hydrated via ProfilePort so this
// package never reads public.profiles directly.
//
// The screenshot column is the presence flag and nothing more. s.data is
// deliberately absent from every projection in this file.
const selectColumns = `
  f.id::text, coalesce(f.reference, ''), f.reporter_profile_id::text, ''::text, ''::text,
  f.kind, f.severity, f.rating, coalesce(f.subject, ''), coalesce(f.description, ''), f.contact_email, f.allow_contact,
  f.status, coalesce(f.priority, 'normal'), f.app, f.route, f.path, f.page_title, f.app_version,
  f.context, f.user_agent, f.client_ip, f.assignee_profile_id::text,
  f.admin_note, coalesce(f.resolution, ''), f.resolved_at, f.created_at, f.updated_at,
  f.reply_count, coalesce(f.last_reply_role, ''),
  ''::text, ''::text,
  (s.feedback_id is not null), f.is_internal,
  f.target_type, f.target_id, f.target_label, f.tags, f.duplicate_of::text,
  coalesce((select d.reference from platform.feedback_tickets d where d.id = f.duplicate_of), ''),
  (select count(*) from platform.feedback_tickets c where c.duplicate_of = f.id),
  f.csat, f.csat_comment, f.csat_at,
  f.last_reply_at`

// selectColumnsList omits the per-row correlated duplicate-count subquery; List
// fills DuplicateCount for the whole page in a single grouped query.
const selectColumnsList = `
  f.id::text, coalesce(f.reference, ''), f.reporter_profile_id::text, ''::text, ''::text,
  f.kind, f.severity, f.rating, coalesce(f.subject, ''), coalesce(f.description, ''), f.contact_email, f.allow_contact,
  f.status, coalesce(f.priority, 'normal'), f.app, f.route, f.path, f.page_title, f.app_version,
  f.context, f.user_agent, f.client_ip, f.assignee_profile_id::text,
  f.admin_note, coalesce(f.resolution, ''), f.resolved_at, f.created_at, f.updated_at,
  f.reply_count, coalesce(f.last_reply_role, ''),
  ''::text, ''::text,
  (s.feedback_id is not null), f.is_internal,
  f.target_type, f.target_id, f.target_label, f.tags, f.duplicate_of::text,
  coalesce((select d.reference from platform.feedback_tickets d where d.id = f.duplicate_of), ''),
  0,
  f.csat, f.csat_comment, f.csat_at,
  f.last_reply_at`

// OverdueAfter is the support SLA: a report waiting on staff for this long is
// overdue. Waiting on staff is the awaiting filter's rule (the last word is the
// reporter's, or nobody has replied yet); the clock runs from the reporter's
// latest message, or from creation when there is none. A ticket whose last
// reply is an operator's is waiting on the customer and is never overdue. The
// overdue filter and Item.Overdue share this so the badge and the quick filter
// cannot disagree.
const OverdueAfter = 48 * time.Hour

// overdueSQL is the overdue predicate, literal-only (no bind parameter) like
// the awaiting clause, so List's offset/limit numbering is unaffected. When
// last_reply_role is 'reporter', last_reply_at is that reporter's latest
// message; when it is ” there are no replies and created_at is the message.
const overdueSQL = `f.status in ('new', 'triaged', 'planned', 'in_progress')
  and f.last_reply_role in ('', 'reporter')
  and coalesce(case when f.last_reply_role = 'reporter' then f.last_reply_at end, f.created_at)
      < now() - interval '48 hours'`

// openStatuses are the statuses the overdue clock runs for.
var openStatuses = map[string]bool{"new": true, "triaged": true, "planned": true, "in_progress": true}

// isOverdue is overdueSQL evaluated on a scanned row.
func isOverdue(it Item, now time.Time) bool {
	if !openStatuses[it.Status] {
		return false
	}
	if it.LastReplyRole != "" && it.LastReplyRole != "reporter" {
		return false // staff spoke last: the ball is with the customer
	}
	since := it.CreatedAt
	if it.LastReplyRole == "reporter" && it.LastReplyAt != nil {
		since = *it.LastReplyAt
	}
	return now.Sub(since) > OverdueAfter
}

// listOrders maps the inbox sort select onto fixed ORDER BY clauses. Only
// these literals are ever interpolated; an unknown sort is the default.
var listOrders = map[string]string{
	"newest": "f.created_at desc, f.id desc",
	"oldest": "f.created_at asc, f.id asc",
	"priority": "case f.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end," +
		" f.created_at desc, f.id desc",
	// updated_at moves on every reply and every triage edit.
	"activity": "f.updated_at desc, f.id desc",
}

func listOrder(sort string) string {
	if order, ok := listOrders[sort]; ok {
		return order
	}
	return listOrders["newest"]
}

// fromClause joins only the screenshot satellite table (same owner).
const fromClause = `
from platform.feedback_tickets f
left join platform.product_feedback_screenshots s on s.feedback_id = f.id`

func scanRow(row pgx.Row) (Item, error) {
	var (
		it        Item
		profileID *string
		assignee  *string
		rating    *int16
		context   []byte
		csat      *int16
		dupCount  int64
	)
	err := row.Scan(
		&it.ID, &it.Reference, &profileID, &it.ProfileEmail, &it.ProfileName,
		&it.Kind, &it.Severity, &rating, &it.Subject, &it.Message, &it.ContactEmail, &it.AllowContact,
		&it.Status, &it.Priority, &it.App, &it.Route, &it.Path, &it.PageTitle, &it.AppVersion,
		&context, &it.UserAgent, &it.ClientIP, &assignee,
		&it.AdminNote, &it.Resolution, &it.ResolvedAt, &it.CreatedAt, &it.UpdatedAt,
		&it.ReplyCount, &it.LastReplyRole,
		&it.ReporterPlan, &it.ReporterStatus,
		&it.HasScreenshot, &it.IsInternal,
		&it.TargetType, &it.TargetID, &it.TargetLabel, &it.Tags, &it.DuplicateOf,
		&it.DuplicateOfReference, &dupCount,
		&csat, &it.CSATComment, &it.CSATAt,
		&it.LastReplyAt,
	)
	if err != nil {
		return Item{}, err
	}
	it.ProfileID = profileID
	it.AssigneeID = assignee
	if rating != nil {
		v := int(*rating)
		it.Rating = &v
	}
	if len(context) > 0 {
		it.Context = json.RawMessage(context)
	}
	if it.Tags == nil {
		it.Tags = []string{}
	}
	it.DuplicateCount = int(dupCount)
	if csat != nil {
		v := int(*csat)
		it.CSAT = &v
	}
	it.Overdue = isOverdue(it, time.Now())
	return it, nil
}

// Create inserts one submission, retrying once on the (astronomically unlikely)
// reference collision so a duplicate short code never surfaces as a 500.
//
// The screenshot rides in the same statement rather than a follow-up INSERT.
// One statement is one implicit transaction, so there is no window in which a
// report exists with a half-written capture — or worse, a capture row orphaned
// by a reference collision on the retry path. It also keeps the retry loop
// honest: a failed attempt rolls back both inserts, and the next attempt is a
// clean slate. The `shot` CTE writes nothing when $23 is null, and a
// data-modifying CTE runs exactly once whether or not the outer select reads it.
func (r *Repository) Create(
	ctx context.Context,
	in normalizedSubmission,
	profileID *string,
	userAgent, ip string,
) (Item, error) {
	var (
		shotMime          string
		shotW, shotH, siz int
		shotData          []byte
		shotKey           *string
	)
	if in.screenshot != nil {
		shotMime = in.screenshot.Mime
		shotW, shotH = in.screenshot.Width, in.screenshot.Height
		siz = len(in.screenshot.Data)
		key, uploaded, upErr := uploadFeedbackScreenshot(ctx, r.screenshots, shotMime, in.screenshot.Data)
		switch {
		case upErr != nil:
			slog.WarnContext(ctx, "feedback: screenshot bucket upload failed; falling back to database copy", "error", upErr)
			shotData = in.screenshot.Data
		case uploaded:
			shotKey = &key
		default:
			shotData = in.screenshot.Data
		}
	}

	var targetType, targetID, targetLabel string
	if in.Target != nil {
		targetType, targetID, targetLabel = in.Target.Type, in.Target.ID, in.Target.Label
	}

	var lastErr error
	for attempt := 0; attempt < 3; attempt++ {
		reference := newReference()
		row := r.db.Pool().QueryRow(ctx, `
with inserted as (
  insert into platform.feedback_tickets
    (reference, reporter_profile_id, kind, severity, rating, subject, description, contact_email,
     allow_contact, app, route, path, page_title, app_version, context, user_agent, client_ip,
     priority, status, assignee_profile_id, admin_note, is_internal,
     target_type, target_id, target_label)
  values (
     $1, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17,
     coalesce(nullif($18, ''), 'normal'), coalesce(nullif($19, ''), 'new'), $20::uuid, $21, $22,
     $28, $29, $30)
  returning *
), shot as (
  insert into platform.product_feedback_screenshots
    (feedback_id, mime, width, height, bytes, data, storage_key)
  select f.id, $23, $24, $25, $26, $27::bytea, $31
  from inserted f
  where ($27::bytea is not null or $31::text is not null)
  returning feedback_id
)
select`+selectColumns+`
from inserted f
left join shot s on s.feedback_id = f.id`,
			reference, profileID, in.Kind, in.Severity, in.Rating, in.Subject, in.Message,
			in.ContactEmail, in.AllowContact, in.App, in.Route, in.Path, in.PageTitle,
			in.AppVersion, string(in.context), clip(userAgent, maxUserAgentLen), ip,
			in.Priority, in.Status, in.AssigneeID, in.AdminNote, in.Internal,
			shotMime, shotW, shotH, siz, shotData,
			targetType, targetID, targetLabel, shotKey,
		)
		item, err := scanRow(row)
		if err == nil {
			_ = r.hydrateReporter(ctx, &item)
			return item, nil
		}
		if !database.IsUniqueViolation(err) {
			// Writing both rows in one statement means a rejected capture takes
			// the report down with it — the opposite of the rule normalize
			// enforces, where a bad attachment is dropped and the words are kept.
			// The Go validation mirrors migration 197's CHECKs exactly, so this is
			// unreachable today; it exists so that the day the two drift apart
			// costs a picture rather than somebody's bug report.
			if shotData != nil || shotKey != nil {
				if shotKey != nil {
					deleteFeedbackScreenshot(ctx, r.screenshots, *shotKey)
				}
				shotMime, shotW, shotH, siz, shotData, shotKey = "", 0, 0, 0, nil, nil
				slog.WarnContext(ctx, "feedback: screenshot insert rejected, retrying without it", "error", err)
				continue
			}
			return Item{}, err
		}
		lastErr = err
	}
	if shotKey != nil {
		deleteFeedbackScreenshot(ctx, r.screenshots, *shotKey)
	}
	return Item{}, fmt.Errorf("could not allocate a feedback reference: %w", lastErr)
}

// Screenshot returns the stored capture for one report, or ("", nil, nil) when
// the id is unknown or carries no attachment. Bucket-backed captures are read
// from shared object storage; legacy rows fall back to the bytea column.
func (r *Repository) Screenshot(ctx context.Context, id string) (string, []byte, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID matches no screenshot
		return "", nil, nil
	}
	var (
		mime       string
		storageKey string
		data       []byte
	)
	err = r.db.Pool().QueryRow(ctx, `
select mime, coalesce(storage_key, ''), data
from platform.product_feedback_screenshots
where feedback_id = $1`, database.PgUUIDString(uid)).Scan(&mime, &storageKey, &data)
	if err != nil {
		if database.IsNoRows(err) {
			return "", nil, nil
		}
		return "", nil, err
	}
	if storageKey != "" {
		loaded, loadErr := downloadFeedbackScreenshot(ctx, r.screenshots, storageKey)
		if loadErr == nil {
			return mime, loaded, nil
		}
		if len(data) > 0 {
			slog.WarnContext(ctx, "feedback: screenshot bucket read failed; falling back to legacy DB bytes",
				"feedback_id", id, "error", loadErr)
			return mime, data, nil
		}
		if errors.Is(loadErr, storage.ErrNotFound) {
			return "", nil, nil
		}
		return "", nil, loadErr
	}
	return mime, data, nil
}

// ListForProfile returns a reporter's own submissions, newest first.
func (r *Repository) ListForProfile(ctx context.Context, profileID string, limit int) ([]Item, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	rows, err := r.db.Pool().Query(ctx, `
select`+selectColumns+fromClause+`
where f.reporter_profile_id = $1::uuid
order by f.created_at desc, f.id desc
limit $2`, profileID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items, err := collect(rows, limit)
	if err != nil {
		return nil, err
	}
	if err := r.hydrateReporters(ctx, items); err != nil {
		return nil, err
	}
	return items, nil
}

func collect(rows pgx.Rows, capacity int) ([]Item, error) {
	out := make([]Item, 0, capacity)
	for rows.Next() {
		item, err := scanRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// buildWhere translates a ListFilter into a parameterized predicate. Every
// user-controlled value travels as a bind parameter; only fixed column names
// are interpolated.
func buildWhere(f ListFilter, matchedProfileIDs ...[]string) (string, []any) {
	where := []string{"true"}
	args := []any{}
	add := func(clause string, value any) {
		args = append(args, value)
		where = append(where, fmt.Sprintf(clause, len(args)))
	}
	if f.Status != "" {
		add("f.status = $%d", f.Status)
	}
	if f.Kind != "" {
		add("f.kind = $%d", f.Kind)
	}
	if f.App != "" {
		add("f.app = $%d", f.App)
	}
	if f.Priority != "" {
		add("f.priority = $%d", f.Priority)
	}
	if f.Assignee != "" {
		// Parse upfront so valid IDs hit the uuid btree index instead of casting
		// the column to text; malformed IDs still yield an empty page.
		if uid, err := database.ParseUUID(f.Assignee); err != nil {
			where = append(where, "false")
		} else {
			add("f.assignee_profile_id = $%d::uuid", database.PgUUIDString(uid))
		}
	}
	if f.Tag != "" {
		add("$%d = any(f.tags)", f.Tag)
	}
	if f.TargetType != "" {
		add("f.target_type = $%d", f.TargetType)
		if f.TargetID != "" {
			add("f.target_id = $%d", f.TargetID)
		}
	}
	if f.Since != nil {
		add("f.created_at >= $%d", *f.Since)
	}
	if f.Until != nil {
		add("f.created_at < $%d", *f.Until)
	}
	// Literal-only, like Awaiting below: adds no bind parameter, so List's
	// offset/limit numbering stays len(args)+1 / +2.
	switch f.Internal {
	case "true":
		where = append(where, "f.is_internal")
	case "false":
		where = append(where, "not f.is_internal")
	}
	if f.Unresolved {
		where = append(where, "f.status in ('new', 'triaged', 'planned', 'in_progress')")
	}
	if f.Closed {
		where = append(where, "f.status in ('resolved', 'declined', 'duplicate')")
	}
	if f.Overdue {
		where = append(where, "("+overdueSQL+")")
	}
	if f.Awaiting {
		// '' is a report nobody has replied to yet (the column defaults to ''
		// and the insert never sets it) — the most urgent rows in the queue.
		// Must stay identical to the dashboard's support_awaiting count in
		// internal/admin/ops_metrics.go. Literal-only: adds no bind parameter,
		// so the offset/limit numbering in List stays len(args)+1 / +2.
		where = append(where, "f.last_reply_role in ('', 'reporter')")
	}
	if f.Search != "" {
		// One bind parameter reused across ticket text columns; matching profile
		// IDs (when SearchProfileIDs ran) are added as an OR branch.
		args = append(args, likeEscaper.Replace(f.Search))
		n := len(args)
		clause := fmt.Sprintf(
			"coalesce(f.subject, '') ilike '%%' || $%[1]d || '%%' or coalesce(f.description, '') ilike '%%' || $%[1]d || '%%'"+
				" or coalesce(f.reference, '') ilike '%%' || $%[1]d || '%%' or f.path ilike '%%' || $%[1]d || '%%'"+
				" or f.contact_email ilike '%%' || $%[1]d || '%%'", n)
		if len(matchedProfileIDs) > 0 && len(matchedProfileIDs[0]) > 0 {
			args = append(args, matchedProfileIDs[0])
			clause += fmt.Sprintf(" or f.reporter_profile_id = any($%d::uuid[])", len(args))
		}
		where = append(where, "("+clause+")")
	}
	return strings.Join(where, " and "), args
}

// List returns one admin inbox page plus the total matching the same filter.
func (r *Repository) List(ctx context.Context, filter ListFilter) ([]Item, int, error) {
	f := filter
	var matchedProfiles []string
	if f.Search != "" && r.profiles != nil {
		var err error
		matchedProfiles, err = r.profiles.SearchProfileIDs(ctx, likeEscaper.Replace(f.Search))
		if err != nil {
			return nil, 0, err
		}
	}
	whereSQL, args := buildWhere(f, matchedProfiles)

	var total int
	if err := r.db.Pool().QueryRow(ctx,
		`select count(*) from platform.feedback_tickets f where `+whereSQL, args...,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	limit := f.Limit
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	pageArgs := append(append([]any{}, args...), f.Offset, limit)
	rows, err := r.db.Pool().Query(ctx, fmt.Sprintf(`
select`+selectColumnsList+fromClause+`
where %s
order by %s
offset $%d limit $%d`, whereSQL, listOrder(f.Sort), len(args)+1, len(args)+2), pageArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items, err := collect(rows, limit)
	if err != nil {
		return nil, 0, err
	}
	if err := r.attachDuplicateCounts(ctx, items); err != nil {
		return nil, 0, err
	}
	if err := r.hydrateReporters(ctx, items); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

const attachDuplicateCountsSQL = `
select duplicate_of::text, count(*)::int
from platform.feedback_tickets
where duplicate_of = any($1::text[])
group by duplicate_of`

func (r *Repository) attachDuplicateCounts(ctx context.Context, items []Item) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]string, len(items))
	idxByID := make(map[string]int, len(items))
	for i, it := range items {
		ids[i] = it.ID
		idxByID[it.ID] = i
	}
	rows, err := r.db.Pool().Query(ctx, attachDuplicateCountsSQL, ids)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var cnt int
		if err := rows.Scan(&id, &cnt); err != nil {
			return err
		}
		if idx, ok := idxByID[id]; ok {
			items[idx].DuplicateCount = cnt
		}
	}
	return rows.Err()
}

// Get returns one submission by id, or (nil, nil) when it does not exist.
func (r *Repository) Get(ctx context.Context, id string) (*Item, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID matches no submission
		return nil, nil
	}
	item, err := scanRow(r.db.Pool().QueryRow(ctx,
		`select`+selectColumns+fromClause+` where f.id = $1`, database.PgUUIDString(uid)))
	if err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	_ = r.hydrateReporter(ctx, &item)
	return &item, nil
}

// Update applies a triage patch. resolved_at is derived from the target status.
type feedbackRowQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}
