package learning

import (
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
)

func TestProgressMappersPreserveVersionedRunEvidence(t *testing.T) {
	passedAt := time.Date(2026, 7, 23, 12, 0, 0, 0, time.UTC)
	row := sqlcgen.ListProblemProgressRow{
		ProblemID:        "two-sum",
		Attempts:         2,
		Correct:          1,
		BestStreak:       1,
		Mastered:         true,
		RunPassed:        true,
		RunPassedVersion: pgtype.Text{String: "content-v3", Valid: true},
		RunPassedAt:      pgtype.Timestamptz{Time: passedAt, Valid: true},
		UpdatedAt:        pgtype.Timestamptz{Time: passedAt, Valid: true},
	}

	got := progressFromRow(row)
	if !got.RunPassed || got.RunPassedVersion != "content-v3" {
		t.Fatalf("run evidence was lost: %+v", got)
	}
	if got.RunPassedAt == nil || !got.RunPassedAt.Equal(passedAt) {
		t.Fatalf("run evidence time was lost: %+v", got.RunPassedAt)
	}
}
