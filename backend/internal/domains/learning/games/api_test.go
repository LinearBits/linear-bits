package games

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	// This ensures the Handler struct implements the Register method and doesn't panic
	h := &Handler{}
	h.Register(mux)
}

type fakeAuth struct {
	profile *identitykit.Profile
	code    int
	msg     string
}

func (f fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return f.profile, f.code, f.msg
}

type dailyScoreCall struct {
	profileID string
	date      string
	score     int
}

type fakeStore struct {
	rooms                 map[string]map[string]any
	upserted              map[string]any
	upsertErr             error
	touched               string
	addFriend             struct{ profileID, friendID, status string }
	addCalls              int
	missingFriends        map[string]bool
	submittedParticipants []json.RawMessage
	submittedMetadata     []json.RawMessage
	// recentResults is what RecentMatchResults reports: results already
	// recorded for the caller today, on any replica.
	recentResults int

	stats     []map[string]any
	evidence  AchievementEvidence
	unlocked  []string
	unlockLog []string

	pendingFriends map[string]string // requester -> addressee
	accepted       []string
	declined       []string

	challenges   map[string]map[string]any
	createdDates []string
	attempts     map[string]*DailyAttempt
	startedNonce []string
	dailyScores  []dailyScoreCall
	// standing is the leaderboard score per profile|date: the first play's.
	standing map[string]int

	recentSince time.Time

	// games is the catalog GetGame answers from; gameLookups counts the calls.
	games       map[string]map[string]any
	gameLookups int

	dojoResets []string
}

func (s *fakeStore) GameStats(context.Context, string) ([]map[string]any, error) {
	return s.stats, nil
}
func (s *fakeStore) MatchHistory(context.Context, string, int) ([]map[string]any, error) {
	return nil, nil
}
func (s *fakeStore) RecentMatchResults(context.Context, string) (int, error) {
	return s.recentResults, nil
}
func (s *fakeStore) SubmitMatchResult(
	_ context.Context,
	_, _, _ string,
	participants json.RawMessage,
	metadata json.RawMessage,
) (json.RawMessage, error) {
	s.submittedParticipants = append(s.submittedParticipants, participants)
	s.submittedMetadata = append(s.submittedMetadata, metadata)
	return nil, nil
}
func (s *fakeStore) LeaderboardGame(context.Context, string, int) ([]map[string]any, error) {
	return nil, nil
}
func (s *fakeStore) LeaderboardGlobal(context.Context, int) ([]map[string]any, error) {
	return nil, nil
}
func (s *fakeStore) LeaderboardRecent(
	_ context.Context, since time.Time, _ *string, _ int,
) ([]map[string]any, error) {
	s.recentSince = since
	return nil, nil
}
func (s *fakeStore) ListAchievements(context.Context) ([]map[string]any, error) {
	return nil, nil
}
func (s *fakeStore) UnlockedAchievementIDs(context.Context, string) ([]string, error) {
	return s.unlocked, nil
}
func (s *fakeStore) UnlockAchievement(_ context.Context, _, achID string) error {
	s.unlockLog = append(s.unlockLog, achID)
	return nil
}
func (s *fakeStore) AchievementEvidence(context.Context, string) (AchievementEvidence, error) {
	return s.evidence, nil
}
func (s *fakeStore) UpsertRoom(_ context.Context, row map[string]any) (map[string]any, error) {
	if s.upsertErr != nil {
		return nil, s.upsertErr
	}
	s.upserted = row
	code, _ := row["code"].(string)
	if s.rooms == nil {
		s.rooms = map[string]map[string]any{}
	}
	cp := map[string]any{}
	for k, v := range row {
		cp[k] = v
	}
	s.rooms[code] = cp
	return cp, nil
}
func (s *fakeStore) GetRoom(_ context.Context, code string) (map[string]any, error) {
	if s.rooms == nil {
		return nil, nil
	}
	return s.rooms[code], nil
}
func (s *fakeStore) ListPublicRooms(context.Context, int) ([]map[string]any, error) {
	return nil, nil
}
func (s *fakeStore) TouchRoom(_ context.Context, code string) error {
	s.touched = code
	return nil
}
func (s *fakeStore) ListFriends(context.Context, string) ([]map[string]any, error) {
	return nil, nil
}
func (s *fakeStore) AddFriend(_ context.Context, profileID, friendID, status string) error {
	if s.missingFriends[friendID] {
		return ErrFriendNotFound
	}
	s.addCalls++
	s.addFriend.profileID = profileID
	s.addFriend.friendID = friendID
	s.addFriend.status = status
	return nil
}
func (s *fakeStore) AcceptFriend(ctx context.Context, profileID, requesterID string) (bool, error) {
	if s.pendingFriends[requesterID] == "" {
		return false, nil
	}
	delete(s.pendingFriends, requesterID)
	s.accepted = append(s.accepted, requesterID)
	return true, s.AddFriend(ctx, profileID, requesterID, "accepted")
}
func (s *fakeStore) DeclineFriend(_ context.Context, _, requesterID string) (bool, error) {
	if s.pendingFriends[requesterID] == "" {
		return false, nil
	}
	delete(s.pendingFriends, requesterID)
	s.declined = append(s.declined, requesterID)
	return true, nil
}
func (s *fakeStore) GetOrCreateDailyChallenge(_ context.Context, date string) (map[string]any, error) {
	if s.challenges == nil {
		s.challenges = map[string]map[string]any{}
	}
	if row, ok := s.challenges[date]; ok {
		return row, nil
	}
	row := map[string]any{"challenge_date": date, "game_id": "number-duel", "seed": "seed-" + date}
	s.challenges[date] = row
	s.createdDates = append(s.createdDates, date)
	return row, nil
}
func (s *fakeStore) GetDailyChallenge(_ context.Context, date string) (map[string]any, error) {
	return s.challenges[date], nil
}
func (s *fakeStore) StartDailyAttempt(_ context.Context, profileID, date, nonce string) error {
	if s.attempts == nil {
		s.attempts = map[string]*DailyAttempt{}
	}
	s.attempts[nonce] = &DailyAttempt{ProfileID: profileID, Date: date}
	s.startedNonce = append(s.startedNonce, nonce)
	return nil
}
func (s *fakeStore) OpenDailyAttempt(_ context.Context, profileID, date string) (string, error) {
	for i := len(s.startedNonce) - 1; i >= 0; i-- {
		if a := s.attempts[s.startedNonce[i]]; a != nil && a.ProfileID == profileID && a.Date == date && !a.Consumed {
			return s.startedNonce[i], nil
		}
	}
	return "", nil
}
func (s *fakeStore) DailyAttemptByNonce(_ context.Context, nonce string) (*DailyAttempt, error) {
	return s.attempts[nonce], nil
}
func (s *fakeStore) DailyScore(_ context.Context, profileID, date string) (int, bool, error) {
	score, ok := s.standing[profileID+"|"+date]
	return score, ok, nil
}
func (s *fakeStore) ScoreDailyAttempt(_ context.Context, nonce, profileID, date string, score int) (DailyScoreResult, error) {
	attempt := s.attempts[nonce]
	if attempt == nil || attempt.Consumed {
		return DailyScoreResult{}, nil
	}
	attempt.Consumed = true
	s.dailyScores = append(s.dailyScores, dailyScoreCall{profileID: profileID, date: date, score: score})
	if s.standing == nil {
		s.standing = map[string]int{}
	}
	key := profileID + "|" + date
	if standing, ok := s.standing[key]; ok {
		return DailyScoreResult{Scored: true, Standing: standing}, nil
	}
	s.standing[key] = score
	return DailyScoreResult{Scored: true, Counted: true, Standing: score}, nil
}
func (s *fakeStore) ListGames(context.Context) ([]map[string]any, error) { return nil, nil }
func (s *fakeStore) GetGame(_ context.Context, id string) (map[string]any, error) {
	s.gameLookups++
	return s.games[id], nil
}
func (s *fakeStore) ResetDojoProgress(_ context.Context, profileID string) (int64, error) {
	s.dojoResets = append(s.dojoResets, profileID)
	return 3, nil
}

// A local-only Dojo reset came back on the next sync: the server keeps each
// game's completion total and only ever raises it. The reset clears the
// caller's own rows, and only a signed-in caller's.
func TestResetDojoProgressClearsOnlyTheCallersRows(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	rec := serveGames(t, h, http.MethodDelete, "/api/dojo/progress", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body.String())
	}
	if len(store.dojoResets) != 1 || store.dojoResets[0] != "me" {
		t.Fatalf("resets = %v, want [me]", store.dojoResets)
	}
	var body struct{ Cleared int64 }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.Cleared != 3 {
		t.Fatalf("body = %s (%v)", rec.Body.String(), err)
	}

	for name, auth := range map[string]fakeAuth{
		"signed out": {code: http.StatusUnauthorized, msg: "unauthorized"},
		"guest":      {profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}},
	} {
		store := &fakeStore{}
		rec := serveGames(t, NewHandler(store, auth), http.MethodDelete, "/api/dojo/progress", "")
		if rec.Code != http.StatusUnauthorized || len(store.dojoResets) != 0 {
			t.Fatalf("%s: status = %d, resets = %v", name, rec.Code, store.dojoResets)
		}
	}
}

func serveGames(t *testing.T, h *Handler, method, target, body string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestUpsertRoom_ForcesHostAndRejectsOverwrite(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	other := "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{rooms: map[string]map[string]any{
		"TAKEN": {"code": "TAKEN", "host_profile_id": other},
	}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})

	// Cannot overwrite someone else's room.
	rec := serveGames(t, h, "PUT", "/api/rooms/TAKEN", `{"title":"hijack","host_profile_id":"`+me+`"}`)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("overwrite: status = %d, want 403", rec.Code)
	}

	// Create new room: host forced to session, client host ignored.
	rec = serveGames(t, h, "PUT", "/api/rooms/NEW1", `{"title":"mine","host_profile_id":"`+other+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("create: status = %d, body=%s", rec.Code, rec.Body.String())
	}
	if store.upserted["host_profile_id"] != me {
		t.Fatalf("host_profile_id = %v, want session id", store.upserted["host_profile_id"])
	}

	// Host can update own room.
	store.rooms["OWN"] = map[string]any{"code": "OWN", "host_profile_id": me}
	rec = serveGames(t, h, "PUT", "/api/rooms/OWN", `{"title":"updated"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("host update: status = %d", rec.Code)
	}
}

// The host check above reads before it writes; a claim that lands in between
// is refused by the conditional upsert, and that must still surface as 403.
func TestUpsertRoom_ConcurrentClaimIsForbidden(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	store := &fakeStore{upsertErr: ErrRoomNotHost}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
	rec := serveGames(t, h, "PUT", "/api/rooms/RACE0001", `{"title":"mine"}`)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
}

func TestUpsertRoom_RejectsAnonymous(t *testing.T) {
	h := NewHandler(&fakeStore{}, fakeAuth{profile: &identitykit.Profile{ID: "a", IsAnonymous: true}})
	rec := serveGames(t, h, "PUT", "/api/rooms/X", `{"title":"x"}`)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

// learn.rooms has no length checks and GET /api/rooms/public hands the 20 most
// recent public rows to anyone without signing in. Any free account could store a
// title just under the 2 MiB body cap, so 20 rooms made every lobby view ~38 MB.
func TestUpsertRoom_RejectsOversizeFields(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	cases := []struct {
		name, code, body string
	}{
		{"title near the body cap", "SPAM00000001",
			`{"title":"` + strings.Repeat("A", 1_900_000) + `","is_public":true,"game_id":"g","mode":"duel","capacity":2}`},
		{"title one rune over", "SPAM00000002", `{"title":"` + strings.Repeat("é", maxRoomTitleRunes+1) + `"}`},
		{"game id over", "SPAM00000003", `{"game_id":"` + strings.Repeat("g", maxGameIDLen+1) + `"}`},
		{"code over", strings.Repeat("A", maxRoomCodeLen+1), `{"title":"ok"}`},
		// The table's check constraints used to turn these into a 500.
		{"unknown mode", "SPAM00000004", `{"mode":"battle-royale"}`},
		{"capacity over", "SPAM00000005", `{"capacity":9}`},
		{"capacity under", "SPAM00000006", `{"capacity":1}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &fakeStore{}
			h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
			rec := serveGames(t, h, "PUT", "/api/rooms/"+tc.code, tc.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400; body=%.120s", rec.Code, rec.Body.String())
			}
			if store.upserted != nil || len(store.rooms) != 0 {
				t.Fatal("an oversize room reached the store")
			}
		})
	}
}

// The bounds sit above anything the lobby produces: they are exact limits, not
// a tightening of ordinary use.
func TestUpsertRoom_AcceptsFieldsAtTheLimit(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
	body := `{"title":"` + strings.Repeat("é", maxRoomTitleRunes) +
		`","game_id":"` + strings.Repeat("g", maxGameIDLen) + `","is_public":true}`
	rec := serveGames(t, h, "PUT", "/api/rooms/"+strings.Repeat("A", maxRoomCodeLen), body)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%.120s", rec.Code, rec.Body.String())
	}
	if got, _ := store.upserted["title"].(string); len([]rune(got)) != maxRoomTitleRunes {
		t.Fatalf("title was altered: %d runes", len([]rune(got)))
	}
}

func TestRoomTouch_HostOnly(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	other := "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{rooms: map[string]map[string]any{
		"R1": {"code": "R1", "host_profile_id": other},
		"R2": {"code": "R2", "host_profile_id": me},
	}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})

	if rec := serveGames(t, h, "POST", "/api/rooms/R1/touch", ""); rec.Code != http.StatusForbidden {
		t.Fatalf("non-host touch: status = %d, want 403", rec.Code)
	}
	if store.touched != "" {
		t.Fatal("non-host must not touch")
	}
	if rec := serveGames(t, h, "POST", "/api/rooms/R2/touch", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("host touch: status = %d, want 204", rec.Code)
	}
	if store.touched != "R2" {
		t.Fatalf("touched = %q, want R2", store.touched)
	}
	if rec := serveGames(t, h, "POST", "/api/rooms/MISSING/touch", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("missing room: status = %d, want 404", rec.Code)
	}
}

func TestGetRoomOmitsHostProfileID(t *testing.T) {
	host := "11111111-1111-4111-8111-111111111111"
	store := &fakeStore{rooms: map[string]map[string]any{
		"ABCD12": {"code": "ABCD12", "title": "lobby", "host_profile_id": host},
	}}
	h := NewHandler(store, fakeAuth{})
	rec := serveGames(t, h, "GET", "/api/rooms/ABCD12", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if _, leaked := body["host_profile_id"]; leaked {
		t.Fatalf("unauthenticated GET leaked host_profile_id: %v", body)
	}
	if body["title"] != "lobby" {
		t.Fatalf("title = %v", body["title"])
	}
}

func TestAddFriend_RejectsInvalidUUID(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	h := NewHandler(&fakeStore{}, fakeAuth{profile: &identitykit.Profile{ID: me}})
	rec := serveGames(t, h, "POST", "/api/friends", `{"friend_profile_id":"not-a-uuid"}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestAddFriend_MissingProfile(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	missing := "33333333-3333-4333-8333-333333333333"
	store := &fakeStore{missingFriends: map[string]bool{missing: true}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
	rec := serveGames(t, h, "POST", "/api/friends", `{"friend_profile_id":"`+missing+`"}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
}

func TestAddFriend_ForcesPending(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	friend := "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
	rec := serveGames(t, h, "POST", "/api/friends", `{"friend_profile_id":"`+friend+`","status":"accepted"}`)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if store.addFriend.status != "pending" {
		t.Fatalf("status = %q, want pending (client accepted ignored)", store.addFriend.status)
	}
	if store.addFriend.friendID != friend {
		t.Fatalf("friend = %q", store.addFriend.friendID)
	}
}

func TestAddFriend_PassesTheCanonicalID(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	for _, spelled := range []string{
		"11111111-1111-4111-8111-111111111111",
		"11111111111141118111111111111111",
		strings.ToUpper(me),
	} {
		store := &fakeStore{}
		h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
		rec := serveGames(t, h, "POST", "/api/friends", `{"friend_profile_id":"`+spelled+`"}`)
		if rec.Code != http.StatusNoContent {
			t.Fatalf("%s: status = %d, want 204", spelled, rec.Code)
		}
		// The store's self-request guard only sees the caller's own id when
		// it is spelled the way the session spells it.
		if store.addFriend.friendID != me {
			t.Fatalf("%s: friend = %q, want canonical %q", spelled, store.addFriend.friendID, me)
		}
	}
}

// pgTextStore answers like Postgres for text it cannot store: a NUL or an
// invalid UTF-8 byte in a text parameter is SQLSTATE 22021.
type pgTextStore struct{ *fakeStore }

var errUnstorableText = errors.New("ERROR: invalid byte sequence for encoding \"UTF8\" (SQLSTATE 22021)")

func pgRefuses(s string) error {
	if !utf8.ValidString(s) || strings.ContainsRune(s, 0) {
		return errUnstorableText
	}
	return nil
}

func (s pgTextStore) GetGame(ctx context.Context, id string) (map[string]any, error) {
	if err := pgRefuses(id); err != nil {
		return nil, err
	}
	return s.fakeStore.GetGame(ctx, id)
}

func (s pgTextStore) GetRoom(ctx context.Context, code string) (map[string]any, error) {
	if err := pgRefuses(code); err != nil {
		return nil, err
	}
	return s.fakeStore.GetRoom(ctx, code)
}

func (s pgTextStore) LeaderboardGame(ctx context.Context, game string, limit int) ([]map[string]any, error) {
	if err := pgRefuses(game); err != nil {
		return nil, err
	}
	return s.fakeStore.LeaderboardGame(ctx, game, limit)
}

func (s pgTextStore) DailyAttemptByNonce(ctx context.Context, nonce string) (*DailyAttempt, error) {
	if err := pgRefuses(nonce); err != nil {
		return nil, err
	}
	return s.fakeStore.DailyAttemptByNonce(ctx, nonce)
}

func TestGamesRoutesRefuseUnstorableTextWithoutA500(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	store := &fakeStore{games: map[string]map[string]any{"duel-arena": {"id": "duel-arena", "active": true}}}
	h := NewHandler(pgTextStore{store}, fakeAuth{profile: &identitykit.Profile{ID: me}})
	for _, tc := range []struct {
		method, target, body string
		want                 int
	}{
		{"GET", "/api/games/%00", "", http.StatusNotFound},
		{"GET", "/api/games/%FF", "", http.StatusNotFound},
		{"GET", "/api/rooms/%00", "", http.StatusNotFound},
		{"POST", "/api/rooms/%00/touch", "", http.StatusNotFound},
		{"PUT", "/api/rooms/%00", `{"title":"lobby"}`, http.StatusBadRequest},
		{"GET", "/api/leaderboard/game/%FF", "", http.StatusBadRequest},
		{"POST", "/api/daily-challenge/score", `{"nonce":"\u0000","answers":[]}`, http.StatusForbidden},
		{"POST", "/api/matches", `{"gameId":"\u0000","mode":"duel","participants":[{"profile_id":"` + me + `"}]}`, http.StatusBadRequest},
		{"POST", "/api/matches", `{"gameId":"duel-arena","mode":"duel","participants":[{"profile_id":"` + me + `","display_name":"a\u0000b"}]}`, http.StatusBadRequest},
	} {
		rec := serveGames(t, h, tc.method, tc.target, tc.body)
		if rec.Code != tc.want {
			t.Errorf("%s %s: status = %d, want %d (body %s)", tc.method, tc.target, rec.Code, tc.want, rec.Body.String())
		}
	}
}

// Match metadata lands in jsonb, which refuses \u0000 and half a surrogate
// pair: a result carrying either was lost to a 500 after the caller's hourly
// and daily budgets had already been spent on it.
func TestMatchMetadataIsMadeStorable(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	store := &fakeStore{games: map[string]map[string]any{"duel-arena": {"id": "duel-arena", "active": true}}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})
	rec := serveGames(t, h, "POST", "/api/matches",
		`{"gameId":"duel-arena","mode":"duel","participants":[{"profile_id":"`+me+`"},{"display_name":"Bot"}],"metadata":{"note":"gg\u0000 \ud83d"}}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	if len(store.submittedMetadata) != 1 {
		t.Fatalf("submitted %d results, want 1", len(store.submittedMetadata))
	}
	if got, want := string(store.submittedMetadata[0]), `{"note":"gg `+"\uFFFD"+`"}`; got != want {
		t.Fatalf("metadata = %s, want %s", got, want)
	}
}
