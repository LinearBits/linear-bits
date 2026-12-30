package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (r *Repository) Update(ctx context.Context, id string, patch Patch, actorID string) (*Item, error) {
	return updateFeedback(ctx, r.db.Pool(), id, patch, actorID)
}

func updateFeedback(ctx context.Context, q feedbackRowQueryer, id string, patch Patch, actorID string) (*Item, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID matches no submission
		return nil, nil
	}
	tid := database.PgUUIDString(uid)

	sets := []string{"updated_at = now()"}
	args := []any{tid}
	add := func(clause string, value any) {
		args = append(args, value)
		sets = append(sets, fmt.Sprintf(clause, len(args)))
	}

	if patch.Status != nil {
		status := *patch.Status
		add("status = $%d", status)
		// Only a duplicate points at a parent; moving the ticket anywhere
		// else un-merges it.
		if status != "duplicate" {
			sets = append(sets, "duplicate_of = null")
		}
		if closedStatuses[status] {
			sets = append(sets, "resolved_at = coalesce(resolved_at, now())")
			args = append(args, actorID)
			sets = append(sets, fmt.Sprintf("resolved_by_profile_id = coalesce(resolved_by_profile_id, $%d::uuid)", len(args)))
		} else {
			sets = append(sets, "resolved_at = null", "resolved_by_profile_id = null")
		}
	}
	if patch.Priority != nil {
		add("priority = $%d", *patch.Priority)
	}
	if patch.Kind != nil {
		add("kind = $%d", *patch.Kind)
	}
	// Severity only means something for a defect — the same rule normalize
	// enforces on the capture path. Which kind decides depends on whether this
	// patch is changing it.
	if patch.Severity != nil {
		if patch.Kind != nil {
			// The new kind is known here, so the rule settles in Go.
			severity := *patch.Severity
			if *patch.Kind != "bug" {
				severity = ""
			}
			add("severity = $%d", severity)
		} else {
			// The kind is not changing, so the stored row decides. A SET
			// expression reads the pre-update row, which is exactly the kind
			// wanted — without this, setting a severity on a report nobody
			// re-classified would leave a "critical idea" the capture path
			// could never have produced.
			args = append(args, *patch.Severity)
			sets = append(sets, fmt.Sprintf(
				"severity = case when kind = 'bug' then $%d else '' end", len(args)))
		}
	} else if patch.Kind != nil && *patch.Kind != "bug" {
		// Re-classifying a bug as anything else clears the severity it carried.
		sets = append(sets, "severity = ''")
	}
	if patch.Internal != nil {
		add("is_internal = $%d", *patch.Internal)
	}
	if patch.AssigneeID != nil {
		// An empty string clears the assignment; a uuid sets it.
		if strings.TrimSpace(*patch.AssigneeID) == "" {
			sets = append(sets, "assignee_profile_id = null")
		} else {
			add("assignee_profile_id = $%d::uuid", strings.TrimSpace(*patch.AssigneeID))
		}
	}
	if patch.AdminNote != nil {
		add("admin_note = $%d", stripControl(clip(*patch.AdminNote, maxAdminNoteLen)))
	}
	if patch.Resolution != nil {
		add("resolution = $%d", stripControl(clip(*patch.Resolution, maxResolutionLen)))
	}
	if patch.Tags != nil {
		add("tags = $%d::text[]", normalizeTags(*patch.Tags))
	}

	// prior reads the statement's snapshot, i.e. the row before this update.
	var previousStatus string
	item, err := scanRow(trailingScan{q.QueryRow(ctx, fmt.Sprintf(`
with prior as (
  select status from platform.feedback_tickets where id = $1
), updated as (
  update platform.feedback_tickets set %s where id = $1 returning *
)
select`+selectColumns+`, (select status from prior)
from updated f
left join platform.product_feedback_screenshots s on s.feedback_id = f.id`, strings.Join(sets, ", ")), args...), []any{&previousStatus}})
	if err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	item.PreviousStatus = previousStatus
	return &item, nil
}

// trailingScan scans extra columns selected after selectColumns.
type trailingScan struct {
	pgx.Row
	extra []any
}

func (t trailingScan) Scan(dest ...any) error {
	return t.Row.Scan(append(dest, t.extra...)...)
}

// errFeedbackStale: the report changed after the operator loaded it.
var errFeedbackStale = errors.New("feedback: report changed since it was loaded")

func (r *Repository) UpdateWithAdminAudit(
	ctx context.Context,
	id string,
	patch Patch,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
) (*Item, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, nil
	}
	tid := database.PgUUIDString(uid)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var before []byte
	var updatedAt time.Time
	if err := tx.QueryRow(ctx,
		`select to_jsonb(f), f.updated_at from platform.feedback_tickets f where id = $1 for update`, tid,
	).Scan(&before, &updatedAt); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	// Millisecond precision: the console's copy may have been through a Date.
	if patch.ExpectedUpdatedAt != nil &&
		!patch.ExpectedUpdatedAt.UTC().Truncate(time.Millisecond).Equal(updatedAt.UTC().Truncate(time.Millisecond)) {
		return nil, errFeedbackStale
	}
	item, err := updateFeedback(ctx, tx, id, patch, actor.ID)
	if err != nil || item == nil {
		return item, err
	}
	var after []byte
	if err := tx.QueryRow(ctx,
		`select to_jsonb(f) from platform.feedback_tickets f where id = $1`, tid,
	).Scan(&after); err != nil {
		return nil, err
	}
	summary := "Updated feedback " + item.Reference
	if patch.Status != nil {
		summary += " to " + *patch.Status
	}
	if err := audit.InsertWithMeta(
		ctx, tx, actor, meta, "update", "product_feedback", tid, summary,
		json.RawMessage(before), json.RawMessage(after),
	); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return item, nil
}

// Delete removes a submission (spam / GDPR erasure). Reports whether a row went.
func (r *Repository) Delete(ctx context.Context, id string) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID deletes no submission
		return false, nil
	}
	tid := database.PgUUIDString(uid)
	var (
		deleted    bool
		storageKey string
	)
	err = r.db.Pool().QueryRow(ctx, `
with shot as (
  select storage_key
  from platform.product_feedback_screenshots
  where feedback_id = $1
), del as (
  delete from platform.feedback_tickets
  where id = $1
  returning id
)
select exists(select 1 from del), coalesce((select storage_key from shot limit 1), '')`, tid).
		Scan(&deleted, &storageKey)
	if err != nil {
		return false, err
	}
	if deleted && storageKey != "" {
		deleteFeedbackScreenshot(ctx, r.screenshots, storageKey)
	}
	return deleted, nil
}

func (r *Repository) DeleteWithAdminAudit(
	ctx context.Context,
	id string,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return false, nil
	}
	tid := database.PgUUIDString(uid)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var reference, subject, storageKey string
	var before []byte
	if err := tx.QueryRow(ctx, `
select coalesce(f.reference, ''), coalesce(f.subject, ''), to_jsonb(f), coalesce(s.storage_key, '')
from platform.feedback_tickets f
left join platform.product_feedback_screenshots s on s.feedback_id = f.id
where f.id = $1
for update of f`, tid).Scan(&reference, &subject, &before, &storageKey); err != nil {
		if database.IsNoRows(err) {
			return false, nil
		}
		return false, err
	}
	if _, err := tx.Exec(ctx, `delete from platform.feedback_tickets where id = $1`, tid); err != nil {
		return false, err
	}
	summary := clip("Deleted feedback "+reference+" ("+subject+")", 200)
	if err := audit.InsertWithMeta(
		ctx, tx, actor, meta, "delete", "product_feedback", tid, summary,
		json.RawMessage(before), nil,
	); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	if storageKey != "" {
		deleteFeedbackScreenshot(ctx, r.screenshots, storageKey)
	}
	return true, nil
}

// RecordAdminAudit writes one audit row for an operator mutation of this table.
func (r *Repository) RecordAdminAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	action, recordID, summary string,
) {
	audit.RecordWithMeta(ctx, r.db.Pool(), actor, meta, action, "product_feedback", recordID, summary)
}

// Stats aggregates the inbox for the admin dashboard header.
func (r *Repository) Stats(ctx context.Context) (Stats, error) {
	out := Stats{
		ByStatus:   map[string]int{},
		ByKind:     map[string]int{},
		ByApp:      map[string]int{},
		ByPriority: map[string]int{},
		Daily:      []DailyCount{},
	}

	// Single pass over crm_ops.tickets via GROUPING SETS instead of five UNION ALL scans.
	rows, err := r.db.Pool().Query(ctx, `
select
  case
    when grouping(status) = 0 then 'status'
    when grouping(kind) = 0 then 'kind'
    when grouping(app) = 0 then 'app'
    when grouping(coalesce(priority, 'normal')) = 0 then 'priority'
    else 'internal'
  end as dim,
  case
    when grouping(status) = 0 then status
    when grouping(kind) = 0 then kind
    when grouping(app) = 0 then app
    when grouping(coalesce(priority, 'normal')) = 0 then coalesce(priority, 'normal')
    else 'internal'
  end as bucket,
  case
    when grouping(status) = 1 and grouping(kind) = 1 and grouping(app) = 1
         and grouping(coalesce(priority, 'normal')) = 1
      then count(*) filter (where is_internal)
    else count(*)
  end as cnt
from platform.feedback_tickets
group by grouping sets (
  (status),
  (kind),
  (app),
  (coalesce(priority, 'normal')),
  ()
)`)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var dim, bucket string
		var count int
		if err := rows.Scan(&dim, &bucket, &count); err != nil {
			return out, err
		}
		switch dim {
		case "status":
			out.ByStatus[bucket] = count
			out.Total += count
			if !closedStatuses[bucket] {
				out.Open += count
			}
		case "kind":
			out.ByKind[bucket] = count
		case "app":
			out.ByApp[bucket] = count
		case "priority":
			out.ByPriority[bucket] = count
		case "internal":
			out.Internal = count
		}
	}
	if err := rows.Err(); err != nil {
		return out, err
	}

	// Dense 14-day series: generate_series fills the days with no submissions so
	// the sparkline shows gaps instead of silently compressing them away.
	trend, err := r.db.Pool().Query(ctx, `
select to_char(d.day, 'YYYY-MM-DD'), count(f.id)
from generate_series(current_date - interval '13 days', current_date, interval '1 day') as d(day)
left join platform.feedback_tickets f on f.created_at >= d.day and f.created_at < d.day + interval '1 day'
group by d.day
order by d.day`)
	if err != nil {
		return out, err
	}
	defer trend.Close()
	for trend.Next() {
		var point DailyCount
		if err := trend.Scan(&point.Day, &point.Count); err != nil {
			return out, err
		}
		out.Daily = append(out.Daily, point)
	}
	if err := trend.Err(); err != nil {
		return out, err
	}
	// Last 7 entries of the 14-day window — derived here rather than in a third query.
	for i := max(0, len(out.Daily)-7); i < len(out.Daily); i++ {
		out.Last7Days += out.Daily[i].Count
	}
	if err := r.workflowStats(ctx, &out); err != nil {
		return out, err
	}
	return out, nil
}
