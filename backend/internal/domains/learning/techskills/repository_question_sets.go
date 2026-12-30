package techskills

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills/sqlcgen"
)

type setID = pgtype.UUID

func optionalTime(t pgtype.Timestamptz) *time.Time {
	if !t.Valid {
		return nil
	}
	return &t.Time
}

func setNotFound(err error) bool {
	return errors.Is(err, pgx.ErrNoRows)
}

func questionSetID(value string) (pgtype.UUID, error) {
	var id pgtype.UUID
	err := id.Scan(value)
	return id, err
}

func (repo *Repository) submitQuestionSet(ctx context.Context, id, candidate pgtype.UUID, answers []submittedAnswer, audio map[string]sqlcgen.InsertQuestionAudioParams) (time.Time, error) {
	data, err := json.Marshal(answers)
	if err != nil {
		return time.Time{}, err
	}
	var submitted pgtype.Timestamptz
	err = pgx.BeginFunc(ctx, repo.db.Pool(), func(tx pgx.Tx) error {
		q := sqlcgen.New(tx)
		submitted, err = q.SubmitQuestionSet(ctx, sqlcgen.SubmitQuestionSetParams{ID: id, CandidateProfileID: candidate, Answers: data})
		if err != nil {
			return err
		}
		for _, recording := range audio {
			recording.SetID = id
			if err := q.InsertQuestionAudio(ctx, recording); err != nil {
				return err
			}
		}
		return nil
	})
	return submitted.Time, err
}
