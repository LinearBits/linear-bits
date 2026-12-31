package games

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/ratelimit"
)

func postMatch(h *Handler, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/matches", strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.handleSubmitMatch(rec, req)
	return rec
}

func TestSubmitMatchRejectsAnonymousCallers(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{})

	rec := postMatch(h, `{"gameId": "duel", "mode": "duel", "participants": [
		{"profile_id": "victim", "placement": 1, "score": 999}
	]}`)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("want 401 for an unauthenticated submit, got %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 0 {
		t.Fatalf("anonymous submit reached the store: %s", store.submittedParticipants)
	}
}

func TestSubmitMatchRejectsNonParticipants(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "attacker"}})

	rec := postMatch(h, `{"gameId": "duel", "mode": "duel", "participants": [
		{"profile_id": "victim", "placement": 2, "score": 0}
	]}`)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("want 403 when the caller is absent from participants, got %d: %s",
			rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 0 {
		t.Fatalf("non-participant submit reached the store: %s", store.submittedParticipants)
	}
}

func TestSubmitMatchDetachesOtherPlayersFromTheirAccounts(t *testing.T) {
	store := arcadeStore()
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	rec := postMatch(h, `{"gameId": "number-duel", "mode": "duel", "participants": [
		{"profile_id": "me", "display_name": "Me", "placement": 1, "score": 10},
		{"profile_id": "victim", "display_name": "Them", "placement": 2, "score": 999}
	]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("want 200 for a participant submit, got %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 1 {
		t.Fatalf("want one submit, got %d", len(store.submittedParticipants))
	}
	var rows []matchParticipant
	if err := json.Unmarshal(store.submittedParticipants[0], &rows); err != nil {
		t.Fatalf("decode stored participants: %v", err)
	}
	if len(rows) != 2 {
		t.Fatalf("want both rows preserved, got %d", len(rows))
	}
	if rows[0].ProfileID == nil || *rows[0].ProfileID != "me" {
		t.Fatalf("caller row lost its profile: %+v", rows[0])
	}
	if rows[1].ProfileID != nil {
		t.Fatalf("opponent row still writes to %q", *rows[1].ProfileID)
	}
	if rows[1].DisplayName != "Them" {
		t.Fatalf("opponent display name was dropped: %+v", rows[1])
	}
}

// arcadeStore is a fake whose catalog holds a game id the real one seeds.
func arcadeStore() *fakeStore {
	return &fakeStore{games: map[string]map[string]any{"number-duel": {"id": "number-duel"}}}
}

// match builds a submit body for the caller "me" against the seeded game, with
// the given participant rows spliced in verbatim.
func match(participants ...string) string {
	return `{"gameId":"number-duel","mode":"duel","participants":[` + strings.Join(participants, ",") + `]}`
}

func me(extra string) string {
	return `{"profile_id":"me","display_name":"Me"` + extra + `}`
}

func them(extra string) string {
	return `{"display_name":"Them"` + extra + `}`
}

// expectRefused fails unless the submit was a 400 that never reached the store.
func expectRefused(t *testing.T, store *fakeStore, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body=%.160s", rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 0 {
		t.Fatalf("a refused result reached the store: %s", store.submittedParticipants)
	}
}

func expectAccepted(t *testing.T, store *fakeStore, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%.160s", rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 1 {
		t.Fatalf("store saw %d submits, want 1", len(store.submittedParticipants))
	}
}

// submit_match_result turns the reported placement into an Elo delta with no
// bound on it. One account posting placement -60000000 against a single
// opponent got a rating change of about +1.9 billion and the top of that
// game's board for good, so the handler holds the claim to the match it names.
func TestSubmitMatchRejectsPlacementsOutsideTheMatch(t *testing.T) {
	for _, tc := range []struct{ name, body string }{
		{"the reported overflow", match(me(`,"placement":-60000000`), them(`,"placement":2`))},
		{"zero", match(me(`,"placement":0`), them(`,"placement":2`))},
		{"past the last place", match(me(`,"placement":1`), them(`,"placement":3`))},
		{"far past the last place", match(me(`,"placement":1`), them(`,"placement":2147483647`))},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := arcadeStore()
			h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
			expectRefused(t, store, postMatch(h, tc.body))
		})
	}
}

func TestSubmitMatchAcceptsEveryPlacementAMatchCanProduce(t *testing.T) {
	for _, tc := range []struct{ name, body string }{
		{"win and loss", match(me(`,"placement":1`), them(`,"placement":2`))},
		{"tied for first", match(me(`,"placement":1`), them(`,"placement":1`))},
		{"unplaced rows keep the function's default", match(me(``), them(``))},
		{"last of four", match(me(`,"placement":4`), them(`,"placement":1`), them(`,"placement":2`), them(`,"placement":3`))},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := arcadeStore()
			h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
			expectAccepted(t, store, postMatch(h, tc.body))
		})
	}
	store := arcadeStore()
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	expectRefused(t, store, postMatch(h, match(me(`,"placement":1`))))
}

func TestSubmitMatchBoundsScoresParticipantsAndNames(t *testing.T) {
	tooMany := make([]string, 0, maxMatchParticipants+1)
	tooMany = append(tooMany, me(`,"placement":1`))
	for i := 0; i < maxMatchParticipants; i++ {
		tooMany = append(tooMany, them(fmt.Sprintf(`,"placement":%d`, i+2)))
	}
	longName := strings.Repeat("é", maxMatchNameRunes+1)

	refused := []struct{ name, body string }{
		{"score past int4", match(me(`,"score":3000000000`), them(`,"placement":2`))},
		{"score below int4", match(me(`,"score":-3000000000`), them(`,"placement":2`))},
		{"score over the bound", match(me(fmt.Sprintf(`,"score":%d`, maxMatchScore+1)), them(`,"placement":2`))},
		{"too many participants", match(tooMany...)},
		{"opponent name over the bound", match(me(`,"placement":1`), `{"display_name":"`+longName+`","placement":2}`)},
		{"caller name over the bound", match(`{"profile_id":"me","display_name":"` + longName + `","placement":1}`)},
	}
	for _, tc := range refused {
		t.Run(tc.name, func(t *testing.T) {
			store := arcadeStore()
			h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
			expectRefused(t, store, postMatch(h, tc.body))
		})
	}

	store := arcadeStore()
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	atLimit := match(
		me(fmt.Sprintf(`,"placement":1,"score":%d`, maxMatchScore)),
		`{"display_name":"`+strings.Repeat("é", maxMatchNameRunes)+`","placement":2,"score":-`+fmt.Sprint(maxMatchScore)+`}`,
	)
	expectAccepted(t, store, postMatch(h, atLimit))
}

func TestSubmitMatchOnlyCountsKnownGames(t *testing.T) {
	for _, tc := range []struct{ name, game string }{
		{"not in the catalog", "x"},
		{"empty", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := arcadeStore()
			h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
			body := `{"gameId":"` + tc.game + `","mode":"duel","participants":[` + me(`,"placement":1`) + `,` + them(`,"placement":2`) + `]}`
			expectRefused(t, store, postMatch(h, body))
		})
	}

	// An oversize id is refused before the catalog is asked about it.
	store := arcadeStore()
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	body := `{"gameId":"` + strings.Repeat("g", maxGameIDLen+1) + `","mode":"duel","participants":[` + me(`,"placement":1`) + `,` + them(`,"placement":2`) + `]}`
	expectRefused(t, store, postMatch(h, body))
	if store.gameLookups != 0 {
		t.Fatalf("catalog queried %d times for an oversize id", store.gameLookups)
	}
}

// metadata is stored as-is on the match row, and a request may be up to 2 MiB.
func TestSubmitMatchCapsMetadata(t *testing.T) {
	filler := func(total int) string {
		// {"k":"..."} is 8 bytes of structure around the filler.
		return `{"k":"` + strings.Repeat("a", total-8) + `"}`
	}
	post := func(meta string) (*fakeStore, *httptest.ResponseRecorder) {
		store := arcadeStore()
		h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
		body := `{"gameId":"number-duel","mode":"duel","metadata":` + meta + `,"participants":[` + me(`,"placement":1`) + `,` + them(`,"placement":2`) + `]}`
		return store, postMatch(h, body)
	}

	store, rec := post(filler(maxMatchMetadataBytes + 1))
	expectRefused(t, store, rec)
	store, rec = post(filler(1_900_000))
	expectRefused(t, store, rec)
	store, rec = post(filler(maxMatchMetadataBytes))
	expectAccepted(t, store, rec)
}

func TestSubmitMatchValidatesModeAndRoom(t *testing.T) {
	post := func(mode, room string) (*fakeStore, *httptest.ResponseRecorder) {
		store := arcadeStore()
		h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
		body := `{"gameId":"number-duel","mode":"` + mode + `","roomCode":"` + room + `","participants":[` + me(`,"placement":1`) + `,` + them(`,"placement":2`) + `]}`
		return store, postMatch(h, body)
	}
	for _, mode := range []string{"duel", "ffa", "tournament"} {
		store, rec := post(mode, "ABCD2345EFGH")
		expectAccepted(t, store, rec)
	}
	for _, tc := range []struct{ name, mode, room string }{
		{"a mode the table refuses", "battle-royale", "ABCD"},
		{"no mode", "", "ABCD"},
		{"a room code the hub cannot hold", "duel", strings.Repeat("A", maxRoomCodeLen+1)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store, rec := post(tc.mode, tc.room)
			expectRefused(t, store, rec)
		})
	}
}

func TestSubmitMatchIsRateLimitedPerProfile(t *testing.T) {
	store := arcadeStore()
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	body := `{"gameId": "number-duel", "mode": "duel", "participants": [
		{"profile_id": "me", "placement": 1, "score": 10},
		{"display_name": "Bot", "placement": 2}
	]}`
	for i := 0; i < matchSubmitsPerHour; i++ {
		if rec := postMatch(h, body); rec.Code != http.StatusOK {
			t.Fatalf("submit %d: status = %d: %s", i, rec.Code, rec.Body.String())
		}
	}
	if rec := postMatch(h, body); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("over budget: status = %d, want 429", rec.Code)
	}
	other := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "someone-else"}})
	other.matchLimit = h.matchLimit
	if rec := postMatch(other, `{"gameId": "number-duel", "mode": "duel", "participants": [
		{"profile_id": "someone-else", "placement": 1},
		{"display_name": "Bot", "placement": 2}
	]}`); rec.Code != http.StatusOK {
		t.Fatalf("another profile shares the budget: status = %d", rec.Code)
	}
}

// Every accepted result pays XP and moves rating and streaks, and the server
// can check only the caller's own row. The hourly bound alone let one account
// bank 1,440 wins a day; the daily cap holds it to matchResultsPerDay.
func TestSubmitMatchCapsRatedResultsPerDay(t *testing.T) {
	store := arcadeStore()
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	body := `{"gameId": "number-duel", "mode": "duel", "participants": [
		{"profile_id": "me", "placement": 1, "score": 10},
		{"display_name": "Bot", "placement": 2}
	]}`
	for i := 0; i < matchResultsPerDay; i++ {
		// A fresh hourly bucket stands in for the hours a day of play spans.
		h.matchLimit = ratelimit.NewKeyed(matchSubmitsPerHour, time.Hour)
		if rec := postMatch(h, body); rec.Code != http.StatusOK {
			t.Fatalf("result %d: status = %d: %s", i, rec.Code, rec.Body.String())
		}
	}
	h.matchLimit = ratelimit.NewKeyed(matchSubmitsPerHour, time.Hour)
	rec := postMatch(h, body)
	if rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), "daily") {
		t.Fatalf("result past the daily cap: status = %d body = %s", rec.Code, rec.Body.String())
	}
	if got := len(store.submittedParticipants); got != matchResultsPerDay {
		t.Fatalf("store recorded %d results, want %d", got, matchResultsPerDay)
	}
	// A refused submission does not spend the day's allowance.
	other := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "fresh"}})
	for i := 0; i < 3; i++ {
		if rec := postMatch(other, `{"gameId": "number-duel", "mode": "bogus", "participants": [
			{"profile_id": "fresh", "placement": 1},
			{"display_name": "Bot", "placement": 2}
		]}`); rec.Code != http.StatusBadRequest {
			t.Fatalf("invalid mode: status = %d", rec.Code)
		}
	}
	if other.dailyResults.Len() != 0 {
		t.Fatal("an invalid submission spent the daily allowance")
	}
}

// A deactivated catalog game keeps its history but takes no new rated result,
// and GET /api/games/{id} says it is gone rather than serving it as playable.
func TestRetiredGameTakesNoResultsAndIsGone(t *testing.T) {
	store := &fakeStore{games: map[string]map[string]any{"number-duel": {"id": "number-duel", "active": false}}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	expectRefused(t, store, postMatch(h, match(me(`,"placement":1`), them(`,"placement":2`))))

	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/games/number-duel", nil))
	if rec.Code != http.StatusGone {
		t.Fatalf("GET retired game status = %d, want 410", rec.Code)
	}
}

// The per-process bucket is per replica, so the daily ceiling is read from the
// results already recorded: a fresh replica must not grant a new day's worth.
func TestSubmitMatchHonoursTheRecordedDailyCeiling(t *testing.T) {
	store := arcadeStore()
	store.recentResults = matchResultsPerDay
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	rec := postMatch(h, match(me(`,"placement":1`), them(`,"placement":2`)))
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429; body=%.160s", rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 0 {
		t.Fatal("a result past the shared daily ceiling reached the store")
	}
}

type atomicBudgetMatchStore struct {
	*fakeStore
	limitErr error
}

func (s *atomicBudgetMatchStore) SubmitMatchResultWithinDailyLimit(
	_ context.Context,
	_, _, _, _ string,
	participants, _ json.RawMessage,
	_ int,
) (json.RawMessage, error) {
	if s.limitErr != nil {
		return nil, s.limitErr
	}
	s.submittedParticipants = append(s.submittedParticipants, participants)
	return json.RawMessage(`{"ok":true}`), nil
}

func TestSubmitMatchAndAddFriendSerializeDailyBudgets(t *testing.T) {
	base := arcadeStore()
	base.recentResults = matchResultsPerDay - 1 // pre-check sees 99 < 100
	store := &atomicBudgetMatchStore{fakeStore: base, limitErr: ErrDailyMatchLimit}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	rec := postMatch(h, match(me(`,"placement":1`), them(`,"placement":2`)))
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "3600" {
		t.Fatalf("status=%d retry-after=%q body=%s, want 429 with Retry-After=3600",
			rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
	}
	if len(base.submittedParticipants) != 0 {
		t.Fatal("atomic daily cap refusal still recorded a match")
	}

	rawRepo, err := os.ReadFile("repository.go")
	if err != nil {
		t.Fatal(err)
	}
	rawSocial, err := os.ReadFile("repository_social.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(rawRepo) + "\n" + string(rawSocial)
	for _, needle := range []string{
		`games-match-budget:`,
		`games-friend-budget:`,
		`qtx.CountRecentMatchResults(ctx, uid)`,
		`qtx.CountRecentFriendRequests(ctx, uid)`,
	} {
		if !strings.Contains(src, needle) {
			t.Errorf("games/repository.go missing transactional budget guard %q", needle)
		}
	}
}
