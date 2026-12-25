package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type contentReactionTestStore struct {
	coachingTestStore
	mu   sync.Mutex
	rows map[string]string // profile|type|id -> reaction
}

func (s *contentReactionTestStore) key(profileID, entityType, entityID string) string {
	return profileID + "|" + entityType + "|" + entityID
}

func (s *contentReactionTestStore) snapshot(entityType, entityID, viewerID string) ContentReactionSnapshot {
	counts := emptyContentReactionCounts()
	mine := ""
	for key, reaction := range s.rows {
		profileID, rest, _ := strings.Cut(key, "|")
		kind, id, _ := strings.Cut(rest, "|")
		if kind != entityType || id != entityID {
			continue
		}
		if _, ok := counts[reaction]; ok {
			counts[reaction]++
		}
		if viewerID != "" && profileID == viewerID {
			mine = reaction
		}
	}
	return finishContentReactionSnapshot(counts, mine, viewerID != "")
}

func (s *contentReactionTestStore) GetContentReaction(
	_ context.Context,
	entityType, entityID, viewerID string,
) (ContentReactionSnapshot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.snapshot(entityType, entityID, viewerID), nil
}

func (s *contentReactionTestStore) ToggleContentReaction(
	_ context.Context,
	entityType, entityID, ownerID, reaction string,
) (ContentReactionSnapshot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.rows == nil {
		s.rows = map[string]string{}
	}
	key := s.key(ownerID, entityType, entityID)
	if s.rows[key] == reaction {
		delete(s.rows, key)
	} else {
		s.rows[key] = reaction
	}
	return s.snapshot(entityType, entityID, ownerID), nil
}

func newContentReactionMux(store *contentReactionTestStore, id string, anonymous bool) http.Handler {
	h := NewHandler(store, coachingTestAuth{
		profile: &identitykit.Profile{ID: id, IsAnonymous: anonymous},
	})
	h.flags = featureflags.StaticGate{featureflags.Learn: true}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

type contentReactionStatusAuth struct {
	code int
	msg  string
}

func (a contentReactionStatusAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return nil, a.code, a.msg
}

func TestContentReactionNormalizeTarget(t *testing.T) {
	t.Parallel()
	entityType, entityID, err := normalizeContentReactionTarget("Scene", " climbing-stairs:front-scene ")
	if err != nil || entityType != ContentReactionScene || entityID != "climbing-stairs:front-scene" {
		t.Fatalf("scene target = %s %s %v", entityType, entityID, err)
	}
	long := "prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another"
	if _, _, err := normalizeContentReactionTarget("scene", long+":"+long+"-popped-on-backtrack"); err != nil {
		t.Fatalf("a shipped scene with an 89-character id was refused: %v", err)
	}
	if _, _, err := normalizeContentReactionTarget("scene", "climbing-stairs"); err == nil {
		t.Fatal("scene id without a colon was accepted")
	}
	if _, _, err := normalizeContentReactionTarget("scene", "climbing:stairs:front"); err == nil {
		t.Fatal("scene id with an extra colon was accepted")
	}
	if _, _, err := normalizeContentReactionTarget("game", "problem-arcade:two-sum"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := normalizeContentReactionTarget("animation", "two/sum"); err == nil {
		t.Fatal("slash in an entity id was accepted")
	}
	if _, _, err := normalizeContentReactionTarget("orbit", "two-sum"); err == nil {
		t.Fatal("unknown entity type was accepted")
	}
	// Room votes moved to the room's orbit (migration 320).
	if _, _, err := normalizeContentReactionTarget("memory_room", "two-sum"); err == nil {
		t.Fatal("memory_room was accepted; its votes live on orbit_reactions")
	}
}

func TestContentReactionsGuestReadsAndSignedInToggles(t *testing.T) {
	store := &contentReactionTestStore{}
	alice := "11111111-1111-4111-8111-111111111111"
	bob := "22222222-2222-4222-8222-222222222222"
	aliceMux := newContentReactionMux(store, alice, false)
	bobMux := newContentReactionMux(store, bob, false)
	guestMux := newContentReactionMux(store, alice, true)
	path := "/api/content-reactions/scene/climbing-stairs:climbing-stairs-seeded-rungs"

	guestGet := httptest.NewRecorder()
	guestMux.ServeHTTP(guestGet, httptest.NewRequest(http.MethodGet, path, nil))
	if guestGet.Code != http.StatusOK {
		t.Fatalf("guest GET status=%d body=%s", guestGet.Code, guestGet.Body.String())
	}
	guestSnap := decodeContentReactionSnapshot(t, guestGet.Body.Bytes())
	if guestSnap.Mine != nil {
		t.Fatalf("guest mine = %v, want null", guestSnap.Mine)
	}
	if guestSnap.Counts[SceneReactionLocksIn] != 0 || guestSnap.Score != 0 {
		t.Fatalf("empty snapshot = %+v", guestSnap)
	}

	guestPut := httptest.NewRecorder()
	guestMux.ServeHTTP(guestPut, httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"reaction":"locks-in"}`)))
	if guestPut.Code != http.StatusUnauthorized {
		t.Fatalf("guest PUT status=%d, want 401", guestPut.Code)
	}

	signedOut := NewHandler(store, contentReactionStatusAuth{code: http.StatusUnauthorized, msg: "unauthorized"})
	signedOut.flags = featureflags.StaticGate{featureflags.Learn: true}
	signedOutMux := http.NewServeMux()
	signedOut.Register(signedOutMux)
	signedOutGet := httptest.NewRecorder()
	signedOutMux.ServeHTTP(signedOutGet, httptest.NewRequest(http.MethodGet, path, nil))
	if signedOutGet.Code != http.StatusOK {
		t.Fatalf("signed-out GET status=%d body=%s", signedOutGet.Code, signedOutGet.Body.String())
	}
	if decodeContentReactionSnapshot(t, signedOutGet.Body.Bytes()).Mine != nil {
		t.Fatal("signed-out GET included a vote")
	}

	put := func(mux http.Handler, reaction string) ContentReactionSnapshot {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"reaction":"`+reaction+`"}`))
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("PUT %s status=%d body=%s", reaction, rec.Code, rec.Body.String())
		}
		return decodeContentReactionSnapshot(t, rec.Body.Bytes())
	}

	first := put(aliceMux, SceneReactionLocksIn)
	if first.Mine == nil || *first.Mine != SceneReactionLocksIn || first.Counts[SceneReactionLocksIn] != 1 || first.Score != 2 {
		t.Fatalf("alice locks-in = %+v mine=%v", first, derefReaction(first.Mine))
	}
	second := put(bobMux, SceneReactionLocksIn)
	if second.Counts[SceneReactionLocksIn] != 2 || second.Score != 4 || derefReaction(second.Mine) != SceneReactionLocksIn {
		t.Fatalf("two locks-in = %+v", second)
	}
	switched := put(aliceMux, SceneReactionOverTheTop)
	if switched.Counts[SceneReactionLocksIn] != 1 || switched.Counts[SceneReactionOverTheTop] != 1 || switched.Score != 1 {
		t.Fatalf("alice switch = %+v", switched)
	}
	if derefReaction(switched.Mine) != SceneReactionOverTheTop {
		t.Fatalf("alice mine = %s", derefReaction(switched.Mine))
	}
	cleared := put(aliceMux, SceneReactionOverTheTop)
	if cleared.Mine != nil || cleared.Counts[SceneReactionOverTheTop] != 0 || cleared.Counts[SceneReactionLocksIn] != 1 || cleared.Score != 2 {
		t.Fatalf("alice clear = %+v", cleared)
	}

	bad := httptest.NewRecorder()
	aliceMux.ServeHTTP(bad, httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"reaction":"easy"}`)))
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("bad reaction status=%d", bad.Code)
	}
	unknown := httptest.NewRecorder()
	aliceMux.ServeHTTP(unknown, httptest.NewRequest(http.MethodGet, "/api/content-reactions/orbit/two-sum", nil))
	if unknown.Code != http.StatusBadRequest {
		t.Fatalf("unknown type status=%d", unknown.Code)
	}
}

func TestContentReactionsRepositoryAggregatesSceneBook(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	alice := memoryRoomTestOwner(t, pool, "Content reaction alice")
	bob := memoryRoomTestOwner(t, pool, "Content reaction bob")
	repo := TestRepository(database.NewDB(pool))
	const (
		problemID = "reaction-aggregate-problem"
		sceneID   = "state-workshop"
		entityID  = problemID + ":" + sceneID
	)
	_, _ = pool.Exec(ctx, `delete from learn.content_reactions where entity_id in ($1, 'climbing-stairs')`, entityID)
	_, _ = pool.Exec(ctx, `delete from learn.memory_scene_preferences where problem_id = $1`, problemID)

	if _, err := pool.Exec(ctx, `
insert into learn.memory_scene_preferences
  (profile_id, problem_id, scene_id, reaction, is_default)
values ($1::uuid, $2, $3, 'hard-to-picture', false)`, alice, problemID, sceneID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.content_reactions
  (profile_id, entity_type, entity_id, reaction, created_at, updated_at)
select profile_id, 'scene', problem_id || ':' || scene_id, reaction, created_at, updated_at
from learn.memory_scene_preferences
where reaction <> ''
on conflict (profile_id, entity_type, entity_id) do nothing`); err != nil {
		t.Fatal(err)
	}

	aliceSnap, err := repo.ToggleContentReaction(ctx, ContentReactionScene, entityID, bob, SceneReactionLocksIn)
	if err != nil {
		t.Fatal(err)
	}
	// Bob's toggle is a new row. Alice's backfilled hard-to-picture is already there.
	if aliceSnap.Counts[SceneReactionLocksIn] != 1 || aliceSnap.Counts[SceneReactionHardToPicture] != 1 {
		t.Fatalf("after bob toggle = %+v", aliceSnap)
	}
	switched, err := repo.ToggleContentReaction(ctx, ContentReactionScene, entityID, bob, SceneReactionLocksIn)
	if err != nil {
		t.Fatal(err)
	}
	if switched.Mine != nil || switched.Counts[SceneReactionLocksIn] != 0 || switched.Counts[SceneReactionHardToPicture] != 1 {
		t.Fatalf("bob clear = %+v", switched)
	}
	if _, err := repo.ToggleContentReaction(ctx, ContentReactionScene, entityID, bob, SceneReactionLocksIn); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.ToggleContentReaction(ctx, ContentReactionAnimation, "climbing-stairs", alice, SceneReactionOverTheTop); err != nil {
		t.Fatal(err)
	}

	state, err := repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	summary := state.Reactions[problemID][sceneID]
	if summary.Counts[SceneReactionLocksIn] != 1 || summary.Counts[SceneReactionHardToPicture] != 1 {
		t.Fatalf("scene book counts = %+v", summary.Counts)
	}
	if summary.Score != 0 {
		t.Fatalf("scene book score = %d, want 0 (+2 and -2)", summary.Score)
	}

	guest, err := repo.GetContentReaction(ctx, ContentReactionScene, entityID, "")
	if err != nil {
		t.Fatal(err)
	}
	if guest.Mine != nil || guest.Counts[SceneReactionLocksIn] != 1 {
		t.Fatalf("guest snapshot = %+v", guest)
	}
}

func decodeContentReactionSnapshot(t *testing.T, body []byte) ContentReactionSnapshot {
	t.Helper()
	var snapshot ContentReactionSnapshot
	if err := json.Unmarshal(body, &snapshot); err != nil {
		t.Fatal(err)
	}
	return snapshot
}

func derefReaction(reaction *string) string {
	if reaction == nil {
		return ""
	}
	return *reaction
}

// Concurrent first votes (a double tap) used to race past FOR UPDATE, which
// locks nothing on an absent row, and the loser hit the primary key as a 500.
func TestContentReactionsRepositoryConcurrentFirstVote(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Content reaction racer")
	repo := TestRepository(database.NewDB(pool))

	const voters = 8
	var wg sync.WaitGroup
	errs := make(chan error, voters)
	for range voters {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := repo.ToggleContentReaction(
				ctx, ContentReactionAnimation, "race-first-vote", owner, SceneReactionLocksIn,
			)
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent first vote failed: %v", err)
		}
	}
}

// contentReactionLookupStore answers the database half of the target check.
type contentReactionLookupStore struct {
	contentReactionTestStore
	created map[string]bool // problem:scene an admin created
	retired map[string]bool // problem:scene retired
	known   map[string]bool // problem, plugin, animation or item ids
	limit   bool
}

func (s *contentReactionLookupStore) MemorySceneReactionTarget(
	_ context.Context, problemID, sceneID string,
) (bool, bool, error) {
	key := problemID + ":" + sceneID
	return s.created[key], s.retired[key], nil
}

func (s *contentReactionLookupStore) KnownProblemPlugin(_ context.Context, id string) (bool, error) {
	return s.known[id], nil
}

func (s *contentReactionLookupStore) ToggleContentReaction(
	ctx context.Context, entityType, entityID, ownerID, reaction string,
) (ContentReactionSnapshot, error) {
	if s.limit {
		return ContentReactionSnapshot{}, ErrContentReactionLimit
	}
	return s.contentReactionTestStore.ToggleContentReaction(ctx, entityType, entityID, ownerID, reaction)
}

// A vote used to be stored for any well-formed id, so made-up ids grew the
// table every scene read tallies. Only something a learner can see is
// reactable now.
func TestContentReactionsRejectTargetsThatDoNotExist(t *testing.T) {
	store := &contentReactionLookupStore{
		created: map[string]bool{"climbing-stairs:admin-made": true},
		retired: map[string]bool{"climbing-stairs:climbing-stairs-final-cell": true},
		known:   map[string]bool{"two-sum": true, "binary-search-recursive": true, "front-only-problem": true},
	}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}})
	h.flags = featureflags.StaticGate{featureflags.Learn: true}
	mux := http.NewServeMux()
	h.Register(mux)
	put := func(entityType, entityID string) int {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut,
			"/api/content-reactions/"+entityType+"/"+entityID, strings.NewReader(`{"reaction":"locks-in"}`)))
		return rec.Code
	}
	for _, tc := range []struct {
		entityType, entityID string
		want                 int
	}{
		{"scene", "climbing-stairs:climbing-stairs-seeded-rungs", http.StatusOK},
		{"scene", "climbing-stairs:admin-made", http.StatusOK},
		{"scene", "two-sum-sorted:front-scene", http.StatusOK},
		{"scene", "climbing-stairs:front-scene", http.StatusNotFound}, // a removed illustration
		{"scene", "front-only-problem:front-scene", http.StatusOK},
		{"scene", "climbing-stairs:made-up-scene", http.StatusNotFound},
		{"scene", "climbing-stairs:climbing-stairs-final-cell", http.StatusNotFound},
		{"scene", "no-such-problem:front-scene", http.StatusNotFound},
		{"animation", "two-sum", http.StatusOK},
		{"animation", "binary-search-recursive", http.StatusOK},
		{"animation", "two-sum--hash-map", http.StatusOK},
		{"animation", "no-such-animation", http.StatusNotFound},
		{"animation", "no-such--approach", http.StatusNotFound},
		{"game", "two-pointers", http.StatusOK},
		{"game", "problem:binary-search", http.StatusOK},
		{"game", "problem:two-sum", http.StatusOK},
		{"game", "problem-arcade:two-sum", http.StatusOK},
		{"game", "problem-arcade:no-such-problem", http.StatusNotFound},
		{"game", "problem:no-such-problem", http.StatusNotFound},
		{"game", "Not_A_Game", http.StatusNotFound},
	} {
		if got := put(tc.entityType, tc.entityID); got != tc.want {
			t.Errorf("PUT %s/%s status=%d, want %d", tc.entityType, tc.entityID, got, tc.want)
		}
	}
	for key := range store.rows {
		if strings.Contains(key, "made-up") || strings.Contains(key, "no-such") || strings.Contains(key, "final-cell") {
			t.Fatalf("a refused target was stored: %s", key)
		}
	}

	store.limit = true
	if got := put("animation", "two-sum"); got != http.StatusConflict {
		t.Fatalf("PUT at the cap status=%d, want 409", got)
	}
}

// One account holds at most maxContentReactionsPerAccount votes. At the cap a
// new vote is refused, while changing or clearing a held one still works.
func TestContentReactionsRepositoryCapsVotesPerAccount(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Content reaction cap")
	repo := TestRepository(database.NewDB(pool))
	if _, err := pool.Exec(ctx, `
insert into learn.content_reactions (profile_id, entity_type, entity_id, reaction)
select $1::uuid, 'game', 'cap-' || n, 'locks-in'
from generate_series(1, $2::int) as n`, owner, maxContentReactionsPerAccount); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.ToggleContentReaction(ctx, ContentReactionGame, "one-more", owner, SceneReactionLocksIn); !errors.Is(err, ErrContentReactionLimit) {
		t.Fatalf("vote past the cap err = %v, want ErrContentReactionLimit", err)
	}
	// A legacy vote carried on a preference push is a new vote too.
	if _, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{{
		ProblemID: "two-sum-sorted", SceneID: "cap-copied", Reaction: SceneReactionLocksIn,
		UpdatedAt: time.Now().UTC(),
	}}); err != nil {
		t.Fatal(err)
	}
	var copied int
	if err := pool.QueryRow(ctx, `
select count(*)::int from learn.content_reactions
where profile_id = $1::uuid and entity_type = 'scene' and entity_id = 'two-sum-sorted:cap-copied'`, owner).Scan(&copied); err != nil || copied != 0 {
		t.Fatalf("preference push copied a vote past the cap: rows=%d err=%v", copied, err)
	}
	if _, err := repo.ToggleContentReaction(ctx, ContentReactionGame, "cap-1", owner, SceneReactionOverTheTop); err != nil {
		t.Fatalf("changing a held vote at the cap: %v", err)
	}
	if _, err := repo.ToggleContentReaction(ctx, ContentReactionGame, "cap-1", owner, SceneReactionOverTheTop); err != nil {
		t.Fatalf("clearing a held vote at the cap: %v", err)
	}
	if _, err := repo.ToggleContentReaction(ctx, ContentReactionGame, "one-more", owner, SceneReactionLocksIn); err != nil {
		t.Fatalf("a vote under the cap again: %v", err)
	}
}

func TestContentReactionTargetLookupPostgres(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	const problemID = "reaction-target-problem"
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from learn.memory_scene_overrides where problem_id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from learn.memory_scene_retirements where problem_id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from learn.problems where id = $1`, problemID)
	})
	if _, err := pool.Exec(ctx, `insert into learn.problems (id, title, difficulty, plugin_id) values ($1, 'Target', 'Easy', $1)`, problemID); err != nil {
		t.Fatal(err)
	}
	for id, want := range map[string]bool{problemID: true, "reaction-target-missing": false} {
		if got, err := repo.KnownProblemPlugin(ctx, id); err != nil || got != want {
			t.Fatalf("KnownProblemPlugin(%q) = %v, %v; want %v", id, got, err, want)
		}
	}
	if got, err := repo.KnownProblemPlugins(ctx, []string{problemID, "reaction-target-missing"}); err != nil ||
		len(got) != 2 || !got[problemID] || got["reaction-target-missing"] {
		t.Fatalf("KnownProblemPlugins = %v, %v", got, err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.memory_scene_overrides
  (topic_id, problem_id, scene_id, source, title, trigger_text, story, art_src, motif_ids)
values ('arrays', $1, 'made-here', $2, 'Made here', 'Trigger', 'A story long enough to keep.',
        '/scenes/made-here.webp', array['pointer'])`, problemID, memorySceneSourceCreated); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.memory_scene_retirements (topic_id, problem_id, scene_id)
values ('arrays', $1, 'retired-here')`, problemID); err != nil {
		t.Fatal(err)
	}
	for scene, want := range map[string][2]bool{
		"made-here":    {true, false},
		"retired-here": {false, true},
		"elsewhere":    {false, false},
	} {
		created, retired, err := repo.MemorySceneReactionTarget(ctx, problemID, scene)
		if err != nil || created != want[0] || retired != want[1] {
			t.Fatalf("MemorySceneReactionTarget(%q) = %v, %v, %v; want %v", scene, created, retired, err, want)
		}
	}
}

// Migration 346's expression index has to match the tally's expressions
// exactly, or the planner never uses it.
func TestSceneReactionTallyCanUseTheTallyIndex(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `set local enable_seqscan = off`); err != nil {
		t.Fatal(err)
	}
	rows, err := tx.Query(ctx, `
explain (format text)
select split_part(entity_id, ':', 1), split_part(entity_id, ':', 2), reaction, count(*)::int
from learn.content_reactions
where entity_type = 'scene'
  and reaction <> ''
  and split_part(entity_id, ':', 2) <> ''
  and split_part(entity_id, ':', 3) = ''
  and split_part(entity_id, ':', 1) = any($1::text[])
group by 1, 2, 3
order by 1, 2, 3`, []string{"two-sum-sorted", "climbing-stairs"})
	if err != nil {
		t.Fatal(err)
	}
	var lines []string
	for rows.Next() {
		var line string
		if err := rows.Scan(&line); err != nil {
			t.Fatal(err)
		}
		lines = append(lines, line)
	}
	rows.Close()
	plan := strings.Join(lines, "\n")
	if !strings.Contains(plan, "content_reactions_scene_tally_idx") || !strings.Contains(plan, "Index Cond") {
		t.Fatalf("tally plan does not range-scan the tally index:\n%s", plan)
	}
}
