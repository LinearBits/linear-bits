package learning

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// jsonb refuses \u0000 and a lone surrogate escape; one in a recall answer or
// an FSRS blob failed the whole sync batch.
func TestJSONBInDropsWhatJSONBRefuses(t *testing.T) {
	attempt := AttemptDTO{
		ID: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", Kind: "recall", ProblemID: "two-sum",
		Detail: json.RawMessage(`{"prompt":"p","picked":"a\u0000b","answer":"x\ud83dy"}`),
	}
	if reason := normalizeAttempt(&attempt); reason != "" {
		t.Fatalf("normalizeAttempt = %q", reason)
	}
	for name, raw := range map[string]json.RawMessage{
		"attempt detail": attempt.Detail,
		"fsrs blob":      json.RawMessage(`{"due":"2026-11-20T00:00:00Z","note":"x\u0000y","t":"\ude00"}`),
	} {
		got := string(jsonbIn(raw))
		if strings.Contains(got, `\u0000`) || strings.Contains(got, `\ud83d`) || strings.Contains(got, `\ude00`) {
			t.Fatalf("%s still carries an escape jsonb refuses: %s", name, got)
		}
		if !json.Valid([]byte(got)) {
			t.Fatalf("%s is not valid JSON: %s", name, got)
		}
	}
	if got := string(jsonbIn(json.RawMessage(`{"b":1, "a":"plain"}`))); got != `{"b":1, "a":"plain"}` {
		t.Fatalf("a clean document must pass through untouched: %s", got)
	}
	if got := string(jsonbIn(nil)); got != "{}" {
		t.Fatalf("empty = %s", got)
	}
}

func TestStorableJSONBAgainstPostgres(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "jsonb storable test")
	repo := TestRepository(database.NewDB(pool))

	attempt := AttemptDTO{
		ID: "7a2b3c4d-5e6f-4a70-8b9c-0d1e2f3a4b5c", Kind: "recall", ProblemID: "two-sum",
		Detail: json.RawMessage(`{"prompt":"p","picked":"a\u0000b"}`),
	}
	_, _ = pool.Exec(ctx, `delete from learn.problem_attempts where id = $1`, attempt.ID)
	if reason := normalizeAttempt(&attempt); reason != "" {
		t.Fatalf("normalizeAttempt = %q", reason)
	}
	if conflicted, err := repo.InsertAttempts(ctx, owner, []AttemptDTO{attempt}); err != nil || len(conflicted) != 0 {
		t.Fatalf("InsertAttempts = %v, %v", conflicted, err)
	}
	var picked string
	if err := pool.QueryRow(ctx, `select detail->>'picked' from learn.problem_attempts where id = $1`, attempt.ID).Scan(&picked); err != nil || picked != "ab" {
		t.Fatalf("stored picked = %q, %v; want ab", picked, err)
	}

	card := ReviewCardDTO{
		ProblemID: "two-sum", Due: time.Now().UTC().Add(time.Hour), IntervalDays: 1, Reps: 1,
		Fsrs: json.RawMessage(`{"due":"2026-11-20T00:00:00Z","note":"x\u0000y","t":"\ud83d"}`),
	}
	if _, err := repo.UpsertReviews(ctx, owner, []ReviewCardDTO{card}); err != nil {
		t.Fatalf("UpsertReviews: %v", err)
	}
	var note string
	if err := pool.QueryRow(ctx, `select fsrs->>'note' from learn.review_schedule where profile_id = $1 and problem_id = 'two-sum'`, owner).Scan(&note); err != nil || note != "xy" {
		t.Fatalf("stored fsrs note = %q, %v; want xy", note, err)
	}
}

// Postgres text refuses NUL in operator text.
func TestAdminTextDropsNUL(t *testing.T) {
	problem := sceneCatalogProblem{ProblemID: "two-sum", Samples: []sceneSampleMetadata{{MotifIDs: []string{"pair"}}}}
	body, err := normalizeMemorySceneWrite(&sceneBookCache{}, problem, adminMemorySceneWriteRequest{
		Title: "Hash\x00 map", Trigger: "two\x00 numbers", Story: "A story long\x00 enough.",
		Reason: "fix\x00 typo", MotifIDs: []string{"pair"},
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	for name, got := range map[string]string{"title": body.Title, "trigger": body.Trigger, "story": body.Story, "reason": body.Reason} {
		if strings.ContainsRune(got, 0) {
			t.Fatalf("%s kept a NUL: %q", name, got)
		}
	}
	note := "needs\x00 art"
	rooms := []memoryRoomOverrideWrite{{StatusNote: &note}, {}}
	normalizeMemoryRoomWrites(rooms)
	if *rooms[0].StatusNote != "needs art" || rooms[1].StatusNote != nil {
		t.Fatalf("status notes = %q, %v", *rooms[0].StatusNote, rooms[1].StatusNote)
	}
}
