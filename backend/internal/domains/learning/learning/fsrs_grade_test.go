package learning

import (
	"errors"
	"testing"
	"time"
)

func TestResolveReviewGradeFirstGradeIgnoresClientReps(t *testing.T) {
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
	card, replay, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 3, Reps: 4, RatedAt: now, Now: now,
	})
	if err != nil || replay {
		t.Fatalf("first grade with client reps ahead: replay=%v err=%v", replay, err)
	}
	if card.Reps != 1 {
		t.Fatalf("reps = %d, want the server-assigned first rep", card.Reps)
	}
}

func TestResolveReviewGradeKeepsClientScheduleWhenRepsMatch(t *testing.T) {
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
	due := now.Add(18 * 24 * time.Hour)
	blob := []byte(`{"due":"2026-11-01T12:00:00Z","stability":4.5,"difficulty":5,"elapsed_days":0,"scheduled_days":18,"learning_steps":0,"reps":1,"lapses":0,"state":2}`)
	card, replay, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 3, Reps: 1, RatedAt: now, Now: now,
		Client: &clientReviewSchedule{
			Due: due, IntervalDays: 18, Reps: 1, Fsrs: blob,
		},
	})
	if err != nil || replay {
		t.Fatalf("replay=%v err=%v", replay, err)
	}
	if !card.Due.Equal(due) || card.IntervalDays != 18 {
		t.Fatalf("client schedule dropped: due=%s interval=%d", card.Due, card.IntervalDays)
	}
	if string(card.Fsrs) != string(blob) {
		t.Fatalf("fsrs blob replaced: %s", card.Fsrs)
	}
}

func TestResolveReviewGradeRefusesAClientDueAlreadyPast(t *testing.T) {
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
	blob := []byte(`{"due":"2026-10-14T11:00:00Z","stability":4.5,"difficulty":5,"elapsed_days":0,"scheduled_days":0,"learning_steps":0,"reps":1,"lapses":0,"state":2}`)
	card, _, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 3, Reps: 1, RatedAt: now, Now: now,
		Client: &clientReviewSchedule{
			Due: now.Add(-time.Hour), IntervalDays: 0, Reps: 1, Fsrs: blob,
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if card.Due.Before(now) {
		t.Fatalf("adopted a due behind the grade: %s", card.Due)
	}
	// The next grade is then held to the server's due like any other.
	evidence := &reviewGradeEvidence{Rating: 3, RatedAt: now, Due: card.Due, Reps: card.Reps, Fsrs: card.Fsrs, RecordedAt: now}
	_, _, err = resolveReviewGrade(&card, evidence, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 3, Reps: 2, RatedAt: now.Add(time.Second), Now: now.Add(time.Second),
	})
	if !errors.Is(err, ErrReviewGradeNotDue) {
		t.Fatalf("regrade right away: err=%v, want ErrReviewGradeNotDue", err)
	}
}

// B3: a client due earlier than the server's FSRS due is never adopted, so a
// client cannot make a card gradable (another review rep) sooner than FSRS.
func TestResolveReviewGradeNeverAdoptsAClientDueBeforeTheServerDue(t *testing.T) {
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
	server, _, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 4, Reps: 1, RatedAt: now, Now: now,
	})
	if err != nil {
		t.Fatal(err)
	}
	early := server.Due.Add(-time.Hour)
	blob := []byte(`{"due":"2026-10-14T12:00:00Z","stability":4.5,"difficulty":5,"elapsed_days":0,"scheduled_days":1,"learning_steps":0,"reps":1,"lapses":0,"state":2}`)
	card, _, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 4, Reps: 1, RatedAt: now, Now: now,
		Client: &clientReviewSchedule{Due: early, IntervalDays: server.IntervalDays, Reps: 1, Fsrs: blob},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !card.Due.Equal(server.Due) {
		t.Fatalf("adopted client due %s ahead of the server due %s", card.Due, server.Due)
	}
}

func TestResolveReviewGradeRefusesImmediateOrZeroIntervalClientDue(t *testing.T) {
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
	blob := []byte(`{"due":"2026-10-14T12:00:00.015Z","stability":4.5,"difficulty":5,"elapsed_days":0,"scheduled_days":0,"learning_steps":0,"reps":1,"lapses":0,"state":2}`)
	card, _, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 3, Reps: 1, RatedAt: now, Now: now,
		Client: &clientReviewSchedule{
			Due: now.Add(15 * time.Millisecond), IntervalDays: 0, Reps: 1, Fsrs: blob,
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if card.Due.Before(now.Add(time.Minute)) {
		t.Fatalf("adopted sub-second client schedule: due=%s", card.Due)
	}

	easyCard, _, err := resolveReviewGrade(nil, nil, reviewGradeCommand{
		ProblemID: "two-sum", Rating: 4, Reps: 1, RatedAt: now, Now: now,
		Client: &clientReviewSchedule{
			Due: now.Add(15 * time.Minute), IntervalDays: 0, Reps: 1, Fsrs: blob,
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if easyCard.IntervalDays <= 0 {
		t.Fatalf("adopted zero-interval client schedule over multi-day server schedule: intervalDays=%d due=%s", easyCard.IntervalDays, easyCard.Due)
	}
}
