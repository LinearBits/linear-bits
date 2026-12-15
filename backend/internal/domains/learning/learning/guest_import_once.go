package learning

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// claimOnlyGuestImport serialises imports for one account and refuses a second
// import under any other key; the same key falls through to the replay row's
// unique violation, which answers with the stored result.
func claimOnlyGuestImport(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, key string) error {
	if _, err := tx.Exec(ctx, `
select pg_advisory_xact_lock(hashtextextended('guest-import' || chr(31) || $1::uuid::text, 0))`, uid); err != nil {
		return err
	}
	var other bool
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from public.learning_guest_import_replays
  where profile_id = $1 and idempotency_key <> $2
)`, uid, key).Scan(&other); err != nil {
		return err
	}
	if other {
		return ErrGuestImportAlreadyUsed
	}
	return nil
}

// latchGuestSnapshot applies the sync soft-latches against the rows stored
// now, inside the import transaction: progress counters, review reps and
// type-along each move at most one step past what the account holds.
func latchGuestSnapshot(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, snapshot *GuestSnapshot) error {
	if len(snapshot.Progress) > 0 {
		ids := make([]string, len(snapshot.Progress))
		for i, item := range snapshot.Progress {
			ids[i] = item.ProblemID
		}
		stored, err := listProgressByIDs(ctx, tx, uid, dedupeNonEmptyStrings(ids))
		if err != nil {
			return err
		}
		snapshot.Progress = softLatchProgressCounters(snapshot.Progress, progressCounterIndex(stored))
	}
	if len(snapshot.Reviews) > 0 {
		ids := make([]string, len(snapshot.Reviews))
		for i, card := range snapshot.Reviews {
			ids[i] = card.ProblemID
		}
		stored, err := listReviewsByIDs(ctx, tx, uid, dedupeNonEmptyStrings(ids))
		if err != nil {
			return err
		}
		snapshot.Reviews = clampSyncReviewReps(snapshot.Reviews, reviewRepsIndex(stored))
	}
	if len(snapshot.TypeAlong) > 0 {
		ids := make([]string, 0, len(snapshot.TypeAlong))
		for _, item := range snapshot.TypeAlong {
			if id := canonicalizeTypeAlongItemID(item.ItemID); id != "" {
				ids = append(ids, id)
			}
		}
		stored, err := listTypeAlongProgressByIDs(ctx, tx, uid, dedupeNonEmptyStrings(ids))
		if err != nil {
			return err
		}
		index := typeAlongProgressIndex(stored)
		for i := range snapshot.TypeAlong {
			snapshot.TypeAlong[i].ItemID = canonicalizeTypeAlongItemID(snapshot.TypeAlong[i].ItemID)
		}
		snapshot.TypeAlong = softLatchTypeAlongProgress(snapshot.TypeAlong, index)
	}
	return nil
}
