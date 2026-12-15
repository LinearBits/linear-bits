package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Integration test for server-side learner state — skipped unless DATABASE_URL is set.
func TestLearningProgressFlow(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	// The real server wraps /api/ in the SCS session middleware; sessions panic
	// without it (transport/http/server.go).
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	client, profileID := newSignedInClient(t, ts.URL,
		fmt.Sprintf("learner-%d@example.com", time.Now().UnixNano()), "Learner")
	// Saving learning to the account is Pro (migration
	// 20261122070000_saved_learning_requires_pro); Free keeps it in the browser,
	// but an account can always read back what it already saved.
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/progress", client, ""); r.status != http.StatusOK {
		t.Fatalf("free progress read status: %d (want 200)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodPut, "/api/progress", client,
		`{"problems":[{"problemId":"two-sum-sorted","attempts":1,"correct":1}]}`); r.status != http.StatusPaymentRequired {
		t.Fatalf("free progress put status: %d (want 402)", r.status)
	}
	setProfilePro(t, svc, profileID)

	// --- progress: soft-latch per sync push, then SQL monotonic merge ---
	first := doJSON(t, ts.URL, http.MethodPut, "/api/progress", client,
		`{"problems":[{"problemId":"two-sum-sorted","attempts":3,"correct":2,"streak":1,"bestStreak":2,"mastered":false,"lastAttemptAt":"2026-01-01T00:00:00Z"}]}`)
	if first.status != http.StatusOK {
		t.Fatalf("progress put#1 status: %d", first.status)
	}
	second := doJSON(t, ts.URL, http.MethodPut, "/api/progress", client,
		`{"problems":[{"problemId":"two-sum-sorted","attempts":2,"correct":1,"streak":5,"bestStreak":1,"mastered":true,"lastAttemptAt":"2026-02-01T00:00:00Z"}]}`)
	if second.status != http.StatusOK {
		t.Fatalf("progress put#2 status: %d", second.status)
	}

	get := doJSON(t, ts.URL, http.MethodGet, "/api/progress", client, "")
	row := firstProblem(t, get.body, "two-sum-sorted")
	assertNum(t, row, "attempts", 2)   // latched 3→1 then 2→2; SQL greatest(1,2)
	assertNum(t, row, "correct", 1)    // latched 2→1 then 1; SQL greatest(1,1)
	assertNum(t, row, "bestStreak", 1) // latched 2→1 then 1; SQL greatest(1,1)
	assertNum(t, row, "streak", 2)     // latched 5→2; later lastAttemptAt wins streak=2
	if row["mastered"] != false {
		t.Fatalf("client-supplied mastered must be stripped, got %v", row["mastered"])
	}

	// --- reviews: bounded rep increments + higher-reps merge + due ordering ---
	putReviews(t, ts.URL, client,
		`{"cards":[{"problemId":"two-sum-sorted","due":"2020-01-01T00:00:00Z","intervalDays":1,"reps":1,"fsrs":{"reps":1}}]}`)
	putReviews(t, ts.URL, client,
		`{"cards":[{"problemId":"two-sum-sorted","due":"2025-01-01T00:00:00Z","intervalDays":5,"reps":2,"fsrs":{"reps":2}}]}`)
	putReviews(t, ts.URL, client,
		`{"cards":[{"problemId":"two-sum-sorted","due":"2035-01-01T00:00:00Z","intervalDays":9,"reps":3,"fsrs":{"reps":3}}]}`)
	putReviews(t, ts.URL, client,
		`{"cards":[{"problemId":"binary-search","due":"2019-01-01T00:00:00Z","intervalDays":2,"reps":1,"fsrs":{}}]}`)

	// higher reps (3) wins → due promoted to the 2035 card.
	allReviews := doJSON(t, ts.URL, http.MethodGet, "/api/reviews", client, "")
	twoSumCard := firstProblem(t, allReviews.body, "two-sum-sorted")
	assertNum(t, twoSumCard, "reps", 3)
	if due, _ := twoSumCard["due"].(string); !strings.HasPrefix(due, "2035") {
		t.Fatalf("two-sum due should be the higher-reps card (2035), got %v", twoSumCard["due"])
	}

	// The due queue holds only the overdue card.
	due := doJSON(t, ts.URL, http.MethodGet, "/api/reviews/due", client, "")
	cards := cardList(t, due.body)
	if len(cards) != 1 || cards[0]["problemId"] != "binary-search" {
		t.Fatalf("due-queue should contain the accessible overdue card, got %v", cards)
	}

	// --- attempts + mistakes ---
	// problem_attempts.id is a global primary key and the idempotency guard only
	// accepts a replay from the same owner, so a fixed id here would 409 on every
	// run after the first against a database that is not recreated.
	attemptID := fmt.Sprintf("00000000-0000-4000-8000-%012d", time.Now().UnixNano()%1_000_000_000_000)
	att := doJSON(t, ts.URL, http.MethodPost, "/api/progress/attempts", client,
		fmt.Sprintf(`{"attempts":[{"id":%q,"problemId":"two-sum-sorted","kind":"quiz","correct":false,"detail":{"picked":"O(n^2)"}}]}`, attemptID))
	if att.status != http.StatusOK {
		t.Fatalf("attempts status: %d", att.status)
	}
	// idempotent replay — same id, no error, no duplicate.
	doJSON(t, ts.URL, http.MethodPost, "/api/progress/attempts", client,
		fmt.Sprintf(`{"attempts":[{"id":%q,"problemId":"two-sum-sorted","kind":"quiz","correct":false}]}`, attemptID))
	mistakes := doJSON(t, ts.URL, http.MethodGet, "/api/progress/mistakes", client, "")
	if ms, ok := mistakes.body["mistakes"].([]any); !ok || len(ms) != 1 {
		t.Fatalf("expected exactly 1 mistake after idempotent replay, got %v", mistakes.body["mistakes"])
	}

	// --- notes round-trip ---
	putNotes := doJSON(t, ts.URL, http.MethodPut, "/api/notes", client,
		`{"notes":[{"itemId":"binary-search","kind":"note","body":"use a hash map","updatedAt":"2026-03-01T00:00:00Z"}]}`)
	if putNotes.status != http.StatusOK {
		t.Fatalf("notes put status: %d", putNotes.status)
	}
	gotNotes := doJSON(t, ts.URL, http.MethodGet, "/api/notes", client, "")
	if ns, ok := gotNotes.body["notes"].([]any); !ok || len(ns) != 1 {
		t.Fatalf("expected 1 note, got %v", gotNotes.body["notes"])
	}

	// --- code drafts: LWW merge by updatedAt across two pushes ---
	putDrafts := doJSON(t, ts.URL, http.MethodPut, "/api/drafts", client,
		`{"drafts":[{"itemId":"binary-search","language":"go","code":"func binarySearch() {}","updatedAt":"2026-03-01T00:00:00Z"}]}`)
	if putDrafts.status != http.StatusOK {
		t.Fatalf("drafts put status: %d", putDrafts.status)
	}
	// Older push for the same (item, language) must not clobber the newer code.
	staleDrafts := doJSON(t, ts.URL, http.MethodPut, "/api/drafts", client,
		`{"drafts":[{"itemId":"binary-search","language":"go","code":"stale","updatedAt":"2026-02-01T00:00:00Z"},`+
			`{"itemId":"binary-search","language":"python","code":"def binary_search(): pass","updatedAt":"2026-02-15T00:00:00Z"}]}`)
	if staleDrafts.status != http.StatusOK {
		t.Fatalf("drafts put#2 status: %d", staleDrafts.status)
	}
	gotDrafts := doJSON(t, ts.URL, http.MethodGet, "/api/drafts", client, "")
	ds, ok := gotDrafts.body["drafts"].([]any)
	if !ok || len(ds) != 2 {
		t.Fatalf("expected 2 drafts, got %v", gotDrafts.body["drafts"])
	}
	for _, raw := range ds {
		d, _ := raw.(map[string]any)
		if d["itemId"] == "binary-search" && d["language"] == "go" && d["code"] != "func binarySearch() {}" {
			t.Fatalf("stale draft push must not win, got %v", d["code"])
		}
	}

	// --- problem memory cards: owner-scoped personal + scene persistence ---
	putMemory := doJSON(t, ts.URL, http.MethodPut, "/api/problem-memory-cards", client,
		`{"cards":[{
			"problemId":"two-sum-sorted",
			"personal":{
				"title":"Back shelf rule",
				"body":"Compare both tails and fill from right to left.",
				"updatedAt":"2026-03-02T00:00:00Z"
			},
			"scene":{
				"version":1,
				"title":"Hungry tail checker",
				"note":"The dog takes the larger burger, then moves left.",
				"background":"dots",
				"templateId":"hungry-dog",
				"shapes":[
					{"id":"dog","kind":"dog","x":220,"y":190,"scale":1.85,"rotation":0,"color":"amber"},
					{"id":"burger","kind":"burger","x":430,"y":190,"scale":1.35,"rotation":0,"color":"rose"}
				],
				"updatedAt":"2026-03-02T00:01:00Z"
			}
		}]}`)
	if putMemory.status != http.StatusOK {
		t.Fatalf("problem memory cards put status: %d body=%v", putMemory.status, putMemory.body)
	}
	gotMemory := doJSON(t, ts.URL, http.MethodGet, "/api/problem-memory-cards", client, "")
	memoryCard := firstMemoryCard(t, gotMemory.body, "two-sum-sorted")
	personal, _ := memoryCard["personal"].(map[string]any)
	if personal["title"] != "Back shelf rule" {
		t.Fatalf("personal memory card did not persist: %v", personal)
	}
	scene, _ := memoryCard["scene"].(map[string]any)
	if scene["note"] != "The dog takes the larger burger, then moves left." {
		t.Fatalf("scene memory card did not persist: %v", scene)
	}

	otherLearner, otherID := newSignedInClient(t, ts.URL,
		fmt.Sprintf("other-learner-%d@example.com", time.Now().UnixNano()), "Other Learner")
	setProfilePro(t, svc, otherID)
	otherMemory := doJSON(
		t,
		ts.URL,
		http.MethodGet,
		"/api/problem-memory-cards",
		otherLearner,
		"",
	)
	if cards, ok := otherMemory.body["cards"].([]any); !ok || len(cards) != 0 {
		t.Fatalf("memory cards leaked across users: %v", otherMemory.body["cards"])
	}

	// --- memory room choices: the learner's default room, per item ---
	putRooms := doJSON(t, ts.URL, http.MethodPut, "/api/memory-room-choices", client,
		`{"choices":[
			{"itemId":"two-sum-sorted","roomId":"problem-lighthouse","chosenAt":"2026-03-02T00:00:00Z"},
			{"itemId":"pattern-two-pointers","roomId":"two-pointers","chosenAt":"2026-03-02T00:00:00Z"}
		]}`)
	if putRooms.status != http.StatusOK {
		t.Fatalf("memory room choices put status: %d body=%v", putRooms.status, putRooms.body)
	}
	// A stale device replaying an older pick must not undo a newer one.
	if r := doJSON(t, ts.URL, http.MethodPut, "/api/memory-room-choices", client,
		`{"choices":[{"itemId":"two-sum-sorted","roomId":"problem","chosenAt":"2026-03-01T00:00:00Z"}]}`,
	); r.status != http.StatusOK {
		t.Fatalf("stale memory room push status: %d", r.status)
	}
	gotRooms := doJSON(t, ts.URL, http.MethodGet, "/api/memory-room-choices", client, "")
	if room := memoryRoomChoice(t, gotRooms.body, "two-sum-sorted"); room != "problem-lighthouse" {
		t.Fatalf("two-sum-sorted room = %q, want the newest pick", room)
	}
	if room := memoryRoomChoice(t, gotRooms.body, "pattern-two-pointers"); room != "two-pointers" {
		t.Fatalf("pattern-two-pointers room = %q", room)
	}
	otherRooms := doJSON(t, ts.URL, http.MethodGet, "/api/memory-room-choices", otherLearner, "")
	if choices, ok := otherRooms.body["choices"].([]any); !ok || len(choices) != 0 {
		t.Fatalf("memory room choices leaked across users: %v", otherRooms.body["choices"])
	}

	// --- the full-set bookmarks replace is retired: it wiped other devices' bookmarks ---
	if retired := doJSON(t, ts.URL, http.MethodPut, "/api/bookmarks", client, `{"itemIds":["binary-search"]}`); retired.status != http.StatusGone {
		t.Fatalf("PUT /api/bookmarks should answer 410, got %d", retired.status)
	}

	// --- learner problem tags full-set replace + owner isolation ---
	tagged := doJSON(t, ts.URL, http.MethodPut, "/api/problem-tags", client,
		`{"items":[{"itemId":"binary-search","tags":[" Tricky ","#Revisit"]}]}`)
	items, ok := tagged.body["items"].([]any)
	if !ok || len(items) != 1 {
		t.Fatalf("problem tags put = %v", tagged.body)
	}
	tagRow, _ := items[0].(map[string]any)
	tagValues, _ := tagRow["tags"].([]any)
	if tagRow["itemId"] != "binary-search" || len(tagValues) != 2 || tagValues[0] != "tricky" || tagValues[1] != "revisit" {
		t.Fatalf("problem tags were not normalized: %v", tagRow)
	}
	replacedTags := doJSON(t, ts.URL, http.MethodPut, "/api/problem-tags", client,
		`{"items":[{"itemId":"binary-search","tags":["revisit"]}]}`)
	items, ok = replacedTags.body["items"].([]any)
	if !ok || len(items) != 1 {
		t.Fatalf("problem tags replace = %v", replacedTags.body)
	}
	tagRow, _ = items[0].(map[string]any)
	tagValues, _ = tagRow["tags"].([]any)
	if len(tagValues) != 1 || tagValues[0] != "revisit" {
		t.Fatalf("problem tags replace did not remove tricky: %v", replacedTags.body)
	}
	otherTags := doJSON(t, ts.URL, http.MethodGet, "/api/problem-tags", otherLearner, "")
	if items, ok := otherTags.body["items"].([]any); !ok || len(items) != 0 {
		t.Fatalf("problem tags leaked across users: %v", otherTags.body["items"])
	}

	// --- enrollments upsert (progress/completion are server-owned on sync) ---
	enr := doJSON(t, ts.URL, http.MethodPut, "/api/enrollments", client,
		`{"enrollments":[{"courseId":"graphs","lastItemId":"binary-search","progress":0.5}]}`)
	if enr.status != http.StatusOK {
		t.Fatalf("enrollments put status: %d", enr.status)
	}
	gotEnr := doJSON(t, ts.URL, http.MethodGet, "/api/enrollments", client, "")
	erow := firstCourse(t, gotEnr.body, "graphs")
	if p, _ := erow["progress"].(float64); p != 0 {
		t.Fatalf("client-supplied enrollment progress must be stripped, got %v", erow["progress"])
	}
	if erow["lastItemId"] != "binary-search" {
		t.Fatalf("enrollment lastItemId = %v (want binary-search)", erow["lastItemId"])
	}

	// --- auth guards ---
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/progress", nil, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("unauth progress: %d (want 401)", r.status)
	}
	guest := newGuestClient(t, ts.URL)
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/progress", guest, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("anonymous progress: %d (want 401)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/problem-memory-cards", guest, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("anonymous memory cards: %d (want 401)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/memory-room-choices", guest, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("anonymous memory room choices: %d (want 401)", r.status)
	}
}

// memoryRoomChoice returns the room a learner picked for one item.
func memoryRoomChoice(t *testing.T, body map[string]any, itemID string) string {
	t.Helper()
	choices, ok := body["choices"].([]any)
	if !ok {
		t.Fatalf("memory room choices payload: %v", body)
	}
	for _, raw := range choices {
		choice, _ := raw.(map[string]any)
		if choice["itemId"] == itemID {
			room, _ := choice["roomId"].(string)
			return room
		}
	}
	t.Fatalf("no memory room choice for %q in %v", itemID, choices)
	return ""
}

/* ------------------------------------------------------------- helpers */

func putReviews(t *testing.T, base string, client *http.Client, body string) {
	t.Helper()
	if r := doJSON(t, base, http.MethodPut, "/api/reviews", client, body); r.status != http.StatusOK {
		t.Fatalf("reviews put status: %d", r.status)
	}
}

func firstProblem(t *testing.T, body map[string]any, id string) map[string]any {
	t.Helper()
	key := "problems"
	if _, ok := body["cards"]; ok {
		key = "cards"
	}
	list, _ := body[key].([]any)
	for _, raw := range list {
		row, _ := raw.(map[string]any)
		if row["problemId"] == id {
			return row
		}
	}
	t.Fatalf("no %q row for problemId %q in %v", key, id, body)
	return nil
}

func firstCourse(t *testing.T, body map[string]any, id string) map[string]any {
	t.Helper()
	list, _ := body["enrollments"].([]any)
	for _, raw := range list {
		row, _ := raw.(map[string]any)
		if row["courseId"] == id {
			return row
		}
	}
	t.Fatalf("no enrollment for courseId %q in %v", id, body)
	return nil
}

func firstMemoryCard(t *testing.T, body map[string]any, id string) map[string]any {
	t.Helper()
	list, _ := body["cards"].([]any)
	for _, raw := range list {
		row, _ := raw.(map[string]any)
		if row["problemId"] == id {
			return row
		}
	}
	t.Fatalf("no memory card for problemId %q in %v", id, body)
	return nil
}

func cardList(t *testing.T, body map[string]any) []map[string]any {
	t.Helper()
	list, _ := body["cards"].([]any)
	out := make([]map[string]any, 0, len(list))
	for _, raw := range list {
		row, _ := raw.(map[string]any)
		out = append(out, row)
	}
	return out
}

func assertNum(t *testing.T, row map[string]any, field string, want float64) {
	t.Helper()
	got, _ := row[field].(float64)
	if got != want {
		t.Fatalf("%s = %v, want %v", field, row[field], want)
	}
}
