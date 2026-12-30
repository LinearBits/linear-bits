package admin

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func toAuditRow(a audit.LogRow) auditRow {
	return auditRow{
		ID: a.ID, SourceDomain: a.SourceDomain, TenantID: a.TenantID,
		ActorID: a.ActorID, ActorEmail: a.ActorEmail, ActorRole: a.ActorRole,
		Action: a.Action, Resource: a.Resource, RecordID: a.RecordID,
		Summary: a.Summary, IP: a.IP, RequestID: a.RequestID, CreatedAt: a.CreatedAt,
	}
}

func (h *Handler) listAuditLogs(
	ctx context.Context,
	whereSQL string,
	args []any,
	start, limit int,
) ([]auditRow, int, error) {
	var total int
	var rows []audit.LogRow
	err := database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		var isCount bool
		var qErr error
		rows, total, isCount, qErr = audit.ListLogs(ctx, tx, whereSQL, args, start, limit)
		if qErr != nil {
			if isCount {
				return fmt.Errorf("count: %w", qErr)
			}
			return fmt.Errorf("list: %w", qErr)
		}
		return nil
	})
	if err != nil {
		return nil, 0, err
	}
	out := make([]auditRow, len(rows))
	for i, r := range rows {
		out[i] = toAuditRow(r)
	}
	return out, total, nil
}

func (h *Handler) loadAuditDetail(ctx context.Context, id int64) (auditDetail, error) {
	var d audit.LogDetail
	err := database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		var qErr error
		d, qErr = audit.LoadLogDetail(ctx, tx, id)
		return qErr
	})
	if err != nil {
		return auditDetail{}, err
	}
	a := auditDetail{auditRow: toAuditRow(d.LogRow), UserAgent: d.UserAgent}
	if len(d.Before) > 0 {
		a.Before = d.Before
	}
	if len(d.After) > 0 {
		a.After = d.After
	}
	return a, nil
}

func (h *Handler) loadAuditFacets(ctx context.Context, visibility string) (actions, resources, sources []auditFacet, err error) {
	actions, resources, sources = []auditFacet{}, []auditFacet{}, []auditFacet{}
	var af, rf, sf []audit.FacetCount
	err = database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		var qErr error
		af, rf, sf, qErr = audit.LoadFacets(ctx, tx, visibility)
		return qErr
	})
	if err != nil {
		return nil, nil, nil, err
	}
	for _, f := range af {
		actions = append(actions, auditFacet{Value: f.Value, Count: f.Count})
	}
	for _, f := range rf {
		resources = append(resources, auditFacet{Value: f.Value, Count: f.Count})
	}
	for _, f := range sf {
		sources = append(sources, auditFacet{Value: f.Value, Count: f.Count})
	}
	return actions, resources, sources, nil
}
