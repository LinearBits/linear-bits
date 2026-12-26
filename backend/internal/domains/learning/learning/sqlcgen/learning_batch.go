package sqlcgen

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// BatchSender is implemented by pgx.Tx and pgxpool.Pool.
type BatchSender interface {
	SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults
}

const progressUpsertBatchChunk = 256

func mapBatchChunks[T any, R any](args []T, fn func([]T) ([]R, error)) ([]R, error) {
	if len(args) == 0 {
		return nil, nil
	}
	out := make([]R, 0, len(args))
	for i := 0; i < len(args); i += progressUpsertBatchChunk {
		end := i + progressUpsertBatchChunk
		if end > len(args) {
			end = len(args)
		}
		chunk, err := fn(args[i:end])
		if err != nil {
			return nil, err
		}
		out = append(out, chunk...)
	}
	return out, nil
}

// guardedUpsertBatch runs one guarded upsert per arg and scans the row each
// returns. A guarded upsert that changes nothing returns the stored row from a
// fallback select, which reads the statement's snapshot: a row a concurrent push
// inserted after that snapshot is not in it, so the statement returns no row.
// Running those statements once more, after the other push committed, finds it.
func guardedUpsertBatch[T any, R any](
	ctx context.Context,
	conn BatchSender,
	args []T,
	queue func(*pgx.Batch, T),
	scan func(pgx.Row, *R) error,
) ([]R, error) {
	return guardedUpsertBatchWithFallback(ctx, conn, args, queue, queue, scan)
}

func guardedUpsertBatchWithFallback[T any, R any](
	ctx context.Context,
	conn BatchSender,
	args []T,
	queue, fallback func(*pgx.Batch, T),
	scan func(pgx.Row, *R) error,
) ([]R, error) {
	out := make([]R, len(args))
	pending := make([]int, len(args))
	for i := range pending {
		pending[i] = i
	}
	for pass := 0; len(pending) > 0; pass++ {
		if pass > 0 {
			queue = fallback
		}
		batch := &pgx.Batch{}
		for _, i := range pending {
			queue(batch, args[i])
		}
		br := conn.SendBatch(ctx, batch)
		var missed []int
		for _, i := range pending {
			err := scan(br.QueryRow(), &out[i])
			if pass == 0 && errors.Is(err, pgx.ErrNoRows) {
				missed = append(missed, i)
				continue
			}
			if err != nil {
				br.Close()
				return nil, err
			}
		}
		if err := br.Close(); err != nil {
			return nil, err
		}
		pending = missed
	}
	return out, nil
}

func errBatchChunks[T any](args []T, fn func([]T) error) error {
	if len(args) == 0 {
		return nil
	}
	for i := 0; i < len(args); i += progressUpsertBatchChunk {
		end := i + progressUpsertBatchChunk
		if end > len(args) {
			end = len(args)
		}
		if err := fn(args[i:end]); err != nil {
			return err
		}
	}
	return nil
}

// UpsertProblemProgressBatch pipelines many UpsertProblemProgress statements
// into one network round-trip, in chunks so a 5k mirror does not queue
// thousands of statements in a single pgx batch.
func UpsertProblemProgressBatch(ctx context.Context, conn BatchSender, args []UpsertProblemProgressParams) ([]UpsertProblemProgressRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertProblemProgressParams) ([]UpsertProblemProgressRow, error) {
		return upsertProblemProgressBatchChunk(ctx, conn, chunk)
	})
}

func upsertProblemProgressBatchChunk(ctx context.Context, conn BatchSender, args []UpsertProblemProgressParams) ([]UpsertProblemProgressRow, error) {
	return guardedUpsertBatch(ctx, conn, args, func(batch *pgx.Batch, arg UpsertProblemProgressParams) {
		batch.Queue(upsertProblemProgress,
			arg.ProfileID, arg.ProblemID, arg.Attempts, arg.Correct,
			arg.Streak, arg.BestStreak, arg.Mastered, arg.RunPassed,
			arg.RunPassedVersion, arg.RunPassedAt, arg.LastAttemptAt, arg.DojoLevels,
		)
	}, func(row pgx.Row, i *UpsertProblemProgressRow) error {
		return row.Scan(
			&i.ProblemID, &i.Attempts, &i.Correct, &i.Streak, &i.BestStreak,
			&i.Mastered, &i.RunPassed, &i.RunPassedVersion, &i.RunPassedAt,
			&i.LastAttemptAt, &i.UpdatedAt, &i.DojoLevels,
		)
	})
}

// UpsertReviewCardBatch pipelines many UpsertReviewCard statements.
func UpsertReviewCardBatch(ctx context.Context, conn BatchSender, args []UpsertReviewCardParams) ([]UpsertReviewCardRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertReviewCardParams) ([]UpsertReviewCardRow, error) {
		return upsertReviewCardBatchChunk(ctx, conn, chunk)
	})
}

func upsertReviewCardBatchChunk(ctx context.Context, conn BatchSender, args []UpsertReviewCardParams) ([]UpsertReviewCardRow, error) {
	return guardedUpsertBatch(ctx, conn, args, func(batch *pgx.Batch, arg UpsertReviewCardParams) {
		batch.Queue(upsertReviewCard,
			arg.ProfileID, arg.ProblemID, arg.Due, arg.IntervalDays, arg.Reps, arg.Fsrs,
		)
	}, func(row pgx.Row, i *UpsertReviewCardRow) error {
		return row.Scan(&i.ProblemID, &i.Due, &i.IntervalDays, &i.Reps, &i.Fsrs, &i.UpdatedAt)
	})
}

// InsertProblemAttemptBatch pipelines many InsertProblemAttempt statements and
// reports whether each insert or exact replay was accepted.
func InsertProblemAttemptBatch(ctx context.Context, conn BatchSender, args []InsertProblemAttemptParams) ([]bool, error) {
	return mapBatchChunks(args, func(chunk []InsertProblemAttemptParams) ([]bool, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(insertProblemAttempt,
				arg.ID, arg.ProfileID, arg.ProblemID, arg.Kind, arg.Correct, arg.DurationMs, arg.Detail,
			)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		accepted := make([]bool, 0, len(chunk))
		for range chunk {
			tag, err := br.Exec()
			if err != nil {
				return nil, err
			}
			accepted = append(accepted, tag.RowsAffected() == 1)
		}
		return accepted, nil
	})
}

// UpsertNoteBatch pipelines many UpsertNote statements.
func UpsertNoteBatch(ctx context.Context, conn BatchSender, args []UpsertNoteParams) ([]UpsertNoteRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertNoteParams) ([]UpsertNoteRow, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertNote, arg.ProfileID, arg.ItemID, arg.Kind, arg.Body, arg.UpdatedAt)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]UpsertNoteRow, 0, len(chunk))
		for range chunk {
			var i UpsertNoteRow
			if err := br.QueryRow().Scan(&i.ItemID, &i.Kind, &i.Body, &i.UpdatedAt); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}

// UpsertProblemTagBatch pipelines many learner tag rows.
func UpsertProblemTagBatch(ctx context.Context, conn BatchSender, args []UpsertProblemTagParams) error {
	return errBatchChunks(args, func(chunk []UpsertProblemTagParams) error {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertProblemTag, arg.ProfileID, arg.ItemID, arg.Tags)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		for range chunk {
			if _, err := br.Exec(); err != nil {
				return err
			}
		}
		return nil
	})
}

// UpsertCodeDraftBatch pipelines many UpsertCodeDraft statements.
func UpsertCodeDraftBatch(ctx context.Context, conn BatchSender, args []UpsertCodeDraftParams) ([]UpsertCodeDraftRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertCodeDraftParams) ([]UpsertCodeDraftRow, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertCodeDraft, arg.ProfileID, arg.ItemID, arg.Language, arg.Code, arg.UpdatedAt)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]UpsertCodeDraftRow, 0, len(chunk))
		for range chunk {
			var i UpsertCodeDraftRow
			if err := br.QueryRow().Scan(&i.ItemID, &i.Language, &i.Code, &i.UpdatedAt); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}

// UpsertEnrollmentBatch pipelines many UpsertEnrollment statements.
func UpsertEnrollmentBatch(ctx context.Context, conn BatchSender, args []UpsertEnrollmentParams) ([]UpsertEnrollmentRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertEnrollmentParams) ([]UpsertEnrollmentRow, error) {
		return guardedUpsertBatchWithFallback(ctx, conn, chunk, func(batch *pgx.Batch, arg UpsertEnrollmentParams) {
			batch.Queue(upsertEnrollment,
				arg.ProfileID, arg.CourseID, arg.LastItemID, arg.Progress, arg.CompletedAt, arg.PointerUpdatedAt,
			)
		}, func(batch *pgx.Batch, arg UpsertEnrollmentParams) {
			batch.Queue(getEnrollment, arg.ProfileID, arg.CourseID)
		}, func(row pgx.Row, i *UpsertEnrollmentRow) error {
			return row.Scan(
				&i.CourseID, &i.EnrolledAt, &i.LastItemID, &i.Progress, &i.CompletedAt, &i.UpdatedAt,
			)
		})
	})
}

// UpsertLessonReadBatch pipelines many UpsertLessonRead statements.
func UpsertLessonReadBatch(ctx context.Context, conn BatchSender, args []UpsertLessonReadParams) ([]UpsertLessonReadRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertLessonReadParams) ([]UpsertLessonReadRow, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertLessonRead, arg.ProfileID, arg.ItemID, arg.ReadAt, arg.ContentVersion)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]UpsertLessonReadRow, 0, len(chunk))
		for range chunk {
			var i UpsertLessonReadRow
			if err := br.QueryRow().Scan(&i.ItemID, &i.ReadAt, &i.Inserted); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}

// UpsertAssessmentResultBatch pipelines many UpsertAssessmentResult statements.
func UpsertAssessmentResultBatch(ctx context.Context, conn BatchSender, args []UpsertAssessmentResultParams) ([]UpsertAssessmentResultRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertAssessmentResultParams) ([]UpsertAssessmentResultRow, error) {
		return guardedUpsertBatch(ctx, conn, chunk, func(batch *pgx.Batch, arg UpsertAssessmentResultParams) {
			batch.Queue(upsertAssessmentResult,
				arg.ProfileID, arg.CheckpointID, arg.BestPct, arg.Attempts, arg.PassedAt, arg.CorrectQuestionIds,
			)
		}, func(row pgx.Row, i *UpsertAssessmentResultRow) error {
			return row.Scan(
				&i.CheckpointID, &i.BestPct, &i.Attempts, &i.PassedAt, &i.UpdatedAt, &i.CorrectQuestionIds,
			)
		})
	})
}

// UpsertProblemMemoryPersonalBatch pipelines many UpsertProblemMemoryPersonal
// statements into one round trip.
func UpsertProblemMemoryPersonalBatch(ctx context.Context, conn BatchSender, args []UpsertProblemMemoryPersonalParams) ([]LearnProblemMemoryCard, error) {
	return mapBatchChunks(args, func(chunk []UpsertProblemMemoryPersonalParams) ([]LearnProblemMemoryCard, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertProblemMemoryPersonal,
				arg.ProfileID, arg.ProblemID, arg.PersonalTitle, arg.PersonalBody, arg.PersonalUpdatedAt,
			)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]LearnProblemMemoryCard, 0, len(chunk))
		for range chunk {
			var i LearnProblemMemoryCard
			if err := br.QueryRow().Scan(
				&i.ProfileID, &i.ProblemID, &i.PersonalTitle, &i.PersonalBody, &i.PersonalUpdatedAt,
				&i.Scene, &i.SceneUpdatedAt, &i.CreatedAt, &i.UpdatedAt,
			); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}

// UpsertProblemMemorySceneBatch pipelines many UpsertProblemMemoryScene
// statements into one round trip.
func UpsertProblemMemorySceneBatch(ctx context.Context, conn BatchSender, args []UpsertProblemMemorySceneParams) ([]LearnProblemMemoryCard, error) {
	return mapBatchChunks(args, func(chunk []UpsertProblemMemorySceneParams) ([]LearnProblemMemoryCard, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertProblemMemoryScene,
				arg.ProfileID, arg.ProblemID, arg.Scene, arg.SceneUpdatedAt,
			)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]LearnProblemMemoryCard, 0, len(chunk))
		for range chunk {
			var i LearnProblemMemoryCard
			if err := br.QueryRow().Scan(
				&i.ProfileID, &i.ProblemID, &i.PersonalTitle, &i.PersonalBody, &i.PersonalUpdatedAt,
				&i.Scene, &i.SceneUpdatedAt, &i.CreatedAt, &i.UpdatedAt,
			); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}

// UpsertMemoryRoomChoiceBatch pipelines many UpsertMemoryRoomChoice statements
// into one round-trip, same as UpsertLessonReadBatch etc. above.
func UpsertMemoryRoomChoiceBatch(ctx context.Context, conn BatchSender, args []UpsertMemoryRoomChoiceParams) ([]LearnMemoryRoomChoice, error) {
	return mapBatchChunks(args, func(chunk []UpsertMemoryRoomChoiceParams) ([]LearnMemoryRoomChoice, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertMemoryRoomChoice, arg.ProfileID, arg.ItemID, arg.RoomID, arg.ChosenAt)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]LearnMemoryRoomChoice, 0, len(chunk))
		for range chunk {
			var i LearnMemoryRoomChoice
			if err := br.QueryRow().Scan(
				&i.ProfileID, &i.ItemID, &i.RoomID, &i.ChosenAt, &i.CreatedAt, &i.UpdatedAt,
			); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}

// UpsertActivityDayBatch pipelines many UpsertActivityDay statements.
func UpsertActivityDayBatch(ctx context.Context, conn BatchSender, args []UpsertActivityDayParams) ([]UpsertActivityDayRow, error) {
	return mapBatchChunks(args, func(chunk []UpsertActivityDayParams) ([]UpsertActivityDayRow, error) {
		batch := &pgx.Batch{}
		for _, arg := range chunk {
			batch.Queue(upsertActivityDay, arg.ID, arg.ProfileID, arg.Day, arg.Count)
		}
		br := conn.SendBatch(ctx, batch)
		defer br.Close()
		out := make([]UpsertActivityDayRow, 0, len(chunk))
		for range chunk {
			var i UpsertActivityDayRow
			if err := br.QueryRow().Scan(&i.Day, &i.Count); err != nil {
				return nil, err
			}
			out = append(out, i)
		}
		return out, nil
	})
}
