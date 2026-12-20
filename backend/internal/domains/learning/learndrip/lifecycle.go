package learndrip

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
)

// Lifecycle mail that is not a calendar step (migration 282).
//
// The onboarding drip is keyed to the account's age. These two passes are keyed
// to what the learner did: a win-back after a quiet spell, and a same-day note
// when a Free account spends its daily run allowance. Both go through the same
// gates as every drip (a proved address, not opted out, not on a paid plan),
// latch in learning_lifecycle_mail, and honour the one-lifecycle-mail-per-day
// cap (notMailedTodaySQL).

const (
	defaultWinbackAfter = 10 * 24 * time.Hour
	cancelOfferAfter    = 7 * 24 * time.Hour
	stepWinback         = "winback"
	stepQuota           = "quota"
	stepCancelOffer     = "cancel_offer"
)

// notMailedTodaySQL caps lifecycle mail at one per profile per UTC day. It
// reads the drip's sent marks and the lifecycle latch; $1 is the pass's `now`.
// Every pass joins it: the four calendar steps, win-back, and the allowance
// note. The day-two and day-four steps used to be exempt on the theory that
// they never share a day, but the step grace keeps the day-two recall open
// until day five, so both went out in one pass to an account first mailable
// on day four. The recall is also left out once the timeline is due
// (dripStepColumns), so that account gets the timeline alone.
const notMailedTodaySQL = `
  and not exists (
    select 1 from public.learning_lifecycle_mail lm
    where lm.profile_id = p.id
      and lm.sent_on = ($1::timestamptz at time zone 'utc')::date
  )
  and not exists (
    select 1 from public.learning_winback_offer wo
    where wo.profile_id = p.id
      and (wo.sent_at at time zone 'utc')::date = ($1::timestamptz at time zone 'utc')::date
  )
  and not exists (
    select 1 from public.learning_onboarding_drip dm
    where dm.profile_id = p.id
      and ($1::timestamptz at time zone 'utc')::date in (
        (dm.recall_sent_at at time zone 'utc')::date,
        (dm.timeline_sent_at at time zone 'utc')::date,
        (dm.day7_sent_at at time zone 'utc')::date,
        (dm.day14_sent_at at time zone 'utc')::date
      )
  )`

// notPaidSQL leaves out every paid or grace subscription: lifecycle mail
// sells the plan, and a subscriber already has it. A gift/referral comp and
// dunning only count while their period lasts (entitlement.EffectivePlanIDAt;
// same rule as reviewDigestSignalQuery): nothing resets an expired comp's
// status, so a bare 'comp' match dropped every gifted or referred learner
// from all lifecycle mail for good. A live company seat is paid for too. $1 is
// the pass's now in every caller.
const notPaidSQL = `
  and not (
    (p.company_access_until is not null and p.company_access_until > $1)
    or lower(btrim(coalesce(p.subscription_status, ''))) in ('active', 'trialing')
    or (
      lower(btrim(coalesce(p.subscription_status, ''))) = 'comp'
      and (p.current_period_end is null or p.current_period_end > $1)
    )
    or (
      lower(btrim(coalesce(p.subscription_status, ''))) in ('past_due', 'unpaid')
      and p.current_period_end > $1
    )
  )`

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

const winbackQuerySQL = `
with last_activity as (
  select d.profile_id,
         max(d.day) as last_day,
         max(coalesce(d.last_at, d.first_at)) as last_active_at
  from public.learning_activity_days d
  group by d.profile_id
  having max(d.day) <= ($4::timestamptz at time zone 'utc')::date
)
select p.id::text, p.email, coalesce(p.display_name, ''), true
from last_activity a
join public.profiles p on p.id = a.profile_id
where not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null
  and not exists (
    select 1 from public.learning_lifecycle_mail m
    where m.profile_id = p.id and m.kind = 'winback' and m.sent_at >= a.last_active_at
  )
  ` + verifiedRecipientSQL + notOptedOutSQL + notPaidSQL + notMailedTodaySQL + `
  and p.id <> all(coalesce($3::uuid[], '{}'::uuid[]))
order by a.last_day
limit $2`

// sendWinback mails learners whose last activity day is at least winbackAfter
// ago, once per quiet episode: a learner who comes back and goes quiet again
// is eligible again, one who never returns is not mailed twice.
//
// The episode latch compares instants. Compared by day, a learner who came
// back the day the win-back went out (the likeliest day to answer it) had
// last_day = sent_on, so that mail covered every later quiet spell too.
func (w *Worker) sendWinback(ctx context.Context) error {
	now := w.now()
	cutoff := now.Add(-w.winbackAfterOrDefault())
	rows, err := w.pool.Query(ctx, winbackQuerySQL, now, w.limit(), w.failures.held(stepWinback, now), cutoff)
	if err != nil {
		return err
	}
	recipients, err := pgx.CollectRows(rows, pgx.RowToStructByPos[dripRecipient])
	if err != nil {
		return err
	}
	return w.deliver(ctx, stepWinback, now, recipients, winbackCopy, `
insert into public.learning_lifecycle_mail (profile_id, kind, sent_on, sent_at)
values ($1::uuid, 'winback', ($2::timestamptz at time zone 'utc')::date, $2)
on conflict (profile_id, kind, sent_on) do nothing`)
}

// sendQuotaExhausted mails a Free account the day it spends its last run,
// once. The allowance is read off the meter: a balance at zero and a spend
// today, so a learner who merely opened the app is never told they ran out.
func (w *Worker) sendQuotaExhausted(ctx context.Context) error {
	if !w.quotaMail {
		return nil
	}
	now := w.now()
	rows, err := w.pool.Query(ctx, `
select p.id::text, p.email, coalesce(p.display_name, ''), true
from public.profiles p
join billing.meter_balances b on b.profile_id = p.id and b.meter_key = 'sandbox_runs'
where b.balance <= 0
  and exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = p.id and l.meter_key = 'sandbox_runs'
      and l.reason = 'sandbox_run' and l.delta < 0
      and l.created_at >= date_trunc('day', $1::timestamptz at time zone 'utc') at time zone 'utc'
  )
  and not exists (
    select 1 from public.learning_lifecycle_mail m
    where m.profile_id = p.id and m.kind = 'quota'
      and m.sent_on = ($1::timestamptz at time zone 'utc')::date
  )
  and not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null
  `+verifiedRecipientSQL+notOptedOutSQL+notPaidSQL+notMailedTodaySQL+`
  and p.id <> all(coalesce($3::uuid[], '{}'::uuid[]))
order by b.updated_at
limit $2`, now, w.limit(), w.failures.held(stepQuota, now))
	if err != nil {
		return err
	}
	recipients, err := pgx.CollectRows(rows, pgx.RowToStructByPos[dripRecipient])
	if err != nil {
		return err
	}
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
  -- The webhook records a cancellation with the plan it moves to ('free') in
  -- plan_id and the one it left in previous_plan, so a row names its paid plan
  -- in either column.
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
select p.id::text, p.email, coalesce(p.display_name, ''), true
from latest_paid_event last
join public.profiles p on p.id = last.profile_id
where last.plan_id = 'pro'
  and last.status in ('canceled', 'none')
  and last.created_at <= $4
  and not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null
  and not exists (select 1 from public.learning_winback_offer o where o.profile_id = p.id)
  ` + verifiedRecipientSQL + notOptedOutSQL + notPaidSQL + notMailedTodaySQL + `
  and p.id <> all(coalesce($3::uuid[], '{}'::uuid[]))
order by last.created_at
limit $2`

// sendCancelOffer mails a member once, no sooner than seven days after their Pro plan ended,
// if they have not come back to a paid plan. The latest subscription event
// (cancel intents excluded) must be the cancellation itself.
func (w *Worker) sendCancelOffer(ctx context.Context) error {
	now := w.now()
	rows, err := w.pool.Query(ctx, cancelOfferQuerySQL, now, w.limit(), w.failures.held(stepCancelOffer, now), now.Add(-cancelOfferAfter))
	if err != nil {
		return err
	}
	recipients, err := pgx.CollectRows(rows, pgx.RowToStructByPos[dripRecipient])
	if err != nil {
		return err
	}
	return w.deliver(ctx, stepCancelOffer, now, recipients, cancelOfferCopy, `
insert into public.learning_winback_offer (profile_id, sent_at)
values ($1::uuid, $2)
on conflict (profile_id) do nothing`)
}
