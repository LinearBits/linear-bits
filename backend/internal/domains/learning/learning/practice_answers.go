package learning

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// practiceAnswerSource marks an attempt the server graded itself
// (POST /api/content/problems/{id}/quiz/answer), not a client-scored one.
const practiceAnswerSource = "server-quiz-grade"

// PracticeAnswer is one server-graded practice-quiz pick. It mirrors
// content.PracticeAnswer field for field; internal/app converts between them
// (a domain package may not import another).
type PracticeAnswer struct {
	AttemptID  string
	ProblemID  string
	Correct    bool
	Prompt     string
	Picked     string
	Answer     string
	DurationMs *int
	At         time.Time
}

// RecordPracticeAnswer stores a server-graded practice-quiz pick as the
// learner's quiz attempt and counts the day as learning activity. recorded is
// false when the attempt id is already stored against different data.
func (r *Repository) RecordPracticeAnswer(ctx context.Context, profileID string, answer PracticeAnswer) (bool, error) {
	id, err := practiceAnswerAttemptID(profileID, answer.AttemptID)
	if err != nil {
		return false, err
	}
	detail, err := json.Marshal(attemptDetail{
		Prompt: answer.Prompt, Picked: answer.Picked, Answer: answer.Answer, Source: practiceAnswerSource,
	})
	if err != nil {
		return false, err
	}
	conflicted, err := r.InsertAttempts(ctx, profileID, []AttemptDTO{{
		ID: id, ProblemID: answer.ProblemID, Kind: "quiz", Correct: answer.Correct,
		DurationMs: answer.DurationMs, Detail: detail, CreatedAt: answer.At,
	}})
	if err != nil || len(conflicted) > 0 {
		return false, err
	}
	if err := r.RecordActivityDay(ctx, profileID, ActivityAttempt, answer.At); err != nil {
		slog.WarnContext(ctx, "learning: activity day not recorded", "kind", ActivityAttempt, "error", err)
	}
	return true, nil
}

// practiceAnswerAttemptNamespace scopes the attempt-row ids derived from a
// client's non-UUID attempt id.
var practiceAnswerAttemptNamespace = uuid.MustParse("6f4b1c2e-9a7d-5e3f-8b21-4c6d0e9a1f37")

// practiceAnswerAttemptID is the problem_attempts.id (a uuid) for a client's
// attempt id: the id itself when it is a uuid, otherwise a uuid derived from
// the learner and the id, so a retry with the same id lands on the same row.
// No id gets a fresh uuid.
func practiceAnswerAttemptID(profileID, clientID string) (string, error) {
	clientID = strings.TrimSpace(clientID)
	if clientID == "" {
		return database.NewUUID()
	}
	if parsed, err := uuid.Parse(clientID); err == nil {
		return parsed.String(), nil
	}
	return uuid.NewSHA1(practiceAnswerAttemptNamespace, []byte(profileID+"\x00"+clientID)).String(), nil
}
