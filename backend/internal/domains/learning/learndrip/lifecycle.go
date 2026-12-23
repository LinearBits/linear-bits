package learndrip

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
)

const (
	defaultWinbackAfter = 10 * 24 * time.Hour
	cancelOfferAfter    = 7 * 24 * time.Hour
	stepWinback         = "winback"
	stepQuota           = "quota"
	stepCancelOffer     = "cancel_offer"
)

func (w *Worker) winbackAfterOrDefault() time.Duration {
	if w.winbackAfter > 0 {
		return w.winbackAfter
	}
	return defaultWinbackAfter
}

func winbackCopy(rec dripRecipient) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(rec.DisplayName); name != "" {
		greeting = "Hi " + name + ","
	}
	return "A fresh start for your interview preparation",
		greeting + "\n\n" +
			"You don't need a three-hour marathon to get back in rhythm — **one 10-minute session is enough to spark momentum.** Choose a problem below, explain your approach aloud, and test an edge case.\n\n" +
			"Build skills for your next role at your own pace. You can run JavaScript locally in the browser on supported problems.",
		mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
		"Choose a practice problem"
}

func quotaExhaustedCopy(rec dripRecipient) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(rec.DisplayName); name != "" {
		greeting = "Hi " + name + ","
	}
	return "You used today's sandbox runs",
		greeting + "\n\n" +
			"**Strong study session — you used today's hosted runs.** You can keep practicing right away with browser-local JavaScript on supported problems.\n\n" +
			"See Pricing for the Pro plan's daily hosted run and debug allowances.",
		mail.WithCampaign("/pricing?offer=runs", mail.EmailDripCampaign),
		"Compare Free and Pro"
}

func (w *Worker) sendWinback(ctx context.Context) error {
	if err := w.requirePorts(); err != nil {
		return err
	}
	now := w.now()
	heldSet := idSet(w.failures.held(stepWinback, now))
	quiet, err := w.learning.ListQuietActivityProfiles(ctx, now.Add(-w.winbackAfterOrDefault()))
	if err != nil {
		return err
	}
	if len(quiet) == 0 {
		return nil
	}
	candIDs := make([]string, 0, len(quiet))
	lastActive := make(map[string]time.Time, len(quiet))
	for _, q := range quiet {
		if heldSet[q.ProfileID] {
			continue
		}
		candIDs = append(candIDs, q.ProfileID)
		lastActive[q.ProfileID] = q.LastActiveAt
	}
	if len(candIDs) == 0 {
		return nil
	}
	rows, err := w.pool.Query(ctx, `
select m.profile_id::text, max(m.sent_at)
from public.learning_lifecycle_mail m
where m.profile_id = any($1::uuid[]) and m.kind = 'winback'
group by m.profile_id`, candIDs)
	if err != nil {
		return err
	}
	lastSent := make(map[string]time.Time)
	for rows.Next() {
		var id string
		var at time.Time
		if err := rows.Scan(&id, &at); err != nil {
			rows.Close()
			return err
		}
		lastSent[id] = at
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	filtered := make([]string, 0, len(candIDs))
	for _, id := range candIDs {
		if at, ok := lastSent[id]; ok && !at.Before(lastActive[id]) {
			continue
		}
		filtered = append(filtered, id)
	}
	eligible, err := w.filterEligibleProfiles(ctx, now, filtered, nil, true, true)
	if err != nil {
		return err
	}
	if len(eligible) > w.limit() {
		eligible = eligible[:w.limit()]
	}
	recipients := toRecipients(eligible, true)
	return w.deliver(ctx, stepWinback, now, recipients, winbackCopy, `
insert into public.learning_lifecycle_mail (profile_id, kind, sent_on, sent_at)
values ($1::uuid, 'winback', ($2::timestamptz at time zone 'utc')::date, $2)
on conflict (profile_id, kind, sent_on) do nothing`)
}

func (w *Worker) sendQuotaExhausted(ctx context.Context) error {
	if !w.quotaMail {
		return nil
	}
	if err := w.requirePorts(); err != nil {
		return err
	}
	now := w.now()
	held := w.failures.held(stepQuota, now)
	rows, err := w.pool.Query(ctx, `
select b.profile_id::text
from billing.meter_balances b
where b.meter_key = 'sandbox_runs'
  and b.balance <= 0
  and exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = b.profile_id and l.meter_key = 'sandbox_runs'
      and l.reason = 'sandbox_run' and l.delta < 0
      and l.created_at >= date_trunc('day', $1::timestamptz at time zone 'utc') at time zone 'utc'
  )
  and b.profile_id <> all(coalesce($3::uuid[], '{}'::uuid[]))
order by b.updated_at
limit $2`, now, w.limit()*4, held)
	if err != nil {
		return err
	}
	candIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(candIDs) == 0 {
		return nil
	}
	mrows, err := w.pool.Query(ctx, `
select m.profile_id::text
from public.learning_lifecycle_mail m
where m.profile_id = any($1::uuid[]) and m.kind = 'quota'
  and m.sent_on = ($2::timestamptz at time zone 'utc')::date`, candIDs, now)
	if err != nil {
		return err
	}
	already, err := pgx.CollectRows(mrows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	alreadySet := idSet(already)
	unsent := make([]string, 0, len(candIDs))
	for _, id := range candIDs {
		if !alreadySet[id] {
			unsent = append(unsent, id)
		}
	}
	eligible, err := w.filterEligibleProfiles(ctx, now, unsent, nil, true, true)
	if err != nil {
		return err
	}
	if len(eligible) > w.limit() {
		eligible = eligible[:w.limit()]
	}
	recipients := toRecipients(eligible, true)
	return w.deliver(ctx, stepQuota, now, recipients, quotaExhaustedCopy, `
insert into public.learning_lifecycle_mail (profile_id, kind, sent_on, sent_at)
values ($1::uuid, 'quota', ($2::timestamptz at time zone 'utc')::date, $2)
on conflict (profile_id, kind, sent_on) do nothing`)
}

func cancelOfferCopy(rec dripRecipient) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(rec.DisplayName); name != "" {
		greeting = "Hi " + name + ","
	}
	return "Your saved learning can pick up where you left it",
		greeting + "\n\n" +
			"Your Pro plan has ended. The notes, reviews, and practice progress you saved stay on your account. On Free, new work is kept in the browser you use, and Pro syncs it back to your account on every device.\n\n" +
			"If you need saved learning, hosted runs, or more live collaboration again, compare billing periods on Pricing.",
		mail.WithCampaign("/pricing?offer=winback", mail.EmailDripCampaign),
		"See the plans"
}

const cancelOfferQuerySQL = `
with latest_paid_event as (
  select distinct on (e.profile_id)
    e.profile_id,
    e.status,
    case when e.plan_id in ('pro', 'starter') then e.plan_id else e.previous_plan end as plan_id,
    e.created_at
  from billing.subscription_events e
  where e.profile_id is not null
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    and e.status <> 'cancel_intent'
  order by e.profile_id, e.created_at desc, e.id desc
)
select last.profile_id::text
from latest_paid_event last
where last.plan_id = 'pro'
  and last.status in ('canceled', 'none')
  and last.created_at <= $3
  and last.profile_id <> all(coalesce($2::uuid[], '{}'::uuid[]))
order by last.created_at
limit $1`

func (w *Worker) sendCancelOffer(ctx context.Context) error {
	if err := w.requirePorts(); err != nil {
		return err
	}
	now := w.now()
	rows, err := w.pool.Query(ctx, cancelOfferQuerySQL, w.limit()*4, w.failures.held(stepCancelOffer, now), now.Add(-cancelOfferAfter))
	if err != nil {
		return err
	}
	candIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(candIDs) == 0 {
		return nil
	}
	orows, err := w.pool.Query(ctx, `
select o.profile_id::text from public.learning_winback_offer o where o.profile_id = any($1::uuid[])`, candIDs)
	if err != nil {
		return err
	}
	already, err := pgx.CollectRows(orows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	alreadySet := idSet(already)
	unsent := make([]string, 0, len(candIDs))
	for _, id := range candIDs {
		if !alreadySet[id] {
			unsent = append(unsent, id)
		}
	}
	eligible, err := w.filterEligibleProfiles(ctx, now, unsent, nil, true, true)
	if err != nil {
		return err
	}
	if len(eligible) > w.limit() {
		eligible = eligible[:w.limit()]
	}
	recipients := toRecipients(eligible, true)
	return w.deliver(ctx, stepCancelOffer, now, recipients, cancelOfferCopy, `
insert into public.learning_winback_offer (profile_id, sent_at)
values ($1::uuid, $2)
on conflict (profile_id) do nothing`)
}

func idSet(ids []string) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out
}

func toRecipients(profiles []ProfileCandidate, ranCode bool) []dripRecipient {
	out := make([]dripRecipient, len(profiles))
	for i, p := range profiles {
		out[i] = dripRecipient{
			ProfileID:   p.ID,
			Email:       p.Email,
			DisplayName: p.DisplayName,
			RanCode:     ranCode,
		}
	}
	return out
}
