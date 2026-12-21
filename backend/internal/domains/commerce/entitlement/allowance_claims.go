package entitlement

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// claimOwed claims each meter in a transaction of its own, so a claim never
// holds more than one balance row, and records the balances it leaves.
func (e *Engine) claimOwed(ctx context.Context, pid pgtype.UUID, owed []allowanceClaim, balances map[string]int) error {
	states := make([]meterState, len(owed))
	looks := make([]database.Read, len(owed))
	for i, claim := range owed {
		looks[i] = func(q postgres.DBTX) (err error) {
			states[i], err = readMeterState(ctx, q, pid, claim.meterKey, claim.periodRef)
			return err
		}
	}
	if err := database.Together(ctx, e.db.Pool(), looks...); err != nil {
		return err
	}
	for i, claim := range owed {
		balance, claimed, err := e.claimUnchanged(ctx, pid, claim, states[i])
		if err != nil {
			return err
		}
		if !claimed {
			if balance, err = e.claimLocked(ctx, pid, claim); err != nil {
				return err
			}
		}
		balances[claim.meterKey] = balance
	}
	return nil
}

// meterState is one snapshot of what a claim is worked out from. entries and
// latest identify the meter's ledger: every balance change adds a row to it
// while holding the balance row's lock, so an unchanged pair means nothing
// this state was read from has moved.
type meterState struct {
	balance, protected int
	entries, latest    int64
	claims             []periodClaim
}

func readMeterState(ctx context.Context, q postgres.DBTX, pid pgtype.UUID, meterKey, periodRef string) (meterState, error) {
	var (
		state   meterState
		balance int32
		refs    []string
		deltas  []int32
	)
	if err := q.QueryRow(ctx, `
select coalesce((select balance from billing.meter_balances where profile_id = $1 and meter_key = $2), 0),
       (`+protectedCreditSQL+`),
       l.entries, l.latest, l.refs, l.deltas
from (
  select count(*) as entries, coalesce(max(id), 0) as latest,
         coalesce(array_agg(ref_id order by id) filter (where claim), '{}') as refs,
         coalesce(array_agg(delta order by id) filter (where claim), '{}') as deltas
  from (
    select id, ref_id, delta,
           reason = $4 and (ref_id = $5 or left(ref_id, length($5) + 1) = $5 || ':') as claim
    from billing.meter_ledger where profile_id = $1 and meter_key = $2
  ) entry
) l`, pid, meterKey, allowanceClaimReasons, reasonPeriodGrant, periodRef,
	).Scan(&balance, &state.protected, &state.entries, &state.latest, &refs, &deltas); err != nil {
		return meterState{}, err
	}
	state.balance, state.protected = int(balance), max(state.protected, 0)
	for i, ref := range refs {
		state.claims = append(state.claims, periodClaim{Ref: ref, Delta: int(deltas[i])})
	}
	return state, nil
}

// claimUnchanged records the claim state calls for, provided the meter is still
// in that state once its row is locked; claimed is false when it is not. It is
// one round trip and one transaction: the statement after the lock takes its
// own snapshot, so a claim, spend or credit that held the lock first is seen.
func (e *Engine) claimUnchanged(ctx context.Context, pid pgtype.UUID, claim allowanceClaim, state meterState) (balance int, claimed bool, err error) {
	if claimSettled(claim.periodRef, state.claims, claim.limit) {
		return state.balance, true, nil
	}
	delta, ref := claimStep(claim, state.claims, state.balance, state.protected)
	if state.balance+delta < 0 || int64(state.balance)+int64(delta) > MaxMeterBalance {
		return 0, false, nil
	}
	batch := &pgx.Batch{}
	queueMeterLock(batch, pid, claim.meterKey)
	var after int32
	batch.Queue(`
with claim as (
  insert into billing.meter_ledger (profile_id, meter_key, delta, reason, ref_id, period_ref)
  select $1, $2, $3, $4, $5, $5
  where (select balance from billing.meter_balances where profile_id = $1 and meter_key = $2) = $6
    and (select (count(*), coalesce(max(id), 0)) from billing.meter_ledger
         where profile_id = $1 and meter_key = $2) = ($7::bigint, $8::bigint)
  on conflict (profile_id, meter_key, reason, ref_id) do nothing
  returning delta
)
update billing.meter_balances b set balance = b.balance + claim.delta, updated_at = now()
from claim where b.profile_id = $1 and b.meter_key = $2
returning b.balance`,
		pid, claim.meterKey, delta, reasonPeriodGrant, ref, state.balance, state.entries, state.latest,
	).QueryRow(func(row pgx.Row) error {
		err := row.Scan(&after)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		claimed = err == nil
		return err
	})
	if err := e.db.Pool().SendBatch(ctx, batch).Close(); err != nil {
		return 0, false, err
	}
	return int(after), claimed, nil
}

// claimLocked works the claim out again while holding the meter's row.
func (e *Engine) claimLocked(ctx context.Context, pid pgtype.UUID, claim allowanceClaim) (int, error) {
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, ensureMeterRowSQL, pid, claim.meterKey); err != nil {
		return 0, err
	}
	var locked int32
	if err := tx.QueryRow(ctx, lockMeterRowSQL, pid, claim.meterKey).Scan(&locked); err != nil {
		return 0, err
	}
	state, err := readMeterState(ctx, tx, pid, claim.meterKey, claim.periodRef)
	if err != nil {
		return 0, err
	}
	if claimSettled(claim.periodRef, state.claims, claim.limit) {
		return state.balance, nil
	}
	delta, ref := claimStep(claim, state.claims, state.balance, state.protected)
	balance, _, _, err := adjustOnTxWithGrantDetailed(ctx, tx, pid, claim.meterKey, delta, reasonPeriodGrant, ref, ref, 0)
	if err != nil {
		return 0, err
	}
	return balance, tx.Commit(ctx)
}

// claimStep is the ledger row that takes a period from claims to claim.limit.
// protected is credit in balance that no claim may touch.
func claimStep(claim allowanceClaim, claims []periodClaim, balance, protected int) (delta int, ref string) {
	ref = claim.periodRef + ":" + strconv.Itoa(claim.limit)
	funded := balance
	if balance > 0 {
		funded -= min(protected, balance)
	}
	if len(claims) == 0 {
		return claim.limit - funded, ref
	}
	_, credited, _ := allowanceClaimLevel(claim.periodRef, claims)
	// One limit can be claimed again after a change back; the sequence keeps
	// each claim's ref unique.
	return max(claim.limit-credited, -max(funded, 0)), ref + ":" + strconv.Itoa(len(claims))
}

// periodClaim is one period_grant ledger row of a period.
type periodClaim struct {
	Ref   string
	Delta int
}

// allowanceClaimLevel reads a period's claims: claimed is the limit the latest
// one named, credited the allowance the period has handed out. The first claim
// counts as its whole limit (it starts the period), each later one as the
// delta it applied. known is false when a ref names no limit (a legacy claim
// of the bare prefix).
func allowanceClaimLevel(periodRef string, claims []periodClaim) (claimed, credited int, known bool) {
	for i, c := range claims {
		rest, ok := strings.CutPrefix(c.Ref, periodRef+":")
		if !ok {
			return 0, 0, false
		}
		head, _, _ := strings.Cut(rest, ":")
		limit, err := strconv.Atoi(head)
		if err != nil {
			return 0, 0, false
		}
		claimed = limit
		if i == 0 {
			credited = limit
		} else {
			credited += c.Delta
		}
	}
	return claimed, credited, true
}

// claimSettled reports whether the period needs no claim at limit: its latest
// claim was at limit, or a legacy claim holds it.
func claimSettled(periodRef string, claims []periodClaim, limit int) bool {
	if len(claims) == 0 {
		return false
	}
	claimed, _, known := allowanceClaimLevel(periodRef, claims)
	return !known || claimed == limit
}

// periodClaimsMany lists each meter's claims of its period in the order they
// were made.
func periodClaimsMany(ctx context.Context, q postgres.DBTX, pid pgtype.UUID, meterKeys, periodRefs []string) (map[string][]periodClaim, error) {
	rows, err := q.Query(ctx, `
select l.meter_key, l.ref_id, l.delta
from unnest($2::text[], $3::text[]) as p(meter_key, period_ref)
join billing.meter_ledger l
  on l.profile_id = $1
 and l.meter_key = p.meter_key
 and l.reason = $4
 and (l.ref_id = p.period_ref or left(l.ref_id, length(p.period_ref) + 1) = p.period_ref || ':')
order by l.id`, pid, meterKeys, periodRefs, reasonPeriodGrant)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string][]periodClaim, len(meterKeys))
	for rows.Next() {
		var meterKey string
		var c periodClaim
		if err := rows.Scan(&meterKey, &c.Ref, &c.Delta); err != nil {
			return nil, err
		}
		out[meterKey] = append(out[meterKey], c)
	}
	return out, rows.Err()
}
