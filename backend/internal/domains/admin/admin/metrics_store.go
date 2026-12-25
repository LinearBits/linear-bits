package admin

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
)

type dashCounts struct {
	usersTotal, usersNew7d, usersPrev7d, admins int
	starter, pro                                int
	courses, problems, items                    int
	companies, activeJobs, applications         int
	pagesTotal, pagesPublished                  int
	achievements                                int
	auditRows                                   int64
	pollStaleMinutes, webhookLagSeconds         *float64
}

func (h *Handler) dashboardCounts(ctx context.Context) (dashCounts, error) {
	if h.h1.Profiles == nil || h.h1.Billing == nil {
		return dashCounts{}, errH1PortsUnavailable
	}
	var c dashCounts
	pc, err := h.h1.Profiles.QueryDashboardProfileCounts(ctx)
	if err != nil {
		return c, err
	}
	c.usersTotal = pc.UsersTotal
	c.usersNew7d = pc.UsersNew7d
	c.usersPrev7d = pc.UsersPrev7d
	c.admins = pc.Admins
	c.starter = pc.Starter
	c.pro = pc.Pro

	if h.h2.Content == nil || h.h2.Learning == nil {
		return dashCounts{}, errH2PortsUnavailable
	}
	c.courses, c.problems, c.items, err = h.h2.Content.QueryDashboardCatalogCounts(ctx)
	if err != nil {
		return c, err
	}
	if err := h.db.Pool().QueryRow(ctx, `
select
  (select count(*) from platform.pages),
  (select count(*) filter (where published=true) from platform.pages)`).Scan(
		&c.pagesTotal, &c.pagesPublished,
	); err != nil {
		return c, err
	}
	c.achievements, err = h.h2.Learning.CountDashboardAchievements(ctx)
	if err != nil {
		return c, err
	}
	c.auditRows, err = audit.EstimatedRowCount(ctx, h.db.Pool())
	if err != nil {
		return c, err
	}
	wm, err := h.h1.Billing.QueryStripeWebhookMetrics(ctx, 15)
	if err != nil {
		return c, err
	}
	c.webhookLagSeconds = wm.LagSeconds
	return c, nil
}

func (h *Handler) querySignupSeries(ctx context.Context) ([]map[string]any, error) {
	if h.h1.Profiles == nil {
		return nil, errH1PortsUnavailable
	}
	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	start := today.AddDate(0, 0, -13)
	counts := map[string]int{}
	for _, p := range profiles {
		if p.IsAnonymous || p.IsTest {
			continue
		}
		d := p.CreatedAt.UTC()
		if !d.Before(start) {
			counts[d.Format("2006-01-02")]++
		}
	}
	series := make([]map[string]any, 0, 14)
	for i := 0; i < 14; i++ {
		day := start.AddDate(0, 0, i).Format("2006-01-02")
		series = append(series, map[string]any{"date": day, "count": counts[day]})
	}
	return series, nil
}

func (h *Handler) measureDBLatencyMs(ctx context.Context) (int64, error) {
	t0 := time.Now()
	if _, err := h.db.Pool().Exec(ctx, `select 1`); err != nil {
		return 0, err
	}
	return time.Since(t0).Milliseconds(), nil
}
