package admin

import (
	"context"
	"time"
)

// dashCounts is every scalar the dashboard shows. They are read in one round
// trip: as separate statements they were ~18 sequential counts over the largest
// tables, which is what pushed the dashboard into its request deadline.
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

const dashCountsQuery = `
select
  pc.users_total, pc.users_new7d, pc.users_prev7d, pc.admins, pc.starter, pc.pro,
  (select count(*) from public.courses where archived_at is null) as courses,
  (select count(*) from public.problems where archived_at is null) as problems,
  (select count(*) from public.items where archived_at is null) as items,
  0::int as companies,
  0::int as active_jobs,
  0::int as applications,
  pg.pages_total, pg.pages_published,
  -- Estimated, not counted. admin_audit_log is append-only and grows forever
  -- (every admin action, every refund, every config change), so an exact
  -- count(*) here is a sequential scan of the largest write-only table in the
  -- database on every dashboard poll. The dashboard shows this as an order of
  -- magnitude, not an audited figure. The audit LIST endpoint is what anyone
  -- reads for truth, and it is indexed and paginated.
  -- reltuples is -1 when the table has NEVER been analyzed, which is a
  -- different fact from "empty" — clamping it to 0 would report an audit log
  -- with rows in it as having none. A never-analyzed table is by definition
  -- new or tiny (autovacuum analyzes at ~50 rows), so counting that case
  -- exactly is cheap; the estimate takes over exactly when counting stops
  -- being cheap. CASE is lazy, so the count only runs on the -1 branch.
  (select case
     when c.reltuples < 0 then (select count(*) from kernel.audit_logs)
     else c.reltuples::bigint
   end from pg_class c where c.oid = 'kernel.audit_logs'::regclass) as audit_rows,
  (select count(*) from public.achievements) as achievements,
  null::float8 as poll_stale_minutes,
  (select extract(epoch from (now()-max(processed_at))) from billing.stripe_webhook_events) as webhook_lag_seconds
from (select
    count(*) filter (where is_anonymous=false and not is_test) as users_total,
    count(*) filter (where is_anonymous=false and not is_test and created_at > now()-interval '7 days') as users_new7d,
    count(*) filter (where is_anonymous=false and not is_test and created_at > now()-interval '14 days' and created_at <= now()-interval '7 days') as users_prev7d,
    count(*) filter (where is_admin=true or admin_role='admin') as admins,
    count(*) filter (where plan_id='starter' and subscription_status in ('active','trialing','comp')
      and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now())) and not is_test) as starter,
    count(*) filter (where plan_id='pro' and subscription_status in ('active','trialing','comp')
      and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now())) and not is_test) as pro
  from public.profiles) pc
cross join (select
    count(*) as pages_total,
    count(*) filter (where published=true) as pages_published
  from public.pages) pg`

// signupSeriesQuery is the 14-day signup sparkline. It counts the same
// population as users_new7d (members, not anonymous or seeded is_test
// accounts), so the trend under the "New 7d" tile cannot spike on QA signups
// the tile itself does not count. Days are UTC like every other dashboard
// chart, whatever the session TimeZone is.
const signupSeriesQuery = `
select to_char(d::date, 'YYYY-MM-DD') as day, coalesce(s.c, 0) as count
from generate_series((now() at time zone 'utc')::date - interval '13 days', (now() at time zone 'utc')::date, interval '1 day') d
left join (
  select (created_at at time zone 'utc')::date cd, count(*) c
  from public.profiles
  where is_anonymous = false and not is_test and created_at > now() - interval '14 days'
  group by cd
) s on s.cd = d::date
order by d`

// dashboardCounts returns one indivisible snapshot. A failed aggregate must not
// be serialized as an authoritative set of zeros.
func (h *Handler) dashboardCounts(ctx context.Context) (dashCounts, error) {
	var c dashCounts
	err := h.db.Pool().QueryRow(ctx, dashCountsQuery).Scan(
		&c.usersTotal, &c.usersNew7d, &c.usersPrev7d, &c.admins,
		&c.starter, &c.pro,
		&c.courses, &c.problems, &c.items,
		&c.companies, &c.activeJobs, &c.applications,
		&c.pagesTotal, &c.pagesPublished,
		&c.auditRows, &c.achievements,
		&c.pollStaleMinutes, &c.webhookLagSeconds,
	)
	return c, err
}

func (h *Handler) querySignupSeries(ctx context.Context) ([]map[string]any, error) {
	rows, err := h.db.Pool().Query(ctx, signupSeriesQuery)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	series := make([]map[string]any, 0, 14)
	for rows.Next() {
		var day string
		var c int
		if err := rows.Scan(&day, &c); err != nil {
			return nil, err
		}
		series = append(series, map[string]any{"date": day, "count": c})
	}
	if err := rows.Err(); err != nil {
		return nil, err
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
