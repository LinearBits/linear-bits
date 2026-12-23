package admin

import (
	"context"
	"encoding/json"
	"errors"
)

var errClientErrorCountFailed = errors.New("client error count failed")

func (h *Handler) listClientErrorGroups(
	ctx context.Context,
	window, triageJoin, statusWhere, search string,
	start, end int,
) ([]clientErrorGroup, int, error) {
	grouped := clientErrorGroupedCTE(window)
	listSQL := clientErrorListSQL(grouped, triageJoin, statusWhere)

	rows, err := h.db.Pool().Query(ctx, listSQL, search, likeContains(search), end-start, start)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var total int
	groups := make([]clientErrorGroup, 0, end-start)
	for rows.Next() {
		var g clientErrorGroup
		var rowTotal int
		if err := rows.Scan(
			&g.Fingerprint, &g.Count, &g.AffectedUsers, &g.FirstSeen, &g.LastSeen,
			&g.Name, &g.Message, &g.Where, &g.App, &g.Release, &g.Status, &g.Note, &rowTotal,
		); err != nil {
			return nil, 0, err
		}
		total = rowTotal
		groups = append(groups, g)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	// Only fall back to a count query when a non-zero offset lands past the
	// last page so the caller still receives an accurate total.
	if len(groups) == 0 && start > 0 {
		if err := h.db.Pool().QueryRow(ctx, grouped+`
select count(*)::int from g `+triageJoin+` `+statusWhere, search, likeContains(search)).Scan(&total); err != nil {
			return nil, 0, errors.Join(errClientErrorCountFailed, err)
		}
	}
	return groups, total, nil
}

func (h *Handler) listClientErrorReports(
	ctx context.Context,
	fingerprint, window string,
	start, end int,
) ([]clientErrorReport, error) {
	rows, err := h.db.Pool().Query(ctx, `
select id::text, profile_id::text, name, message, stack, where_at, url,
       release_id, app, tags, extra, user_agent, occurred_at, received_at
from public.client_error_reports
where fingerprint = $1 and received_at > now() - interval '`+window+`'
order by received_at desc, id desc
limit $2 offset $3`, fingerprint, end-start, start)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	reports := make([]clientErrorReport, 0, end-start)
	for rows.Next() {
		var rep clientErrorReport
		var tags, extra []byte
		if err := rows.Scan(
			&rep.ID, &rep.ProfileID, &rep.Name, &rep.Message, &rep.Stack, &rep.Where,
			&rep.URL, &rep.Release, &rep.App, &tags, &extra, &rep.UserAgent,
			&rep.OccurredAt, &rep.ReceivedAt,
		); err != nil {
			return nil, err
		}
		rep.Tags = json.RawMessage(tags)
		rep.Extra = json.RawMessage(extra)
		reports = append(reports, rep)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return reports, nil
}
