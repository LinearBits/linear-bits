package feedback

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EngagementFeedbackFilter scopes product_feedback ticket queries for engagement reports.
type EngagementFeedbackFilter struct {
	From         time.Time
	To           time.Time
	PreviousFrom time.Time
	ProblemID    string
	PlanID       string
	Pattern      string
}

// EngagementFeedbackTotals holds summary counts for product_feedback tickets.
type EngagementFeedbackTotals struct {
	Total         int
	PreviousTotal int
	Critical      int
	Unresolved    int
}

// EngagementFeedbackCount pairs a label (e.g. kind) with its ticket count.
type EngagementFeedbackCount struct {
	Label string
	Count int
}

// EngagementFeedbackRecord holds the raw ticket fields used for in-memory topic grouping.
type EngagementFeedbackRecord struct {
	ID          string
	Reference   string
	Kind        string
	Severity    string
	Status      string
	TargetType  string
	TargetID    string
	TargetLabel string
	Subject     string
	Message     string
	Tags        []string
	CreatedAt   time.Time
}

// EngagementFeedbackIssue holds a deduplicated feedback issue group.
type EngagementFeedbackIssue struct {
	ID        string
	Reference string
	Kind      string
	Severity  string
	Status    string
	Target    string
	Reports   int
}

// EngagementFeedbackTotalsQuery returns total, previous-period, critical, and unresolved counts.
func EngagementFeedbackTotalsQuery(ctx context.Context, q database.DBTX, f EngagementFeedbackFilter) (EngagementFeedbackTotals, error) {
	var out EngagementFeedbackTotals
	err := q.QueryRow(ctx, `
select
 count(*) filter (where f.created_at >= $1 and f.created_at < $2)::int,
 count(*) filter (where f.created_at >= $3 and f.created_at < $1)::int,
 count(*) filter (where f.created_at >= $1 and f.created_at < $2 and f.severity='critical')::int,
 count(*) filter (where f.created_at >= $1 and f.created_at < $2 and f.status not in ('resolved','declined','duplicate'))::int
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $3 and f.created_at < $2
  and ($4='' or (f.target_type='problem' and f.target_id=$4))
  and ($5='' or (f.target_type='plan' and f.target_id=$5))
  and ($6='' or $6=any(f.tags))`, f.From, f.To, f.PreviousFrom, f.ProblemID, f.PlanID, f.Pattern).Scan(
		&out.Total, &out.PreviousTotal, &out.Critical, &out.Unresolved,
	)
	return out, err
}

// EngagementFeedbackKindsQuery returns product_feedback counts grouped by kind.
func EngagementFeedbackKindsQuery(ctx context.Context, q database.DBTX, f EngagementFeedbackFilter) ([]EngagementFeedbackCount, error) {
	rows, err := q.Query(ctx, `
select f.kind, count(*)::int from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $1 and f.created_at < $2
  and ($3='' or (f.target_type='problem' and f.target_id=$3))
  and ($4='' or (f.target_type='plan' and f.target_id=$4))
  and ($5='' or $5=any(f.tags))
group by f.kind order by 2 desc, 1`, f.From, f.To, f.ProblemID, f.PlanID, f.Pattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementFeedbackCount{}
	for rows.Next() {
		var x EngagementFeedbackCount
		if err := rows.Scan(&x.Label, &x.Count); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// EngagementFeedbackRecordsQuery returns product_feedback records across [PreviousFrom, To).
func EngagementFeedbackRecordsQuery(ctx context.Context, q database.DBTX, f EngagementFeedbackFilter) ([]EngagementFeedbackRecord, error) {
	rows, err := q.Query(ctx, `
select f.id::text, coalesce(f.reference,''), f.kind, coalesce(f.severity,''), f.status,
       coalesce(f.target_type,''), coalesce(f.target_id,''), coalesce(f.target_label,''),
       coalesce(f.subject,''), coalesce(f.description,''), coalesce(f.tags,'{}'::text[]), f.created_at
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $1 and f.created_at < $2
  and ($3='' or (f.target_type='problem' and f.target_id=$3))
  and ($4='' or (f.target_type='plan' and f.target_id=$4))
  and ($5='' or $5=any(f.tags))
order by f.created_at desc, f.id`, f.PreviousFrom, f.To, f.ProblemID, f.PlanID, f.Pattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementFeedbackRecord{}
	for rows.Next() {
		var x EngagementFeedbackRecord
		if err := rows.Scan(&x.ID, &x.Reference, &x.Kind, &x.Severity, &x.Status,
			&x.TargetType, &x.TargetID, &x.TargetLabel, &x.Subject, &x.Message, &x.Tags, &x.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// EngagementFeedbackIssuesQuery returns top 30 deduplicated feedback issue groups.
func EngagementFeedbackIssuesQuery(ctx context.Context, q database.DBTX, f EngagementFeedbackFilter) ([]EngagementFeedbackIssue, error) {
	rows, err := q.Query(ctx, `
select coalesce(root.id, f.id)::text id,
       max(coalesce(root.reference, f.reference, '')) reference,
       max(coalesce(root.kind, f.kind)) kind,
       case max(case f.severity when 'critical' then 4 when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end)
         when 4 then 'critical' when 3 then 'high' when 2 then 'medium' when 1 then 'low' else '' end severity,
       max(coalesce(root.status, f.status)) status,
       coalesce(max(coalesce(nullif(root.target_label,''), nullif(f.target_label,''), nullif(root.target_id,''), nullif(f.target_id,''))), '') target,
       count(*)::int reports
from crm_ops.tickets f
left join crm_ops.tickets root on root.id=f.duplicate_of
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $1 and f.created_at < $2
  and ($3='' or (f.target_type='problem' and f.target_id=$3))
  and ($4='' or (f.target_type='plan' and f.target_id=$4))
  and ($5='' or $5=any(f.tags))
group by coalesce(root.id, f.id)
order by max(case f.severity when 'critical' then 4 when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end) desc,
         count(*) desc, reference limit 30`, f.From, f.To, f.ProblemID, f.PlanID, f.Pattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementFeedbackIssue{}
	for rows.Next() {
		var x EngagementFeedbackIssue
		if err := rows.Scan(&x.ID, &x.Reference, &x.Kind, &x.Severity, &x.Status, &x.Target, &x.Reports); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// EngagementDailyFeedbackCounts returns UTC-day counts of public product_feedback tickets.
func EngagementDailyFeedbackCounts(ctx context.Context, q database.DBTX, from, to time.Time) (map[string]int, error) {
	rows, err := q.Query(ctx, `
select (f.created_at at time zone 'UTC')::date, count(*)::int
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal
  and f.created_at >= $1 and f.created_at < $2
group by 1`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var day time.Time
		var n int
		if err := rows.Scan(&day, &n); err != nil {
			return nil, err
		}
		out[day.Format("2006-01-02")] = n
	}
	return out, rows.Err()
}
