package admin

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
)

func (h *Handler) listClientErrorGroups(
	ctx context.Context,
	window, statusFilter, source, search string,
	start, end int,
) ([]clientErrorGroup, int, error) {
	raw, err := h.h1.ClientErrors.ListGroupedReports(ctx, window)
	if err != nil {
		return nil, 0, err
	}
	hasTriage, err := opsalert.HasTriageTable(ctx, h.db.Pool())
	if err != nil {
		return nil, 0, err
	}
	triageMap := map[string]opsalert.TriageRow{}
	if hasTriage && len(raw) > 0 {
		fps := make([]string, len(raw))
		for i, g := range raw {
			fps[i] = g.Fingerprint
		}
		triageMap, err = opsalert.ListTriageByFingerprints(ctx, h.db.Pool(), fps)
		if err != nil {
			return nil, 0, err
		}
	}
	searchLower := strings.ToLower(search)
	filtered := make([]clientErrorGroup, 0, len(raw))
	for _, g := range raw {
		tStatus, tNote := "open", ""
		if t, ok := triageMap[g.Fingerprint]; ok {
			tStatus, tNote = t.Status, t.Note
		}
		if statusFilter != "all" && tStatus != statusFilter {
			continue
		}
		if source == "backend" && g.App != "backend" {
			continue
		}
		if source == "browser" && g.App == "backend" {
			continue
		}
		if searchLower != "" {
			haystack := strings.ToLower(strings.Join([]string{g.Name, g.Message, g.Where, g.Release}, " "))
			if !strings.Contains(haystack, searchLower) {
				continue
			}
		}
		filtered = append(filtered, clientErrorGroup{
			Fingerprint: g.Fingerprint, Count: g.Count, AffectedUsers: g.AffectedUsers,
			FirstSeen: g.FirstSeen, LastSeen: g.LastSeen, Name: g.Name, Message: g.Message,
			Where: g.Where, App: g.App, Release: g.Release, Status: tStatus, Note: tNote,
		})
	}
	total := len(filtered)
	if start >= total {
		return []clientErrorGroup{}, total, nil
	}
	if end > total {
		end = total
	}
	return filtered[start:end], total, nil
}

func (h *Handler) listClientErrorReports(
	ctx context.Context,
	fingerprint, window string,
	start, end int,
) ([]clientErrorReport, error) {
	rows, err := h.h1.ClientErrors.ListReportsByFingerprint(ctx, fingerprint, window, start, end-start)
	if err != nil {
		return nil, err
	}
	out := make([]clientErrorReport, len(rows))
	for i, r := range rows {
		out[i] = clientErrorReport{
			ID: r.ID, ProfileID: r.ProfileID, Name: r.Name, Message: r.Message, Stack: r.Stack,
			Where: r.Where, URL: r.URL, Release: r.Release, App: r.App, Tags: r.Tags,
			Extra: r.Extra, UserAgent: r.UserAgent, OccurredAt: r.OccurredAt, ReceivedAt: r.ReceivedAt,
		}
	}
	return out, nil
}
