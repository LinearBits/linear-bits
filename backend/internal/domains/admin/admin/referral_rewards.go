package admin

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The referrer's half of "give a week, get a week".
//
// A claim pays the claimant at once (referrals.go). The referrer is paid here,
// later, and only once the claimant has activated — otherwise a member could
// mint weeks by signing up mailboxes. The pass follows the onboarding drip's
// shape: a ticking worker, one replica at a time under an advisory lock, a
// bounded page of the oldest due rows, and a durable mark per row so a reward
// never lands twice.

const (
	// referralRewardCap bounds what one member can earn in referralRewardWindow:
	// enough for a genuine fan of the product, not enough to be worth farming.
	referralRewardCap    = 10
	referralRewardWindow = 90 * 24 * time.Hour
	referralRewardTick   = 30 * time.Minute
	referralRewardPage   = 100

	// referralVisitRetention keeps link visits a little past the overview's
	// longest window (365 days); older rows answer no question the console asks.
	referralVisitRetention = 400 * 24 * time.Hour
	// referralVisitPruneBatch bounds one delete so a large backlog drains over
	// several ticks instead of holding a long lock.
	referralVisitPruneBatch = 5000

	// referralRewardLockSQL keys the advisory lock, same idiom as learndrip's.
	referralRewardLockSQL = `hashtextextended('referrals:reward-due', 0)`
)

// referralRewardMailer is the slice of the mail service the courtesy note
// needs. nil, or a service with no provider, means the week lands silently.
type referralRewardMailer interface {
	Available() bool
	AppBaseURL() string
	SendCompGranted(ctx context.Context, to string, data mail.CompGrantedData) error
}

// ReferralRewardWorker pays referrers once their invitees activate.
type ReferralRewardWorker struct {
	pool     *pgxpool.Pool
	mail     referralRewardMailer
	profiles H1ProfilePort
	billing  H1BillingPort
	onReward func(profileID string)
	now      func() time.Time
	pageSize int
	maxPages int
	// resumeAt/resumeID is where the last pass stopped. The next one starts
	// there rather than at the oldest claim, so a backlog of claims that cannot
	// be paid yet longer than one pass no longer hides every claim behind it.
	resumeAt *time.Time
	resumeID string
}

// ReferralRewardWorkerOption configures optional behavior on a ReferralRewardWorker.
type ReferralRewardWorkerOption func(*ReferralRewardWorker)

// WithOnReward registers an invalidation callback fired after a referrer's comp
// or milestone grant commits so auth and entitlement caches drop stale Free
// snapshots immediately.
func WithOnReward(fn func(profileID string)) ReferralRewardWorkerOption {
	return func(w *ReferralRewardWorker) { w.onReward = fn }
}

// WithReferralOwnershipPorts injects profile and billing ports for referral payouts.
func WithReferralOwnershipPorts(profiles H1ProfilePort, billing H1BillingPort) ReferralRewardWorkerOption {
	return func(w *ReferralRewardWorker) {
		w.profiles = profiles
		w.billing = billing
	}
}

// NewReferralRewardWorker returns nil without a pool. mailer may be nil or
// any value; only one that satisfies referralRewardMailer is used.
func NewReferralRewardWorker(pool *pgxpool.Pool, mailer any, opts ...ReferralRewardWorkerOption) *ReferralRewardWorker {
	if pool == nil {
		return nil
	}
	w := &ReferralRewardWorker{
		pool: pool,
		now:  func() time.Time { return time.Now().UTC() },
	}
	if m, ok := mailer.(referralRewardMailer); ok && m != nil && m.Available() {
		w.mail = m
	}
	for _, opt := range opts {
		if opt != nil {
			opt(w)
		}
	}
	return w
}

func (w *ReferralRewardWorker) notifyRewardCommitted(profileID string) {
	if w != nil && w.onReward != nil && strings.TrimSpace(profileID) != "" {
		w.onReward(strings.TrimSpace(profileID))
	}
}

func (w *ReferralRewardWorker) limit() int {
	if w.pageSize > 0 {
		return w.pageSize
	}
	return referralRewardPage
}

func (w *ReferralRewardWorker) pages() int {
	if w.maxPages > 0 {
		return w.maxPages
	}
	return referralRewardMaxPages
}

// Run ticks until ctx is cancelled.
func (w *ReferralRewardWorker) Run(ctx context.Context) {
	if w == nil {
		return
	}
	w.rewardDue(ctx)
	ticker := time.NewTicker(referralRewardTick)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			w.rewardDue(ctx)
		}
	}
}

func (w *ReferralRewardWorker) rewardDue(ctx context.Context) {
	ran, err := w.withLock(ctx, func(ctx context.Context) {
		rewarded, err := w.RewardDue(ctx)
		if err != nil {
			slog.WarnContext(ctx, "referrals: reward pass failed", "error", err, "rewarded", rewarded)
		} else if rewarded > 0 {
			slog.InfoContext(ctx, "referrals: referrer weeks applied", "rewarded", rewarded)
		}
		if pruned, err := w.PruneVisits(ctx); err != nil {
			slog.WarnContext(ctx, "referrals: visit prune failed", "error", err)
		} else if pruned > 0 {
			slog.InfoContext(ctx, "referrals: old link visits pruned", "deleted", pruned)
		}
	})
	switch {
	case err != nil:
		slog.WarnContext(ctx, "referrals: reward lock failed", "error", err)
	case !ran:
		slog.DebugContext(ctx, "referrals: reward pass skipped (another replica holds the lock)")
	}
}

// PruneVisits deletes one batch of link visits older than the retention
// window. It runs under the reward pass's lock, once per tick.
func (w *ReferralRewardWorker) PruneVisits(ctx context.Context) (int64, error) {
	if w == nil || w.pool == nil {
		return 0, errors.New("referral rewards unavailable")
	}
	tag, err := w.pool.Exec(ctx, `
delete from public.referral_visits
where id in (
  select id from public.referral_visits
  where created_at < $1
  order by created_at
  limit $2
)`, w.now().Add(-referralVisitRetention), referralVisitPruneBatch)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (w *ReferralRewardWorker) withLock(ctx context.Context, fn func(context.Context)) (bool, error) {
	conn, err := w.pool.Acquire(ctx)
	if err != nil {
		return false, err
	}
	defer conn.Release()
	var acquired bool
	if err := conn.QueryRow(ctx, `select pg_try_advisory_lock(`+referralRewardLockSQL+`)`).Scan(&acquired); err != nil {
		return false, err
	}
	if !acquired {
		return false, nil
	}
	defer func() {
		unlockCtx, unlockCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer unlockCancel()
		_, unlockErr := conn.Exec(unlockCtx, `select pg_advisory_unlock(`+referralRewardLockSQL+`)`)
		if unlockErr == nil {
			_, unlockErr = conn.Exec(unlockCtx, `reset idle_session_timeout`)
		}
		if unlockErr != nil {
			slog.Error("referrals: advisory unlock failed", "error", unlockErr)
			closeCtx, closeCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			_ = conn.Conn().Close(closeCtx)
			closeCancel()
		}
	}()
	// This session sits idle while fn runs. The pool's idle_session_timeout ended
	// it mid-pass, and the lock went to the next replica.
	if _, err := conn.Exec(ctx, `set idle_session_timeout = 0`); err != nil {
		return false, err
	}
	fn(ctx)
	return true, nil
}

type dueReferral struct {
	ID         string
	ReferrerID string
	RedeemedAt time.Time
}

// referralRewardMaxPages bounds one pass. Activated claims that still cannot be
// paid (a referrer Stripe is billing) stay pending and oldest, so the pass pages
// past them by key, up to this many pages, and the next pass resumes after the
// last one it read.
const referralRewardMaxPages = 20

// RewardDue pays every referrer whose invitee has activated, oldest claim
// first, and reports how many weeks were applied. Exported for tests, which
// drive it directly against a migrated database.
//
// The page excludes referrers already at the cap, so a member who has earned
// their ten weeks does not pin the head of the queue; their remaining claims
// become payable as the window rolls.
//
// The reward, cap and window come from the program row (migration 337), read
// once per pass. A paused program still pays: a member whose friend claimed
// before the pause was promised the reward.
func (w *ReferralRewardWorker) RewardDue(ctx context.Context) (int, error) {
	if w == nil || w.pool == nil {
		return 0, errors.New("referral rewards unavailable")
	}
	program, err := loadReferralProgram(ctx, w.pool)
	if err != nil {
		return 0, err
	}
	now := w.now()
	rewarded := 0
	afterAt, afterID := w.resumeAt, w.resumeID
	for page := 0; page < w.pages(); page++ {
		due, err := w.duePage(ctx, program, now, afterAt, afterID)
		if err != nil {
			return rewarded, err
		}
		for _, claim := range due {
			paid, err := w.rewardOne(ctx, program, claim, now)
			if err != nil {
				return rewarded, err
			}
			if paid {
				rewarded++
			}
		}
		if len(due) < w.limit() {
			// The end of the queue: the next pass starts again from the oldest.
			afterAt, afterID = nil, ""
			break
		}
		last := due[len(due)-1]
		afterAt, afterID = &last.RedeemedAt, last.ID
	}
	w.resumeAt, w.resumeID = afterAt, afterID
	return rewarded, nil
}

// duePage reads one oldest-first page of pending claims whose invitee has
// activated, after the (redeemed_at, id) cursor; a nil afterAt starts from the
// beginning. Activated means any recorded attempt or graded run. Claims whose
// invitee has not studied yet, and claims of a referrer held for fraud — code
// disabled, or account suspended — are left out and stay pending, so they are
// paid once the invitee studies or the code is enabled again.
func (w *ReferralRewardWorker) duePage(
	ctx context.Context,
	program referralProgram,
	now time.Time,
	afterAt *time.Time,
	afterID string,
) ([]dueReferral, error) {
	rows, err := w.pool.Query(ctx, `
select c.id::text, c.referrer_profile_id::text, c.redeemed_at
from public.comp_invitations c
where c.source = 'referral'
  and c.referrer_profile_id is not null
  and c.redeemed_by_profile_id is not null
  and c.referrer_rewarded_at is null
  and c.redeemed_at is not null
  and c.revoked_at is null
  and (
    select count(*) from public.comp_invitations r
    where r.source = 'referral'
      and r.referrer_profile_id = c.referrer_profile_id
      and r.referrer_rewarded_at >= $1
      and r.revoked_at is null
  ) < $2
  and not exists (
    select 1 from public.referral_codes rc
    where rc.profile_id = c.referrer_profile_id and rc.disabled_at is not null
  )
  and (
    exists (select 1 from public.problem_attempts pa where pa.profile_id = c.redeemed_by_profile_id)
    or exists (select 1 from public.problem_submissions ps where ps.profile_id = c.redeemed_by_profile_id)
  )
  and ($4::timestamptz is null or (c.redeemed_at, c.id) > ($4::timestamptz, $5::uuid))
order by c.redeemed_at, c.id
limit $3`, now.Add(-program.window()), program.RewardCap, w.limit(), afterAt, nullUUIDText(afterID))
	if err != nil {
		return nil, err
	}
	due, err := pgx.CollectRows(rows, pgx.RowToStructByPos[dueReferral])
	if err != nil || len(due) == 0 || w.profiles == nil {
		return due, err
	}
	idSet := make(map[string]struct{}, len(due))
	for _, d := range due {
		idSet[d.ReferrerID] = struct{}{}
	}
	ids := make([]string, 0, len(idSet))
	for id := range idSet {
		ids = append(ids, id)
	}
	suspended, err := w.profiles.SuspendedProfileIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	if len(suspended) == 0 {
		return due, nil
	}
	out := make([]dueReferral, 0, len(due))
	for _, d := range due {
		if !suspended[d.ReferrerID] {
			out = append(out, d)
		}
	}
	return out, nil
}

func nullUUIDText(id string) *string {
	if id == "" {
		return nil
	}
	return &id
}

// rewardOne applies the referrer's week inside one transaction and reports
// whether it did. A referrer Stripe is billing is skipped, not failed: the
// claim stays pending and is looked at again next tick, so a member who
// cancels later still collects.
//
// The member's milestone bonuses are paid in the same transaction, so a
// reward and the milestone it completes land together or not at all.
func (w *ReferralRewardWorker) rewardOne(
	ctx context.Context, program referralProgram, claim dueReferral, now time.Time,
) (bool, error) {
	tx, err := w.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Lock the claim; a concurrent pass (or a console action) that marked it
	// first wins, and this one walks away.
	var alreadyRewarded *time.Time
	if err := tx.QueryRow(ctx, `
select referrer_rewarded_at from public.comp_invitations
where id = $1::uuid and revoked_at is null for update`, claim.ID,
	).Scan(&alreadyRewarded); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	if alreadyRewarded != nil {
		return false, nil
	}

	// The cap, re-read under the lock so two claims paying one referrer in
	// one pass cannot both squeeze under it.
	var rewardedInWindow int
	if err := tx.QueryRow(ctx, `
select count(*) from public.comp_invitations
where source = 'referral' and referrer_profile_id = $1::uuid and referrer_rewarded_at >= $2 and revoked_at is null`,
		claim.ReferrerID, now.Add(-program.window()),
	).Scan(&rewardedInWindow); err != nil {
		return false, err
	}
	if rewardedInWindow >= program.RewardCap {
		return false, nil
	}

	email, name, suspended, found, err := w.profiles.LockReferrerForRewardTx(ctx, tx, claim.ReferrerID)
	if err != nil {
		return false, err
	}
	if !found {
		_, err := tx.Exec(ctx, `
update public.comp_invitations set referrer_rewarded_at = $2 where id = $1::uuid`, claim.ID, now)
		if err != nil {
			return false, err
		}
		return false, tx.Commit(ctx)
	}
	var codeDisabled bool
	if err := tx.QueryRow(ctx, `
select exists (select 1 from public.referral_codes rc where rc.profile_id = $1::uuid and rc.disabled_at is not null)`,
		claim.ReferrerID).Scan(&codeDisabled); err != nil {
		return false, err
	}
	if suspended || codeDisabled {
		return false, nil
	}

	billingBefore, _, err := w.profiles.BillingProfileAuditSnapshot(ctx, tx, claim.ReferrerID, false)
	if err != nil {
		return false, err
	}
	reward := program.ReferrerReward
	window, err := applyCompWithPorts(ctx, w.profiles, tx, claim.ReferrerID, referralPlanID, reward)
	if errors.Is(err, errLiveStripeSubscription) {
		slog.DebugContext(ctx, "referrals: referrer is Stripe-billed; reward deferred",
			"claim", claim.ID, "referrer", claim.ReferrerID)
		return false, nil
	}
	if err != nil {
		return false, err
	}
	// The referrer's own ledger row. No referrer_profile_id: it is a reward, not
	// a claim, so the once-per-claimant index does not apply.
	if _, err := tx.Exec(ctx, `
insert into public.comp_invitations
  (email, plan_id, duration, note, expires_at, redeemed_at, redeemed_by_profile_id,
   granted_until, source, granted_from)
values ($1, $2, $3, $4, $5, $5, $6::uuid, $7, 'referral', $8)`,
		email, referralPlanID, reward,
		"Referral reward: an invitee activated", now, claim.ReferrerID, window.Until, window.From,
	); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, `
update public.comp_invitations set referrer_rewarded_at = $2 where id = $1::uuid`,
		claim.ID, now); err != nil {
		return false, err
	}
	milestones, err := awardReferralMilestonesOnTx(ctx, w.profiles, tx, claim.ReferrerID, email, program.Milestones, now)
	if err != nil {
		return false, err
	}
	// The reward comps the referrer like a console comp does, and the paying
	// series and funnel read that move only from this log.
	billingAfter, _, err := w.profiles.BillingProfileAuditSnapshot(ctx, tx, claim.ReferrerID, false)
	if err != nil {
		return false, err
	}
	if err := recordBillingOverrideTransitionWith(ctx, w.billing, tx, claim.ReferrerID, billingBefore, billingAfter); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	w.notifyRewardCommitted(claim.ReferrerID)
	w.sendRewardMail(ctx, email, name, reward, window.Until,
		"Someone you invited walked their first room. Thank you for sending them.")
	for _, m := range milestones {
		w.sendRewardMail(ctx, email, name, m.Reward, m.Until, fmt.Sprintf(
			"%d friends you invited are now studying with us. This one is a thank-you for all of them.",
			m.Referrals))
	}
	return true, nil
}

// referralMilestoneGrant is one milestone bonus applied in a pass.
type referralMilestoneGrant struct {
	referralMilestone
	Until time.Time
}

// referralMilestoneNote is the ledger note on a milestone bonus row.
func referralMilestoneNote(referrals int) string {
	return fmt.Sprintf("Referral milestone: %d friends", referrals)
}

// awardReferralMilestonesOnTx pays every milestone the referrer has reached
// and not been paid, inside the caller's transaction (which already holds the
// referrer's profile row). The count is the member's activated, unrevoked
// invitees, read after this pass's own reward was marked. The award row is
// written first and its primary key decides: a row that already exists means
// somebody paid this milestone, and nothing is applied twice.
func awardReferralMilestonesOnTx(
	ctx context.Context, profiles H1ProfilePort, tx pgx.Tx, referrerID, email string, milestones []referralMilestone, now time.Time,
) ([]referralMilestoneGrant, error) {
	if len(milestones) == 0 {
		return nil, nil
	}
	var rewarded int
	if err := tx.QueryRow(ctx, `
select count(*) from public.comp_invitations
where source = 'referral' and referrer_profile_id = $1::uuid
  and referrer_rewarded_at is not null and revoked_at is null`, referrerID,
	).Scan(&rewarded); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx,
		`select referrals from public.referral_milestone_awards where profile_id = $1::uuid`, referrerID)
	if err != nil {
		return nil, err
	}
	awarded := map[int]bool{}
	for rows.Next() {
		var n int
		if err := rows.Scan(&n); err != nil {
			rows.Close()
			return nil, err
		}
		awarded[n] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var grants []referralMilestoneGrant
	for _, m := range referralMilestonesDue(milestones, rewarded, awarded) {
		tag, err := tx.Exec(ctx, `
insert into public.referral_milestone_awards (profile_id, referrals, reward, awarded_at)
values ($1::uuid, $2, $3, $4)
on conflict (profile_id, referrals) do nothing`, referrerID, m.Referrals, m.Reward, now)
		if err != nil {
			return nil, err
		}
		if tag.RowsAffected() == 0 {
			continue
		}
		window, err := applyCompWithPorts(ctx, profiles, tx, referrerID, referralPlanID, m.Reward)
		if err != nil {
			return nil, err
		}
		var compID string
		if err := tx.QueryRow(ctx, `
insert into public.comp_invitations
  (email, plan_id, duration, note, expires_at, redeemed_at, redeemed_by_profile_id,
   granted_until, source, granted_from)
values ($1, $2, $3, $4, $5, $5, $6::uuid, $7, 'referral', $8)
returning id::text`,
			email, referralPlanID, m.Reward, referralMilestoneNote(m.Referrals), now, referrerID, window.Until, window.From,
		).Scan(&compID); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `
update public.referral_milestone_awards set comp_invitation_id = $3::uuid
where profile_id = $1::uuid and referrals = $2`, referrerID, m.Referrals, compID); err != nil {
			return nil, err
		}
		grants = append(grants, referralMilestoneGrant{referralMilestone: m, Until: window.Until})
	}
	return grants, nil
}

func (w *ReferralRewardWorker) sendRewardMail(
	ctx context.Context, email, name, duration string, until time.Time, note string,
) {
	if w.mail == nil || strings.TrimSpace(email) == "" {
		return
	}
	action := strings.TrimRight(w.mail.AppBaseURL(), "/")
	if action != "" {
		action += "/learn"
	}
	if err := w.mail.SendCompGranted(ctx, email, mail.CompGrantedData{
		UserName:  strings.TrimSpace(name),
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Until:     until.Format("2 January 2006"),
		Note:      note,
		ActionURL: action,
	}); err != nil {
		// The access is already live; the mail is the courtesy, not the grant.
		slog.ErrorContext(ctx, "referrals: reward mail failed", "error", err)
	}
}
