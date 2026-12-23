package learning

import (
	"context"
	"crypto/sha1"
	"errors"
	"io"
	"log/slog"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// activityDayUUID returns a deterministic UUID v5-shaped id for (profile, day)
// so concurrent UpsertActivityDay calls collide on the same study_events row.
func activityDayUUID(profileID, day string) pgtype.UUID {
	h := sha1.New()
	_, _ = io.WriteString(h, "linear-pad:activity_day:")
	_, _ = io.WriteString(h, profileID)
	_, _ = h.Write([]byte{0})
	_, _ = io.WriteString(h, day)
	var sumBuf [sha1.Size]byte
	sum := h.Sum(sumBuf[:0])
	var u pgtype.UUID
	copy(u.Bytes[:], sum[:16])
	u.Bytes[6] = (u.Bytes[6] & 0x0f) | 0x50 // version 5
	u.Bytes[8] = (u.Bytes[8] & 0x3f) | 0x80 // RFC 4122 variant
	u.Valid = true
	return u
}

func validActivityDay(day string) bool {
	if len(day) != 10 || day[4] != '-' || day[7] != '-' {
		return false
	}
	for i := 0; i < 10; i++ {
		if i == 4 || i == 7 {
			continue
		}
		if day[i] < '0' || day[i] > '9' {
			return false
		}
	}
	_, err := time.Parse("2006-01-02", day)
	return err == nil
}

func (r *Repository) ListEnrollments(ctx context.Context, ownerID string, limit int) ([]EnrollmentDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListEnrollments(ctx, postgres.ListEnrollmentsParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxEnrollments),
	})
	if err != nil {
		return nil, err
	}
	out := make([]EnrollmentDTO, len(rows))
	for i, row := range rows {
		out[i] = enrollmentFromRow(row)
	}
	return out, nil
}

func (r *Repository) UpsertEnrollments(ctx context.Context, ownerID string, items []EnrollmentDTO) ([]EnrollmentDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertEnrollmentRows(ctx, tx, uid, items)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) ListReads(ctx context.Context, ownerID string, limit int) ([]LessonReadDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.queries().ListLessonReads(ctx, postgres.ListLessonReadsParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxReadsPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]LessonReadDTO, len(rows))
	for i, row := range rows {
		out[i] = lessonReadFromRow(row)
	}
	return out, nil
}

func (r *Repository) UpsertReads(ctx context.Context, ownerID string, items []LessonReadDTO) ([]LessonReadDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertReadRows(ctx, tx, uid, items)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

// DeleteRead marks the lesson unread and records the delete, like DeleteNote.
func (r *Repository) DeleteRead(ctx context.Context, ownerID, itemID string, deletedAt time.Time) (bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	n, err := r.db.Q.DeleteLessonRead(ctx, postgres.DeleteLessonReadParams{
		ProfileID: uid,
		ItemID:    itemID,
		DeletedAt: pgTime(deletedAt),
	})
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

func (r *Repository) ListAssessments(ctx context.Context, ownerID string, limit int) ([]AssessmentResultDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.queries().ListAssessmentResults(ctx, postgres.ListAssessmentResultsParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxAssessmentsPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]AssessmentResultDTO, len(rows))
	for i, row := range rows {
		out[i] = assessmentFromRow(row)
	}
	return out, nil
}

type recallCompletionReader interface {
	listCompletedRecallProblemIDs(context.Context, string) ([]string, error)
}

// Keep private Recall rows out of the regular assessment list and its limit.
// The completion projection exports only problem IDs from current definitions.
func (r *Repository) listCompletedRecallProblemIDs(ctx context.Context, ownerID string) ([]string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	r.recallDojos.load()
	rows, err := r.reader().Query(ctx, `
		select checkpoint_id from public.assessment_results
		where profile_id = $1 and checkpoint_id = any($2)
		  and best_pct = 100 and passed_at is not null`, uid, r.recallDojos.checkpointIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	completed := []string{}
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		if id, ok := r.recallDojos.byAssessment[key]; ok {
			completed = append(completed, id)
		}
	}
	sort.Strings(completed)
	return completed, rows.Err()
}

// GetAssessmentForGrade loads one assessment row keyed by (profile, checkpoint).
// Callers that hold WithCheckpointGradeLock may rely on the advisory lock for
// RMW serialization; this query runs on the pool (same as UpsertAssessments).
// Returns nil, nil when no row exists yet.
func (r *Repository) GetAssessmentForGrade(
	ctx context.Context,
	ownerID, checkpointID string,
) (*AssessmentResultDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if checkpointID == "" {
		return nil, nil
	}
	var (
		row      AssessmentResultDTO
		bestPct  int32
		attempts int32
		passedAt pgtype.Timestamptz
		updated  pgtype.Timestamptz
	)
	err = r.db.Pool().QueryRow(ctx, `
select checkpoint_id, best_pct, attempts, passed_at, updated_at, correct_question_ids
from public.assessment_results
where profile_id = $1 and checkpoint_id = $2`,
		uid, checkpointID,
	).Scan(
		&row.CheckpointID, &bestPct, &attempts, &passedAt, &updated, &row.CorrectQuestionIds,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	row.BestPct = int(bestPct)
	row.Attempts = int(attempts)
	row.PassedAt = timePtr(passedAt)
	row.UpdatedAt = utc(updated)
	return &row, nil
}

// PrepPlanForAssessment returns one plan's item ids and creation time, only
// when it belongs to the requesting profile. Timed-assessment grading uses this
// ownership boundary so a client cannot mint arbitrary mock namespaces or grade
// items outside its plan.
func (r *Repository) PrepPlanForAssessment(
	ctx context.Context, ownerID, planID string,
) (timedAssessmentPlan, bool, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return timedAssessmentPlan{}, false, err
	}
	planUUID, err := database.ParseUUID(planID)
	if err != nil {
		return timedAssessmentPlan{}, false, nil //nolint:nilerr // a malformed id cannot name an owned plan
	}
	header, err := r.db.Q.GetPrepPlanHeader(ctx, postgres.GetPrepPlanHeaderParams{
		ID: planUUID, OwnerProfileID: ownerUUID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return timedAssessmentPlan{}, false, nil
	}
	if err != nil {
		return timedAssessmentPlan{}, false, err
	}
	rows, err := r.db.Q.ListPrepPlanItems(ctx, planUUID)
	if err != nil {
		return timedAssessmentPlan{}, false, err
	}
	plan := timedAssessmentPlan{ItemIDs: make([]string, 0, len(rows))}
	if header.CreatedAt.Valid {
		plan.CreatedAt = header.CreatedAt.Time.UTC()
	}
	for _, row := range rows {
		plan.ItemIDs = append(plan.ItemIDs, row.ItemID)
	}
	if plan.EvidenceIDs, err = r.assessmentEvidenceIDs(ctx, plan.ItemIDs); err != nil {
		return timedAssessmentPlan{}, false, err
	}
	return plan, true, nil
}

// assessmentEvidenceIDs maps each item id to the other progress ids a pass on
// it can be stored under: the item's canonical problem id (client rows) and the
// items whose problem it is (an attested run latches under the id the runner
// challenged). Same aliasing as courseEvidenceQuery and ProblemMistakes.
func (r *Repository) assessmentEvidenceIDs(ctx context.Context, itemIDs []string) (map[string][]string, error) {
	if len(itemIDs) == 0 {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select req.id, alias.id
from unnest($1::text[]) as req(id)
join lateral (
  select nullif(i.problem_id, '') as id from public.items i where i.id = req.id
  union
  select i.id from public.items i where i.problem_id = req.id and i.archived_at is null
) alias on alias.id is not null and alias.id <> req.id
order by req.id, alias.id`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string][]string{}
	for rows.Next() {
		var itemID, alias string
		if err := rows.Scan(&itemID, &alias); err != nil {
			return nil, err
		}
		out[itemID] = append(out[itemID], alias)
	}
	return out, rows.Err()
}

// WithCheckpointGradeLock serializes server-side checkpoint grading for one
// (owner, checkpoint) so concurrent grades cannot lose attempt increments or
// clobber correctQuestionIds. Holds a session advisory lock on a dedicated
// pool connection for the duration of fn.
//
// fn goes back to the same pool for its own queries, so every caller in here
// needs two connections while it holds one. Without a bound, enough callers
// (thirty concurrent requests for one learner and checkpoint, or half that many
// across learners) pin the whole pool: the lock holder waits for a connection
// that only a waiter on its own lock could free. The pin slot admits at most
// what the pool can serve twice over and costs a queued caller no connection.
func (r *Repository) WithCheckpointGradeLock(
	ctx context.Context,
	ownerID, checkpointID string,
	fn func(ctx context.Context) error,
) error {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	releaseSlot, err := r.db.AcquirePinSlot(ctx)
	if err != nil {
		return err
	}
	defer releaseSlot()
	conn, err := r.db.Pool().Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()
	if _, err := conn.Exec(ctx, `
select pg_advisory_lock(
  hashtextextended($1::uuid::text || chr(31) || 'grade:' || $2::text, 0)
)`, uid, checkpointID); err != nil {
		database.CloseDetachedSession(conn.Hijack())
		return err
	}
	if r.db.Pool().Stat().MaxConns() == 1 {
		defer database.CloseDetachedSession(conn.Hijack())
		return fn(ctx)
	}
	defer func() {
		// Bounded: on a stalled connection an unbounded unlock held this
		// request (and its grade slot) until TCP gave up.
		unlockCtx, cancelUnlock := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancelUnlock()
		if _, unlockErr := conn.Exec(unlockCtx, `
select pg_advisory_unlock(
  hashtextextended($1::uuid::text || chr(31) || 'grade:' || $2::text, 0)
)`, uid, checkpointID); unlockErr != nil {
			// The lock is session-scoped, not tx-scoped: a failed unlock keeps it
			// held for as long as this session lives, which for a pooled connection
			// is until MaxConnLifetime. End the session instead of handing it back
			// to the pool, so the lock dies with it rather than hanging every later
			// grade for this one learner.
			slog.Error("learning: checkpoint grade advisory unlock failed; closing the connection",
				"error", unlockErr, "owner", ownerID, "checkpoint", checkpointID)
			database.CloseDetachedSession(conn.Hijack())
		}
	}()
	return fn(ctx)
}

func (r *Repository) UpsertAssessments(ctx context.Context, ownerID string, items []AssessmentResultDTO) ([]AssessmentResultDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertAssessmentRows(ctx, tx, uid, items)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) ListActivity(ctx context.Context, ownerID string, limit int) ([]ActivityDayDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListActivityDays(ctx, postgres.ListActivityDaysParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxActivityDays),
	})
	if err != nil {
		return nil, err
	}
	out := make([]ActivityDayDTO, 0, len(rows))
	for _, row := range rows {
		d := activityFromRow(row)
		if !validActivityDay(d.Date) || d.Count <= 0 {
			continue
		}
		out = append(out, d)
	}
	return out, nil
}

func (r *Repository) UpsertActivity(ctx context.Context, ownerID string, items []ActivityDayDTO) ([]ActivityDayDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertActivityRows(ctx, tx, uid, ownerID, items)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}
