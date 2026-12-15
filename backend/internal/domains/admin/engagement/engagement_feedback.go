package engagement

import (
	"context"
	"fmt"
)

type feedbackCount struct {
	Label string `json:"label"`
	Count int    `json:"count"`
}

type feedbackIssue struct {
	ID        string `json:"id"`
	Reference string `json:"reference"`
	Kind      string `json:"kind"`
	Severity  string `json:"severity"`
	Status    string `json:"status"`
	Target    string `json:"target"`
	Reports   int    `json:"reports"`
}

type feedbackAction struct {
	Issue          string              `json:"issue"`
	Category       string              `json:"category"`
	Frequency      int                 `json:"frequency"`
	Impact         string              `json:"impact"`
	Priority       string              `json:"priority"`
	Recommendation string              `json:"recommendation"`
	Evidence       string              `json:"evidence"`
	RootCause      string              `json:"rootCause"`
	References     []feedbackReference `json:"references"`
}

type feedbackAnalysis struct {
	Total         int              `json:"total"`
	PreviousTotal int              `json:"previousTotal"`
	Critical      int              `json:"critical"`
	Unresolved    int              `json:"unresolved"`
	Kinds         []feedbackCount  `json:"kinds"`
	Themes        []feedbackCount  `json:"themes"`
	Signals       []feedbackSignal `json:"signals"`
	Issues        []feedbackIssue  `json:"issues"`
	Actions       []feedbackAction `json:"actions"`
	Method        string           `json:"method"`
}

func (h *Handler) queryFeedbackAnalysis(ctx context.Context, w engagementWindow) (feedbackAnalysis, error) {
	out := feedbackAnalysis{
		Kinds: []feedbackCount{}, Themes: []feedbackCount{}, Signals: []feedbackSignal{}, Issues: []feedbackIssue{}, Actions: []feedbackAction{},
		Method: "Normalized topics use explicit targets and deterministic language rules. Related topics are triage groups, not confirmed duplicates or root causes; message text is processed in memory and is not exposed in analytics or sent to an AI model.",
	}
	pool := h.db.Pool()
	err := pool.QueryRow(ctx, `
select
 count(*) filter (where f.created_at >= $1 and f.created_at < $2)::int,
 count(*) filter (where f.created_at >= $3 and f.created_at < $1)::int,
 count(*) filter (where f.created_at >= $1 and f.created_at < $2 and f.severity='critical')::int,
 count(*) filter (where f.created_at >= $1 and f.created_at < $2 and f.status not in ('resolved','declined','duplicate'))::int
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $3 and f.created_at < $2
  and ($4='' or (f.target_type='problem' and f.target_id=$4))
  and ($5='' or (f.target_type='plan' and f.target_id=$5))
  and ($6='' or $6=any(f.tags))`, w.From, w.To, w.PreviousFrom, w.ProblemID, w.PlanID, w.Pattern).Scan(
		&out.Total, &out.PreviousTotal, &out.Critical, &out.Unresolved,
	)
	if err != nil {
		return out, fmt.Errorf("feedback totals: %w", err)
	}
	rows, err := pool.Query(ctx, `
select f.kind, count(*)::int from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $1 and f.created_at < $2
  and ($3='' or (f.target_type='problem' and f.target_id=$3))
  and ($4='' or (f.target_type='plan' and f.target_id=$4))
  and ($5='' or $5=any(f.tags))
group by f.kind order by 2 desc, 1`, w.From, w.To, w.ProblemID, w.PlanID, w.Pattern)
	if err != nil {
		return out, fmt.Errorf("feedback kinds: %w", err)
	}
	for rows.Next() {
		var x feedbackCount
		if err = rows.Scan(&x.Label, &x.Count); err != nil {
			break
		}
		out.Kinds = append(out.Kinds, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("feedback kinds: %w", err)
	}
	rows, err = pool.Query(ctx, `
select f.id::text, coalesce(f.reference,''), f.kind, coalesce(f.severity,''), f.status,
       coalesce(f.target_type,''), coalesce(f.target_id,''), coalesce(f.target_label,''),
       coalesce(f.subject,''), coalesce(f.description,''), coalesce(f.tags,'{}'::text[]), f.created_at
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $1 and f.created_at < $2
  and ($3='' or (f.target_type='problem' and f.target_id=$3))
  and ($4='' or (f.target_type='plan' and f.target_id=$4))
  and ($5='' or $5=any(f.tags))
order by f.created_at desc, f.id`, w.PreviousFrom, w.To, w.ProblemID, w.PlanID, w.Pattern)
	if err != nil {
		return out, fmt.Errorf("feedback topic records: %w", err)
	}
	records := []feedbackRecord{}
	for rows.Next() {
		var x feedbackRecord
		if err = rows.Scan(&x.ID, &x.Reference, &x.Kind, &x.Severity, &x.Status,
			&x.TargetType, &x.TargetID, &x.TargetLabel, &x.Subject, &x.Message, &x.Tags, &x.CreatedAt); err != nil {
			break
		}
		records = append(records, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("feedback topic records: %w", err)
	}
	out.Themes, out.Signals, out.Actions = feedbackTopics(records, w.From, w.To)
	rows, err = pool.Query(ctx, `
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
         count(*) desc, reference limit 30`, w.From, w.To, w.ProblemID, w.PlanID, w.Pattern)
	if err != nil {
		return out, fmt.Errorf("feedback issues: %w", err)
	}
	for rows.Next() {
		var x feedbackIssue
		if err = rows.Scan(&x.ID, &x.Reference, &x.Kind, &x.Severity, &x.Status, &x.Target, &x.Reports); err != nil {
			break
		}
		out.Issues = append(out.Issues, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("feedback issues: %w", err)
	}
	return out, nil
}
