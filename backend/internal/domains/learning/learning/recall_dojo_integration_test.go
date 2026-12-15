package learning

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestRecallDojoPersistsOrderedCompletionWithoutProblemMastery(t *testing.T) {
	pool := softLatchTestPool(t)
	owner := softLatchTestOwner(t, pool, "Native Recall Dojo persistence")
	h, _, loader, definition := recallDojoTestSetup(t)
	repo := NewRepository(database.NewDB(pool))
	h.repo = repo
	h.auth = gradeTestAuth{profile: &identitykit.Profile{ID: owner, PlanID: "pro", SubscriptionStatus: "active"}}
	var group sync.WaitGroup
	for range 8 {
		group.Add(1)
		go func() {
			defer group.Done()
			rec := callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 0, definition.Levels[0].AnswerID))
			if rec.Code != 200 {
				t.Errorf("first gate status=%d body=%s", rec.Code, rec.Body.String())
			}
		}()
	}
	group.Wait()
	for index := 1; index < len(definition.Levels); index++ {
		rec := callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, index, definition.Levels[index].AnswerID))
		if rec.Code != 200 {
			t.Fatalf("gate %d status=%d body=%s", index, rec.Code, rec.Body.String())
		}
	}
	row, err := repo.GetAssessmentForGrade(context.Background(), owner, recallDojoAssessmentID(definition))
	if err != nil || row == nil || row.Attempts != 5 || row.BestPct != 100 || row.PassedAt == nil || len(row.CorrectQuestionIds) != 5 {
		t.Fatalf("stored result=%+v err=%v", row, err)
	}
	fresh := NewHandler(repo, h.auth)
	fresh.SetEntitlementEngine(tokensPricedEngine())
	fresh.SetRecallDojoProblemLoader(loader)
	rec := callRecallDojo(t, fresh, http.MethodGet, "", nil)
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"completed":true`) {
		t.Fatalf("completion did not restore: %s", rec.Body.String())
	}
	progress, err := repo.ListProgressByIDs(context.Background(), owner, []string{"canonical-problem", definition.Descriptor.GameID})
	if err != nil || len(progress) != 0 {
		t.Fatalf("dojo created problem mastery/progress: %+v err=%v", progress, err)
	}
	now := time.Now().UTC()
	evidence, err := repo.RewardEvidence(context.Background(), owner, now)
	if err != nil || len(evidence.TodaySources) != 0 || evidence.StudyDayStreak != 0 || evidence.LateNightUTC {
		t.Fatalf("dojo polluted checkpoint reward evidence: %+v err=%v", evidence, err)
	}
	if _, err := repo.UpsertAssessments(context.Background(), owner, []AssessmentResultDTO{{CheckpointID: "ordinary-checkpoint", BestPct: 100, Attempts: 1, PassedAt: &now, UpdatedAt: now}}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertAssessments(context.Background(), owner, []AssessmentResultDTO{*row}); err != nil {
		t.Fatal(err)
	}
	listed, err := repo.ListAssessments(context.Background(), owner, 1)
	if err != nil || len(listed) != 1 || listed[0].CheckpointID != "ordinary-checkpoint" {
		t.Fatalf("private rows polluted limited checkpoint list: %+v err=%v", listed, err)
	}
	evidence, err = repo.RewardEvidence(context.Background(), owner, now)
	if err != nil || !slices.Contains(evidence.TodaySources, "checkpoint_passed") {
		t.Fatalf("ordinary checkpoint evidence was hidden: %+v err=%v", evidence, err)
	}
	other := softLatchTestOwner(t, pool, "Recall Dojo account isolation")
	fresh.auth = gradeTestAuth{profile: &identitykit.Profile{ID: other, PlanID: "pro", SubscriptionStatus: "active"}}
	rec = callRecallDojo(t, fresh, http.MethodGet, "", nil)
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"completedLevelIds":[]`) {
		t.Fatalf("completion crossed account boundary: %s", rec.Body.String())
	}
}
