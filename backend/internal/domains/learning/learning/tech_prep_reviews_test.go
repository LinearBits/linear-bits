package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeTechPrepReviewStore struct {
	*fakeTechPrepStore
	cards map[string]TechPrepReviewDTO
}

func (f *fakeTechPrepReviewStore) ApplyTechPrepReviewGrade(
	_ context.Context, _ string, grade techPrepReviewGrade,
) (TechPrepReviewDTO, error) {
	var previous *TechPrepReviewDTO
	if card, ok := f.cards[grade.QuestionID]; ok {
		previous = &card
	}
	next, _, err := nextTechPrepReview(previous, grade)
	if err == nil {
		f.cards[grade.QuestionID] = next
	}
	return next, err
}

func (f *fakeTechPrepReviewStore) MergeTechPrepReviews(
	_ context.Context, _ string, cards []TechPrepReviewDTO,
) ([]TechPrepReviewDTO, error) {
	existing := []TechPrepReviewDTO{}
	for _, card := range f.cards {
		existing = append(existing, card)
	}
	accepted, err := mergedTechPrepReviews(existing, cards)
	if err != nil {
		return nil, err
	}
	for _, card := range accepted {
		f.cards[card.QuestionID] = card
	}
	out := []TechPrepReviewDTO{}
	for _, card := range f.cards {
		out = append(out, card)
	}
	return out, nil
}

func gradeAt(t *testing.T, previous *TechPrepReviewDTO, rating, reps int, now time.Time) (TechPrepReviewDTO, bool) {
	t.Helper()
	next, changed, err := nextTechPrepReview(previous, techPrepReviewGrade{
		QuestionID: "react-keys", SkillID: "react", Rating: rating, Reps: reps, Now: now,
	})
	if err != nil {
		t.Fatalf("grade: %v", err)
	}
	return next, changed
}

func TestNextTechPrepReviewSchedulesLikeTheProblemDeck(t *testing.T) {
	now := time.Date(2026, 12, 21, 9, 0, 0, 0, time.UTC)
	easy, _ := gradeAt(t, nil, 4, 0, now)
	again, _ := gradeAt(t, nil, 1, 0, now)
	if easy.Reps != 1 || !easy.Due.After(again.Due) {
		t.Fatalf("easy due %s must be later than again due %s", easy.Due, again.Due)
	}
	problem, err := scheduledReviewGrade(nil, "react-keys", 4, now)
	if err != nil || !problem.Due.Equal(easy.Due) {
		t.Fatalf("question due %s, problem due %s, err %v", easy.Due, problem.Due, err)
	}
	later, changed := gradeAt(t, &easy, 3, 1, easy.Due)
	if !changed || later.Reps != 2 || later.IntervalDays <= easy.IntervalDays {
		t.Fatalf("a remembered question must grow its interval: %+v after %+v", later, easy)
	}
}

func TestNextTechPrepReviewIgnoresAResentGrade(t *testing.T) {
	now := time.Date(2026, 12, 21, 9, 0, 0, 0, time.UTC)
	first, _ := gradeAt(t, nil, 3, 0, now)
	resent, changed := gradeAt(t, &first, 3, 0, now.Add(30*time.Second))
	if changed || resent.Reps != 1 {
		t.Fatalf("re-sent grade counted twice: %+v", resent)
	}
	if _, changed := gradeAt(t, &first, 3, 1, now.Add(30*time.Second)); !changed {
		t.Fatal("a second grade that knows about the first must count")
	}
	if _, changed := gradeAt(t, &first, 1, 0, now.Add(30*time.Second)); !changed {
		t.Fatal("a different rating is a new grade, not a re-send")
	}
}

func TestMergedTechPrepReviewsKeepsTheLongerHistory(t *testing.T) {
	existing := []TechPrepReviewDTO{{QuestionID: "a", Reps: 4}, {QuestionID: "b", Reps: 1}}
	accepted, err := mergedTechPrepReviews(existing, []TechPrepReviewDTO{
		{QuestionID: "a", Reps: 2}, {QuestionID: "b", Reps: 3}, {QuestionID: "c", Reps: 1},
	})
	if err != nil || len(accepted) != 2 || accepted[0].QuestionID != "b" || accepted[1].QuestionID != "c" {
		t.Fatalf("accepted=%+v err=%v", accepted, err)
	}
	full := make([]TechPrepReviewDTO, maxTechPrepReviewRows)
	for i := range full {
		full[i] = TechPrepReviewDTO{QuestionID: fmt.Sprintf("q-%d", i), Reps: 1}
	}
	if _, err := mergedTechPrepReviews(full, []TechPrepReviewDTO{{QuestionID: "new", Reps: 1}}); !errors.Is(err, ErrTechPrepReviewLimit) {
		t.Fatalf("over the limit err=%v", err)
	}
}

type countingActivityDays struct{ kinds []ActivityDayKind }

func (c *countingActivityDays) RecordActivityDay(_ context.Context, _ string, kind ActivityDayKind, _ time.Time) error {
	c.kinds = append(c.kinds, kind)
	return nil
}

func (c *countingActivityDays) ListActivityDays(context.Context, string, time.Time, *time.Location) ([]time.Time, error) {
	return nil, nil
}

func TestTechPrepReviewRoutesGradeMergeAndCountTowardTheStreak(t *testing.T) {
	store := &fakeTechPrepReviewStore{fakeTechPrepStore: newFakeTechPrepStore(), cards: map[string]TechPrepReviewDTO{}}
	days := &countingActivityDays{}
	h := techPrepHandler(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.SetActivityDayStore(days)
	mux := muxFor(h)
	call := func(method, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, bytes.NewBufferString(body)))
		return rec
	}

	rec := call(http.MethodPost, "/api/learning/tech-prep/reviews/grade", `{"skillId":"react","questionId":"react-keys","rating":3,"reps":0}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("grade status=%d body=%s", rec.Code, rec.Body.String())
	}
	var graded TechPrepReviewResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &graded); err != nil || graded.Review.Reps != 1 || graded.Review.LastRating != 3 {
		t.Fatalf("graded=%+v err=%v", graded, err)
	}
	rec = call(http.MethodPost, "/api/learning/tech-prep/attempts", `{"skillId":"react","mode":"quiz","score":1,"total":3,"durationSeconds":9}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("attempt status=%d", rec.Code)
	}
	if len(days.kinds) != 2 || days.kinds[0] != ActivityReview || days.kinds[1] != ActivityAttempt {
		t.Fatalf("activity kinds=%v", days.kinds)
	}

	device, err := json.Marshal(map[string]any{"reviews": []map[string]any{{
		"skillId": "react", "questionId": "react-effects", "lastRating": 3, "fsrs": graded.Review.Fsrs,
	}}})
	if err != nil {
		t.Fatal(err)
	}
	rec = call(http.MethodPut, "/api/learning/tech-prep/reviews", string(device))
	var merged TechPrepReviewsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &merged); rec.Code != http.StatusOK || err != nil || len(merged.Reviews) != 2 {
		t.Fatalf("merge status=%d body=%s err=%v", rec.Code, rec.Body.String(), err)
	}

	for name, req := range map[string][3]string{
		"rating out of range": {http.MethodPost, "/api/learning/tech-prep/reviews/grade", `{"skillId":"react","questionId":"q","rating":5,"reps":0}`},
		"blank question":      {http.MethodPost, "/api/learning/tech-prep/reviews/grade", `{"skillId":"react","questionId":" ","rating":3,"reps":0}`},
		"negative reps":       {http.MethodPost, "/api/learning/tech-prep/reviews/grade", `{"skillId":"react","questionId":"q","rating":3,"reps":-1}`},
		"card without fsrs":   {http.MethodPut, "/api/learning/tech-prep/reviews", `{"reviews":[{"skillId":"react","questionId":"q","lastRating":3,"fsrs":{}}]}`},
	} {
		if rec := call(req[0], req[1], req[2]); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status=%d want 400", name, rec.Code)
		}
	}
}
