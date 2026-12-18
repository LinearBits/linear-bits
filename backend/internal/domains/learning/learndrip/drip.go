package learndrip

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	defaultRecallAfter   = 48 * time.Hour
	defaultTimelineAfter = 96 * time.Hour
	defaultDay7After     = 7 * 24 * time.Hour
	defaultDay14After    = 14 * 24 * time.Hour
	dripTick             = 15 * time.Minute
	dripPageSize         = 100

	// A recipient whose send fails waits out a doubling delay and is given up on
	// after maxSendAttempts, the shape of the notification outbox's retry policy
	// scaled to this worker's tick. Ten attempts span about a day and a half, which
	// rides out an ordinary provider outage before a mail is abandoned.
	maxSendAttempts = 10
	maxRetryDelay   = 6 * time.Hour

	// dripStepGrace is how late a calendar step may still go out. It outlasts
	// the whole retry schedule above. A step that fell due while the account
	// could not be mailed (on a paid plan, an unproved address, the worker
	// switched off or without API_PUBLIC_URL) is moot by the time it could be:
	// without the bound, the day the gate opened sent every overdue step at
	// once, months late — the burst migration 282 refused to backfill.
	dripStepGrace = 72 * time.Hour

	// sendLockSQL keys the advisory lock one replica holds while it delivers. Same
	// idiom as the billing reconciler's: hashtextextended over a fixed name, so it
	// cannot collide with a per-row hash.
	sendLockSQL = `hashtextextended('learndrip:send-due', 0)`

	// verifiedRecipientSQL admits only an address the account has proved it holds:
	// activated by link, or the verified address of a linked Google sign-in.
	// Password sign-up takes whatever address it is handed, so without this a
	// mailbox that never asked for the account receives the nudge and the pricing
	// mail. A Google identity for a different address proves nothing about this one.
	verifiedRecipientSQL = `
  and (
    p.email_verified_at is not null
    or exists (
      select 1
      from public.auth_identities i
      where i.profile_id = p.id
        and i.email_verified
        and lower(btrim(i.email)) = lower(btrim(p.email))
    )
  )`
)

// notOptedOutSQL leaves out everyone who followed the unsubscribe link in an
// earlier mail. It applies to every drip query, the weekly-to-year offer included.
const notOptedOutSQL = `
  and not exists (
    select 1 from public.learning_drip_preferences dp
    where dp.profile_id = p.id and dp.opted_out_at is not null
  )`

// UnsubscribePath is the no-session route that opts a recipient out. The API
// serves it (internal/platform/notificationemail), so the link is built on the API's own
// origin, never the SPA's.
const UnsubscribePath = "/api/learning-drip/unsubscribe"

// Mailer is the slice of shared/mail this package needs.
type Mailer interface {
	Available() bool
	AppBaseURL() string
	SendNotification(ctx context.Context, to, title, message, actionURL, actionText, unsubscribeURL string) error
}

// RichMailer is an optional extension of Mailer that lets the adapter tailor
// hero art, problem sets, preheaders, and secondary links to each drip step
// without breaking simpler test doubles.
type RichMailer interface {
	SendDrip(ctx context.Context, to, step string, ranCode bool, title, message, actionURL, actionText, unsubscribeURL string) error
}

// Worker schedules the Learn onboarding drip and delivers due steps.
type Worker struct {
	pool          *pgxpool.Pool
	mail          Mailer
	now           func() time.Time
	recallAfter   time.Duration
	timelineAfter time.Duration
	day7After     time.Duration
	day14After    time.Duration
	// winbackAfter is the quiet spell before a win-back; zero means the default.
	winbackAfter time.Duration
	// quotaMail sends the same-day "you used today's runs" note.
	quotaMail bool
	enabled   bool
	// pageSize bounds one pass of one step. Zero means dripPageSize; tests set
	// it small to put a handful of rows on either side of a page boundary.
	pageSize int
	// failures is what this process remembers about recipients it could not reach.
	failures failureBook
	// unsubscribeBase is the API's own public origin (API_PUBLIC_URL). Every mail
	// carries a working unsubscribe link or does not go out, so without it the
	// worker sends nothing.
	unsubscribeBase string
	warnedNoBase    atomic.Bool
}

func (w *Worker) limit() int {
	if w.pageSize > 0 {
		return w.pageSize
	}
	return dripPageSize
}

func envDurationHours(name string, fallback time.Duration) time.Duration {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return fallback
	}
	hours, err := strconv.Atoi(raw)
	if err != nil || hours < 0 || hours > 24*30 {
		return fallback
	}
	return time.Duration(hours) * time.Hour
}

func envFlag(name string, fallback bool) bool {
	raw := strings.ToLower(strings.TrimSpace(os.Getenv(name)))
	switch raw {
	case "1", "true", "yes", "on":
		return true
	case "0", "false", "no", "off":
		return false
	default:
		return fallback
	}
}

// NewWorker returns nil when mail or the pool is missing, or when the
// LEARN_ONBOARDING_DRIP_ENABLED flag is off.
func NewWorker(pool *pgxpool.Pool, mail Mailer) *Worker {
	if pool == nil || mail == nil || !mail.Available() {
		return nil
	}
	if !envFlag("LEARN_ONBOARDING_DRIP_ENABLED", true) {
		return nil
	}
	return &Worker{
		pool:          pool,
		mail:          mail,
		now:           func() time.Time { return time.Now().UTC() },
		recallAfter:   envDurationHours("LEARN_DRIP_RECALL_HOURS", defaultRecallAfter),
		timelineAfter: envDurationHours("LEARN_DRIP_TIMELINE_HOURS", defaultTimelineAfter),
		day7After:     envDurationHours("LEARN_DRIP_DAY7_HOURS", defaultDay7After),
		day14After:    envDurationHours("LEARN_DRIP_DAY14_HOURS", defaultDay14After),
		winbackAfter:  envDurationHours("LEARN_DRIP_WINBACK_HOURS", defaultWinbackAfter),
		quotaMail:     envFlag("LEARN_DRIP_QUOTA_MAIL_ENABLED", true),
		enabled:       true,
		// Same variable the reminder digest and the OAuth callbacks resolve the
		// API origin from.
		unsubscribeBase: strings.TrimSpace(os.Getenv("API_PUBLIC_URL")),
	}
}

func (w *Worker) day7AfterOrDefault() time.Duration {
	if w.day7After > 0 {
		return w.day7After
	}
	return defaultDay7After
}

func (w *Worker) day14AfterOrDefault() time.Duration {
	if w.day14After > 0 {
		return w.day14After
	}
	return defaultDay14After
}

// Start records the four delayed steps for a brand-new account. Idempotent.
func (w *Worker) Start(ctx context.Context, profileID string) {
	if w == nil || w.pool == nil {
		return
	}
	profileID = strings.TrimSpace(profileID)
	if profileID == "" {
		return
	}
	now := w.now()
	_, err := w.pool.Exec(ctx, `
insert into public.learning_onboarding_drip (
  profile_id, started_at, recall_due_at, timeline_due_at, day7_due_at, day14_due_at
) values ($1::uuid, $2, $3, $4, $5, $6)
on conflict (profile_id) do nothing`,
		profileID, now, now.Add(w.recallAfter), now.Add(w.timelineAfter),
		now.Add(w.day7AfterOrDefault()), now.Add(w.day14AfterOrDefault()),
	)
	if err != nil {
		slog.WarnContext(ctx, "learndrip: start failed", "error", err)
	}
}

// Run ticks until ctx is cancelled.
func (w *Worker) Run(ctx context.Context) {
	if w == nil || !w.enabled {
		return
	}
	w.sendDue(ctx)
	ticker := time.NewTicker(dripTick)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			w.sendDue(ctx)
		}
	}
}

// newUnsubscribeToken is 32 random bytes, hex: unguessable, because the token
// is the only credential of the no-session unsubscribe route.
// OptOutByToken records that the recipient behind token asked to stop. It
// reports whether a live subscription was switched off; callers answer the same
// either way so the route cannot be used to probe for valid tokens.
func (w *Worker) OptOutByToken(ctx context.Context, token string) (bool, error) {
	if w == nil || w.pool == nil {
		return false, errors.New("onboarding mail storage unavailable")
	}
	tag, err := w.pool.Exec(ctx, `
update public.learning_drip_preferences
set opted_out_at = now()
where unsubscribe_token = $1 and opted_out_at is null`, token)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

func (w *Worker) sendDue(ctx context.Context) {
	if strings.TrimSpace(w.unsubscribeBase) == "" {
		if w.warnedNoBase.CompareAndSwap(false, true) {
			slog.WarnContext(ctx, "learndrip: no onboarding mail will be sent — "+
				"API_PUBLIC_URL is unset, so no working unsubscribe link can be built")
		}
		return
	}
	ran, err := w.withSendLock(ctx, func(ctx context.Context) {
		// The allowance note goes first: when two lifecycle mails compete for
		// a profile's one slot today, the one about what they just did wins.
		if err := w.sendQuotaExhausted(ctx); err != nil {
			slog.WarnContext(ctx, "learndrip: allowance pass failed", "error", err)
		}
		for _, step := range []string{"recall", "timeline", "day7", "day14"} {
			if err := w.sendStep(ctx, step); err != nil {
				slog.WarnContext(ctx, "learndrip: "+step+" pass failed", "error", err)
			}
		}
		if err := w.sendWinback(ctx); err != nil {
			slog.WarnContext(ctx, "learndrip: win-back pass failed", "error", err)
		}
		if err := w.sendCancelOffer(ctx); err != nil {
			slog.WarnContext(ctx, "learndrip: cancel-offer pass failed", "error", err)
		}
		if err := w.sendYearOffers(ctx); err != nil {
			slog.WarnContext(ctx, "learndrip: year-offer pass failed", "error", err)
		}
	})
	switch {
	case err != nil:
		slog.WarnContext(ctx, "learndrip: delivery lock failed", "error", err)
	case !ran:
		slog.DebugContext(ctx, "learndrip: pass skipped (another replica holds the lock)")
	}
}

// withSendLock runs fn while holding the delivery lock, and reports whether it
// ran. Every replica starts this worker and each one sends as soon as it starts,
// which is also when most rows are due. With no claim they all selected the same
// rows before any of them marked one, and a recipient got one mail per replica.
// The loser of the lock skips the pass: the winner's sent marks are committed
// before it lets go, so the next replica to take the lock finds nothing left.
func (w *Worker) withSendLock(ctx context.Context, fn func(context.Context)) (ran bool, err error) {
	conn, err := w.pool.Acquire(ctx)
	if err != nil {
		return false, err
	}
	defer conn.Release()
	var acquired bool
	if err := conn.QueryRow(ctx, `select pg_try_advisory_lock(`+sendLockSQL+`)`).Scan(&acquired); err != nil {
		return false, err
	}
	if !acquired {
		return false, nil
	}
	defer func() {
		// context.Background: the unlock has to run even when the pass was
		// cancelled, or the lock outlives the process that took it and no replica
		// delivers again until Postgres drops the session.
		// Bounded, and on failure the session itself is closed: the lock is
		// session-scoped, and a pooled connection still holding it would block
		// every replica's delivery for as long as the pool keeps it alive.
		unlockCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, unlockErr := conn.Exec(unlockCtx,
			`select pg_advisory_unlock(`+sendLockSQL+`)`,
		); unlockErr != nil {
			slog.Error("learndrip: advisory unlock failed; closing session", "error", unlockErr)
			_ = conn.Conn().Close(unlockCtx)
		}
	}()
	fn(ctx)
	return true, nil
}

// sendFailure is what the worker remembers about a recipient it could not reach.
type sendFailure struct {
	attempts int
	retryAt  time.Time
}

// failureBook remembers recipients whose sends failed. A send that failed for
// one address (a mailbox the provider refuses) used to be retried on every tick
// with nothing to stop it, and because a page is the OLDEST due rows, enough of
// them at the head starved everyone behind. A failed recipient now waits out a
// doubling delay, and after maxSendAttempts is left alone.
//
// It lives in memory: a restart forgives and each recipient gets one more round
// of attempts. The sent columns stay the only durable record that a mail went
// out, so nothing here can mark a mail sent that was not. The zero value is
// ready to use.
type failureBook struct {
	mu      sync.Mutex
	entries map[string]sendFailure
}

func failureKey(step, profileID string) string { return step + ":" + profileID }

// held lists the profiles of step that this pass must leave out of its page:
// those still waiting out a retry delay and those given up on. The slice is never
// nil, because the query treats a NULL array as excluding every row.
func (b *failureBook) held(step string, now time.Time) []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	held := []string{}
	prefix := step + ":"
	for key, failure := range b.entries {
		if !strings.HasPrefix(key, prefix) {
			continue
		}
		if failure.attempts >= maxSendAttempts || failure.retryAt.After(now) {
			held = append(held, strings.TrimPrefix(key, prefix))
		}
	}
	return held
}

// failed records one more failed send and reports how many there have been and
// whether the recipient is now given up on.
func (b *failureBook) failed(step, profileID string, now time.Time) (attempts int, givenUp bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.entries == nil {
		b.entries = map[string]sendFailure{}
	}
	key := failureKey(step, profileID)
	failure := b.entries[key]
	failure.attempts++
	failure.retryAt = now.Add(retryDelay(failure.attempts))
	b.entries[key] = failure
	return failure.attempts, failure.attempts >= maxSendAttempts
}

func (b *failureBook) delivered(step, profileID string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	delete(b.entries, failureKey(step, profileID))
}

// retryDelay is how long to wait after the attempt-th failure: two ticks, then
// doubling, capped at maxRetryDelay. The first delay must outlast the NEXT tick,
// or a failed row is back at the head of the very next page and the rows behind
// it wait another round.
func retryDelay(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	shift := attempt
	if shift > 8 {
		shift = 8
	}
	if delay := dripTick << shift; delay < maxRetryDelay {
		return delay
	}
	return maxRetryDelay
}

// noteSendFailure logs a failed send and remembers it so the next page moves on.
func (w *Worker) noteSendFailure(ctx context.Context, step, profileID string, now time.Time, err error) {
	attempts, givenUp := w.failures.failed(step, profileID, now)
	if givenUp {
		slog.WarnContext(ctx, "learndrip: giving up on recipient until restart",
			"step", step, "profile", profileID, "attempts", attempts, "error", err)
		return
	}
	slog.WarnContext(ctx, "learndrip: send failed",
		"step", step, "profile", profileID, "attempts", attempts, "error", err)
}

type dripRecipient struct {
	ProfileID   string
	Email       string
	DisplayName string
	// RanCode is whether the account has ever spent a sandbox run (an activity
	// day of kind 'run'); the later steps speak to it.
	RanCode bool
}

// dripStepColumns maps a calendar step to its due and sent marks. Every step
// carries the one-mail-per-day cap (notMailedTodaySQL).
//
// supersededSQL leaves out a row whose step a later one has overtaken. The
// day-two recall stays sendable for dripStepGrace, so it is still open when the
// day-four timeline falls due: an account first mailable between those two
// (an address proved on day four, a paid plan ending, the worker switched back
// on) was sent both in one pass, minutes apart. Once the timeline is due or
// sent, the recall nudge is moot and is never sent.
var dripStepColumns = map[string]struct {
	due, sent     string
	capped        bool
	supersededSQL string
}{
	"recall": {"recall_due_at", "recall_sent_at", true, `
  and d.timeline_due_at > $1
  and d.timeline_sent_at is null`},
	"timeline": {"timeline_due_at", "timeline_sent_at", true, ""},
	"day7":     {"day7_due_at", "day7_sent_at", true, ""},
	"day14":    {"day14_due_at", "day14_sent_at", true, ""},
}

func (w *Worker) sendStep(ctx context.Context, step string) error {
	cols, known := dripStepColumns[step]
	if !known {
		return fmt.Errorf("learndrip: unknown step %q", step)
	}
	cap := ""
	if cols.capped {
		cap = notMailedTodaySQL
	}
	now := w.now()
	rows, err := w.pool.Query(ctx, fmt.Sprintf(`
select d.profile_id::text, p.email, coalesce(p.display_name, ''),
  exists (
    select 1 from public.learning_activity_days ad
    where ad.profile_id = p.id and ad.kind = 'run'
  )
from public.learning_onboarding_drip d
join public.profiles p on p.id = d.profile_id
where d.%s is null
  and d.%s is not null
  and d.%s <= $1
  and d.%s > $3
  and d.profile_id::text <> all(coalesce($2::text[], '{}'::text[]))
  and not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null
  %s
  %s
  %s
  %s
  %s
order by d.%s
limit %d`, cols.sent, cols.due, cols.due, cols.due, cols.supersededSQL, verifiedRecipientSQL, notOptedOutSQL, notPaidSQL, cap, cols.due, w.limit()),
		now, w.failures.held(step, now), now.Add(-dripStepGrace))
	if err != nil {
		return err
	}
	recipients, err := pgx.CollectRows(rows, pgx.RowToStructByPos[dripRecipient])
	if err != nil {
		return err
	}
	return w.deliver(ctx, step, now, recipients, func(rec dripRecipient) (string, string, string, string) {
		return dripCopy(step, rec.DisplayName, rec.RanCode)
	}, fmt.Sprintf(`
update public.learning_onboarding_drip
set %s = $2
where profile_id = $1::uuid and %s is null`, cols.sent, cols.sent))
}

// deliver sends one mail per recipient and records each delivery with markSQL
// ($1 profile id, $2 now). A failed send is remembered so the next page moves
// on; a failed mark aborts the pass.
func (w *Worker) deliver(
	ctx context.Context,
	step string,
	now time.Time,
	recipients []dripRecipient,
	copyFor func(rec dripRecipient) (title, message, path, action string),
	markSQL string,
) error {
	base := strings.TrimRight(w.mail.AppBaseURL(), "/")
	prefetchedUnsub, _ := w.unsubscribeURLs(ctx, recipients)
	for _, rec := range recipients {
		// A cancelled pass (shutdown) must not walk the rest of the page: every
		// send would fail on the dead context and be booked against a recipient
		// who was never actually tried.
		if err := ctx.Err(); err != nil {
			return err
		}
		title, message, path, action := copyFor(rec)
		actionURL, actionText := "", ""
		if base != "" {
			actionURL, actionText = base+path, action
		}
		unsubscribe, ok := prefetchedUnsub[rec.ProfileID]
		if !ok {
			var err error
			unsubscribe, err = w.unsubscribeURL(ctx, rec.ProfileID)
			if err != nil {
				w.noteSendFailure(ctx, step, rec.ProfileID, now, err)
				continue
			}
		}
		var sendErr error
		if rich, ok := w.mail.(RichMailer); ok {
			sendErr = rich.SendDrip(ctx, rec.Email, step, rec.RanCode, title, message, actionURL, actionText, unsubscribe)
		} else {
			sendErr = w.mail.SendNotification(ctx, rec.Email, title, message, actionURL, actionText, unsubscribe)
		}
		if sendErr != nil {
			w.noteSendFailure(ctx, step, rec.ProfileID, now, sendErr)
			continue
		}
		w.failures.delivered(step, rec.ProfileID)
		markCtx, cancel := sentMarkContext(ctx)
		_, err := w.pool.Exec(markCtx, markSQL, rec.ProfileID, now)
		cancel()
		if err != nil {
			return err
		}
	}
	return nil
}

// sentMarkContext detaches the sent mark from shutdown: once the provider has
// accepted a mail there is no idempotency key behind it, so a mark cancelled by
// a deploy re-sends that mail from the next replica to take the lock.
func sentMarkContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
}

// dripCopy is one calendar step's mail. ranCode steers the later steps: a
// learner who has run code sees the hosted options; others are invited to
// try a first run. No amount is ever quoted (the catalog on
// /pricing is the only price) and no number for the allowance either (it is
// a grant rule an operator retunes).
func dripCopy(step, displayName string, ranCode bool) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(displayName); name != "" {
		greeting = "Hi " + name + ","
	}
	switch step {
	case "day7":
		if ranCode {
			return "A week in: keep the runs coming",
				greeting + "\n\n" +
					"You have already tested code against the suite — **that active feedback loop is where real interview confidence comes from.** Keep practicing with browser-local JavaScript on supported problems.\n\n" +
					"Pro includes a daily allowance for hosted runs and verified submissions, plus a separate allowance for hosted debugging. See current allowances on Pricing.",
				mail.WithCampaign("/pricing", mail.EmailDripCampaign),
				"Compare Free and Pro"
		}
		return "A week in: try one run",
			greeting + "\n\n" +
				"Reading a solution feels productive, **running your own code against edge cases is what makes it stick.** Try browser-local JavaScript on a supported problem — zero install, instant feedback.\n\n- **Clarify the inputs** and constraints first.\n- **Test an edge case** before reading the reference.\n- **Explain time and space complexity** as you would to an interviewer.",
			mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
			"Run your first problem"
	case "day14":
		if ranCode {
			return "Two weeks in: explain your solution with confidence",
				greeting + "\n\n" +
					"Strong candidates do more than pass test cases — **they narrate the invariant, catch edge cases early, and compare trade-offs calmly.**\n\n" +
					"Pro adds hosted verification and debugging for the supported languages. Compare the current allowances on Pricing.",
				mail.WithCampaign("/pricing", mail.EmailDripCampaign),
				"Compare Free and Pro"
		}
		return "Two weeks in: your next coding challenge",
			greeting + "\n\n" +
				"Build confidence **one focused problem at a time.** Start with the requirements, watch a quick visual replay if you want the intuition, write a solution, then run it against the tests.",
			mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
			"Choose a practice problem"
	case "timeline":
		return "Keep your progress through your interview window",
			greeting + "\n\n" +
				"Your Free account saves practice across visits and supports browser-local JavaScript on supported problems.\n\n" +
				"If you need **hosted runs, verified submissions, or more live collaboration** for your interview prep, compare weekly, monthly, and yearly Pro on Pricing.",
			mail.WithCampaign("/pricing", mail.EmailDripCampaign),
			"Compare Free and Pro"
	default:
		return "Your next interview practice session",
			greeting + "\n\n" +
				"Pick one problem below and **work through it like a live technical interview:**\n\n" +
				"- **Ask clarifying questions** about inputs and bounds.\n" +
				"- **Compare a simple approach** with an efficient one.\n" +
				"- **Walk the interviewer** through your tests and complexity.\n\n" +
				"**Career step:** choose a target role and connect this practice to a skill in its job description.",
			mail.WithCampaign("/learn/problems", mail.EmailDripCampaign),
			"Explore practice problems"
	}
}

func yearOfferCopy(rec dripRecipient) (title, message, path, action string) {
	greeting := "Hi,"
	if name := strings.TrimSpace(rec.DisplayName); name != "" {
		greeting = "Hi " + name + ","
	}
	return "A yearly option for Weekly Pro",
		greeting + "\n\n" +
			"Your Weekly Pro subscription is approaching renewal. If a year fits your plans, the yearly plan includes the same hosted run and debug allowances.\n\n" +
			"See the yearly price on Pricing.",
		mail.WithCampaign("/pricing?offer=year", mail.EmailDripCampaign),
		"See the yearly plan"
}

func (w *Worker) sendYearOffers(ctx context.Context) error {
	const step = "year"
	now := w.now()
	rows, err := w.pool.Query(ctx, `
select p.id::text, p.email, coalesce(p.display_name, ''), true
from public.profiles p
left join public.learning_year_offer o on o.profile_id = p.id
where o.profile_id is null
  -- Raw equality lets the planner use profiles_billing_cycle_idx (partial on
  -- subscription_status = 'active'); Stripe sync writes the status lowercase.
  and p.subscription_status = 'active'
  -- A plan already set to end (at period end or on a Stripe cancel_at date) is not renewing.
  and not p.subscription_cancel_at_period_end
  and p.subscription_cancel_at is null
  and p.billing_interval = 'week'
  and coalesce(lower(btrim(p.plan_id)), '') = 'pro'
  and coalesce(lower(btrim(p.subscription_status)), '') = 'active'
  and not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null
  `+verifiedRecipientSQL+notOptedOutSQL+`
  and p.id::text <> all(coalesce($3::text[], '{}'::text[]))
  and p.current_period_end is not null
  and p.current_period_end - interval '2 days' <= $1
  and p.current_period_end > $1
order by p.current_period_end
limit $2`, now, w.limit(), w.failures.held(step, now))
	if err != nil {
		return err
	}
	recipients, err := pgx.CollectRows(rows, pgx.RowToStructByPos[dripRecipient])
	if err != nil {
		return err
	}
	return w.deliver(ctx, step, now, recipients, yearOfferCopy, `
insert into public.learning_year_offer (profile_id, sent_at)
values ($1::uuid, $2)
on conflict (profile_id) do nothing`)
}

// SendStepForTests delivers one due step immediately. Used by unit tests
// against a fake clock; returns pgx.ErrNoRows-shaped emptiness as nil.
func (w *Worker) SendStepForTests(ctx context.Context, step string) error {
	if w == nil {
		return errors.New("nil worker")
	}
	return w.sendStep(ctx, step)
}
