package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// rewardTestStore mirrors the SQL: profiles.xp is the one counter, the
// (profile, day, source) ledger key is what makes an award idempotent, and
// `evidence` stands in for the rows the server derives everything from.
type rewardTestStore struct {
	Store
	xp       map[string]int
	ledger   map[string]int
	unlocked map[string]time.Time
	catalog  []AchievementDTO
	evidence map[string]RewardEvidence
	locks    []string
}

func (s *rewardTestStore) WithCheckpointGradeLock(
	ctx context.Context, _ string, key string, fn func(context.Context) error,
) error {
	s.locks = append(s.locks, key)
	return fn(ctx)
}

func newRewardTestStore() *rewardTestStore {
	return &rewardTestStore{
		xp:       map[string]int{},
		ledger:   map[string]int{},
		unlocked: map[string]time.Time{},
		evidence: map[string]RewardEvidence{},
		catalog: []AchievementDTO{
			{ID: "learn-first-solve", Title: "First Blood", Points: 10, SortOrder: 1},
			{ID: "learn-fifty-solves", Title: "Grinder", Points: 50, SortOrder: 3},
			{ID: "learn-streak-7", Title: "Week One", Points: 20, SortOrder: 4},
		},
	}
}

func (s *rewardTestStore) RewardEvidence(
	_ context.Context, ownerID string, _ time.Time,
) (RewardEvidence, error) {
	return s.evidence[ownerID], nil
}

func (s *rewardTestStore) AwardXP(
	_ context.Context, ownerID string, dayAt time.Time, source string, amount int,
) (int, error) {
	key := ownerID + "|" + utcDay(dayAt).Format(dayLayout) + "|" + source
	if _, done := s.ledger[key]; done {
		return 0, nil
	}
	s.ledger[key] = amount
	s.xp[ownerID] += amount
	return amount, nil
}

func (s *rewardTestStore) AwardAchievements(
	_ context.Context, ownerID string, ids []string,
) ([]string, error) {
	known := map[string]bool{}
	for _, a := range s.catalog {
		known[a.ID] = true
	}
	out := []string{}
	for _, id := range ids {
		if !known[id] {
			continue // unknown or arcade-scoped: the catalog join is the allowlist
		}
		key := ownerID + "|" + id
		if _, done := s.unlocked[key]; done {
			continue
		}
		s.unlocked[key] = time.Now().UTC()
		out = append(out, id)
	}
	return out, nil
}

func (s *rewardTestStore) Rewards(
	_ context.Context, ownerID string, _ int,
) (RewardsDTO, error) {
	xp := s.xp[ownerID]
	out := RewardsDTO{XP: xp, Level: 1 + xp/100}
	for _, a := range s.catalog {
		item := a
		if at, ok := s.unlocked[ownerID+"|"+a.ID]; ok {
			earned := at
			item.EarnedAt = &earned
		}
		out.Achievements = append(out.Achievements, item)
	}
	return out, nil
}

func newRewardsMux(store Store, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func serveRewards(
	t *testing.T, handler http.Handler, method, target, body string,
) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, target, nil)
	} else {
		req = httptest.NewRequest(method, target, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

type awardResponse struct {
	XPAwarded    int              `json:"xpAwarded"`
	Unlocked     []string         `json:"unlocked"`
	XP           int              `json:"xp"`
	Level        int              `json:"level"`
	Achievements []AchievementDTO `json:"achievements"`
	Evidence     *RewardEvidence  `json:"evidence"`
}

func postRecompute(t *testing.T, mux http.Handler, body string) awardResponse {
	t.Helper()
	rec := serveRewards(t, mux, http.MethodPost, "/api/learning/rewards/recompute", body)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out awardResponse
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	return out
}

/* --------------------------------------------------- the grant policy */

func TestEarnedAchievementsFollowTheEvidenceAndNothingElse(t *testing.T) {
	for _, tc := range []struct {
		name     string
		evidence RewardEvidence
		want     []string
	}{
		{"a brand new learner earns nothing", RewardEvidence{}, []string{}},
		{
			"client-mirrored mastered without attestation earns nothing",
			RewardEvidence{SolvedProblems: 50},
			[]string{},
		},
		{
			"one attested solve is one badge",
			RewardEvidence{AttestedSolves: 1, SolvedProblems: 1},
			[]string{"learn-first-solve"},
		},
		{
			"nine attested solves do not buy the ten-solve badge",
			RewardEvidence{AttestedSolves: 9, SolvedProblems: 9},
			[]string{"learn-first-solve"},
		},
		{
			"fifty attested solves earn the whole solve ladder",
			RewardEvidence{AttestedSolves: 50, SolvedProblems: 50},
			[]string{"learn-first-solve", "learn-ten-solves", "learn-fifty-solves"},
		},
		{
			"a study streak is a study streak, not a daily streak",
			RewardEvidence{StudyDayStreak: 30, DailyStreak: 99},
			[]string{"learn-streak-7", "learn-streak-30"},
		},
		{
			"daily completions, reviews, courses, topics and the UTC night owl",
			RewardEvidence{
				DailyCompletions: 30, ReviewReps: 100,
				CoursesCompleted: 1, TopicsMastered: 1, LateNightUTC: true,
			},
			[]string{
				"learn-daily-first", "learn-daily-30", "learn-review-100",
				"learn-course-clear", "learn-topic-master", "learn-night-owl",
			},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := earnedAchievements(tc.evidence)
			if strings.Join(got, ",") != strings.Join(tc.want, ",") {
				t.Fatalf("earned=%v want %v", got, tc.want)
			}
		})
	}
}

func TestEveryRuleTargetsABadgeAndEveryBadgeHasARule(t *testing.T) {
	// The migration-135 catalog. A rule for a badge that does not exist can never
	// fire, and a badge with no rule is a locked box nobody can open — both are
	// silent, so the two lists are pinned to each other here.
	catalog := []string{
		"learn-first-solve", "learn-ten-solves", "learn-fifty-solves",
		"learn-streak-7", "learn-streak-30", "learn-streak-100",
		"learn-daily-first", "learn-daily-30", "learn-review-100",
		"learn-course-clear", "learn-topic-master", "learn-night-owl",
	}
	ruled := map[string]bool{}
	for _, rule := range achievementRules {
		if ruled[rule.id] {
			t.Fatalf("%s has two rules", rule.id)
		}
		ruled[rule.id] = true
	}
	for _, id := range catalog {
		if !ruled[id] {
			t.Fatalf("%s is in the catalog with no rule — it can never be earned", id)
		}
	}
	if len(ruled) != len(catalog) {
		t.Fatalf("rules=%d catalog=%d — a rule targets a badge that does not exist",
			len(ruled), len(catalog))
	}
}

/* --------------------------------------------------- the closed hole */

func TestRecomputeIgnoresClientSuppliedAchievementIds(t *testing.T) {
	store := newRewardTestStore()
	// One solve is all this learner has actually done.
	store.evidence["learner-authenticated"] = RewardEvidence{AttestedSolves: 1, SolvedProblems: 1}
	mux := newRewardsMux(store, signedInLearner())

	// The pre-136 exploit, verbatim: name every badge and take them.
	out := postRecompute(t, mux, `{
      "achievementIds":["learn-first-solve","learn-fifty-solves","learn-streak-7"],
      "source":"daily_challenge","amount":100000
    }`)
	if len(store.locks) != 1 || store.locks[0] != "rewards:recompute" {
		t.Fatalf("recompute did not serialize per learner: %v", store.locks)
	}

	if len(out.Unlocked) != 1 || out.Unlocked[0] != "learn-first-solve" {
		t.Fatalf("unlocked=%v want only the badge the evidence supports", out.Unlocked)
	}
	if _, forged := store.unlocked["learner-authenticated|learn-fifty-solves"]; forged {
		t.Fatal(`"Solved 50 problems" was granted to a learner with one solve`)
	}
	if out.XPAwarded != 0 {
		t.Fatalf("xpAwarded=%d — a named source with no activity behind it minted XP",
			out.XPAwarded)
	}
}

func TestRecomputeAwardsOnlyTheSourcesTodaysRowsSupport(t *testing.T) {
	store := newRewardTestStore()
	store.evidence["learner-authenticated"] = RewardEvidence{
		AttestedSolves: 3, SolvedProblems: 3,
		TodaySources: []string{"daily_challenge", "problem_solved"},
	}
	mux := newRewardsMux(store, signedInLearner())

	first := postRecompute(t, mux, `{}`)
	want := xpAwards["daily_challenge"] + xpAwards["problem_solved"]
	if first.XPAwarded != want {
		t.Fatalf("xpAwarded=%d want %d", first.XPAwarded, want)
	}
	if _, minted := store.ledger["learner-authenticated|"+
		utcDay(time.Now()).Format(dayLayout)+"|lesson_read"]; minted {
		t.Fatal("a source with no evidence today still landed in the ledger")
	}

	// The replay a farming client would send.
	for i := 0; i < 25; i++ {
		replay := postRecompute(t, mux, `{}`)
		if replay.XPAwarded != 0 {
			t.Fatalf("replay %d awarded %d want 0", i, replay.XPAwarded)
		}
	}
	if store.xp["learner-authenticated"] != want {
		t.Fatalf("xp=%d want a single award per source to stick",
			store.xp["learner-authenticated"])
	}
}

func TestRecomputeIsIdempotentForAchievements(t *testing.T) {
	store := newRewardTestStore()
	store.evidence["learner-authenticated"] = RewardEvidence{AttestedSolves: 50, SolvedProblems: 50}
	mux := newRewardsMux(store, signedInLearner())

	first := postRecompute(t, mux, `{}`)
	if len(first.Unlocked) != 2 {
		t.Fatalf("unlocked=%v want the two catalogued solve badges", first.Unlocked)
	}
	replay := postRecompute(t, mux, `{}`)
	if len(replay.Unlocked) != 0 {
		t.Fatalf("unlocked=%v want nothing new on a replay", replay.Unlocked)
	}
	if len(store.unlocked) != 2 {
		t.Fatalf("stored %d unlocks want 2", len(store.unlocked))
	}
}

/* --------------------------------------------------- the read */

func TestGetRewardsReturnsTheWholeBadgeWallAndTheEvidenceBehindIt(t *testing.T) {
	store := newRewardTestStore()
	store.evidence["learner-authenticated"] = RewardEvidence{
		SolvedProblems: 12, AttestedSolves: 3,
		TodaySources: []string{"problem_solved"},
	}
	mux := newRewardsMux(store, signedInLearner())
	postRecompute(t, mux, `{}`)

	rec := serveRewards(t, mux, http.MethodGet, "/api/learning/rewards", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out RewardsDTO
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.XP != xpAwards["problem_solved"] {
		t.Fatalf("xp=%d want %d", out.XP, xpAwards["problem_solved"])
	}
	// Locked badges stay in the list so the wall shows what is still ahead.
	if len(out.Achievements) != 3 {
		t.Fatalf("achievements=%d want the full learning catalog", len(out.Achievements))
	}
	earned, locked := 0, 0
	for _, a := range out.Achievements {
		if a.EarnedAt != nil {
			earned++
		} else {
			locked++
		}
	}
	if earned != 1 || locked != 2 {
		t.Fatalf("earned=%d locked=%d want 1/2", earned, locked)
	}
	if out.RecentXP == nil {
		t.Fatal("recentXp must be an array, never null")
	}
	// The distance to the next badge is what makes a locked box legible, and it
	// arrives with the honesty about how much of it is attested.
	if out.Evidence == nil || out.Evidence.SolvedProblems != 12 ||
		out.Evidence.AttestedSolves != 3 {
		t.Fatalf("evidence=%+v want the derived counters", out.Evidence)
	}
}

func TestGetRewardsCarriesDistanceToEveryGovernedBadge(t *testing.T) {
	store := newRewardTestStore()
	store.evidence["learner-authenticated"] = RewardEvidence{
		AttestedSolves: 12, SolvedProblems: 12, StudyDayStreak: 3,
	}
	// A badge the catalog carries but no rule governs: there is no honest
	// distance to report for it, so it must arrive with neither field set.
	store.catalog = append(store.catalog,
		AchievementDTO{ID: "arcade-leftover", Title: "Not ours", SortOrder: 9})
	mux := newRewardsMux(store, signedInLearner())

	rec := serveRewards(t, mux, http.MethodGet, "/api/learning/rewards", "")
	var out RewardsDTO
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	want := map[string][2]int{
		"learn-first-solve":  {1, 1}, // clamped: 12 solves is not "12 / 1"
		"learn-fifty-solves": {12, 50},
		"learn-streak-7":     {3, 7},
	}
	seen := 0
	for _, a := range out.Achievements {
		pair, governed := want[a.ID]
		if !governed {
			if a.Progress != nil || a.Threshold != nil {
				t.Fatalf("%s is governed by no rule but reported %v/%v",
					a.ID, a.Progress, a.Threshold)
			}
			continue
		}
		seen++
		if a.Progress == nil || a.Threshold == nil {
			t.Fatalf("%s has no distance to its threshold", a.ID)
		}
		if *a.Progress != pair[0] || *a.Threshold != pair[1] {
			t.Fatalf("%s = %d/%d want %d/%d", a.ID, *a.Progress, *a.Threshold, pair[0], pair[1])
		}
	}
	if seen != len(want) {
		t.Fatalf("checked %d badges want %d", seen, len(want))
	}
}

// The thresholds the wall renders and the thresholds a grant is decided by have
// to be the same numbers — a second copy on the client is how "9 / 10" ends up
// next to an already-unlocked badge.
func TestReportedThresholdIsTheOneThatGrants(t *testing.T) {
	for _, rule := range achievementRules {
		below := RewardEvidence{}
		if rule.need > 1 {
			// Nothing to construct for a threshold of 1 beyond the zero value.
			continue
		}
		if got := rule.have(below); got >= rule.need {
			t.Fatalf("%s: zero evidence already satisfies need=%d", rule.id, rule.need)
		}
	}
	e := RewardEvidence{AttestedSolves: 50, SolvedProblems: 50, StudyDayStreak: 100,
		DailyCompletions: 30, ReviewReps: 100, CoursesCompleted: 1,
		TopicsMastered: 1, LateNightUTC: true}
	if len(earnedAchievements(e)) != len(achievementRules) {
		t.Fatalf("evidence at every threshold earned %d of %d badges",
			len(earnedAchievements(e)), len(achievementRules))
	}
}

func TestGetRewardsGrantsNothing(t *testing.T) {
	store := newRewardTestStore()
	store.evidence["learner-authenticated"] = RewardEvidence{
		SolvedProblems: 50, TodaySources: []string{"problem_solved"},
	}
	mux := newRewardsMux(store, signedInLearner())

	serveRewards(t, mux, http.MethodGet, "/api/learning/rewards", "")

	if len(store.unlocked) != 0 || len(store.ledger) != 0 {
		t.Fatalf("a GET wrote unlocks=%v ledger=%v", store.unlocked, store.ledger)
	}
}

/* --------------------------------------------------- plumbing */

func TestRewardRoutesRequireASignedInLearner(t *testing.T) {
	mux := newRewardsMux(newRewardTestStore(), &identitykit.Profile{ID: "g", IsAnonymous: true})

	for _, tc := range []struct{ method, target, body string }{
		{http.MethodGet, "/api/learning/rewards", ""},
		{http.MethodPost, "/api/learning/rewards/recompute", `{}`},
	} {
		rec := serveRewards(t, mux, tc.method, tc.target, tc.body)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s status=%d want 401", tc.method, tc.target, rec.Code)
		}
	}
}

func TestRewardRoutesDegradeWithoutAStore(t *testing.T) {
	mux := newRewardsMux(struct{ Store }{}, signedInLearner())
	rec := serveRewards(t, mux, http.MethodGet, "/api/learning/rewards", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503", rec.Code)
	}
}

func TestRecomputeIsOwnerScoped(t *testing.T) {
	store := newRewardTestStore()
	for _, id := range []string{"learner-one", "learner-two"} {
		store.evidence[id] = RewardEvidence{
			SolvedProblems: 1, TodaySources: []string{"daily_challenge"},
		}
		postRecompute(t, newRewardsMux(store, &identitykit.Profile{ID: id}), `{}`)
	}

	if store.xp["learner-one"] != xpAwards["daily_challenge"] ||
		store.xp["learner-two"] != xpAwards["daily_challenge"] {
		t.Fatalf("xp=%v want each learner credited independently", store.xp)
	}
}

// blockingRewardStore returns the evidence it read when the load started and
// holds that load until released.
type blockingRewardStore struct {
	*rewardTestStore
	mu      sync.Mutex
	started chan struct{}
	release chan struct{}
	block   bool
	calls   int
}

func (s *blockingRewardStore) RewardEvidence(
	_ context.Context, ownerID string, _ time.Time,
) (RewardEvidence, error) {
	s.mu.Lock()
	snapshot := s.evidence[ownerID]
	block := s.block
	s.block = false
	s.calls++
	s.mu.Unlock()
	if block {
		close(s.started)
		<-s.release
	}
	return snapshot, nil
}

func TestRewardEvidenceCacheDropsALoadThatAnInvalidationOvertook(t *testing.T) {
	const owner = "owner-1"
	store := &blockingRewardStore{
		rewardTestStore: newRewardTestStore(),
		started:         make(chan struct{}),
		release:         make(chan struct{}),
		block:           true,
	}
	store.evidence[owner] = RewardEvidence{AttestedSolves: 1}
	h := NewHandler(store, coachingTestAuth{})
	now := time.Now()

	done := make(chan struct{})
	go func() {
		defer close(done)
		if _, err := h.cachedRewardEvidence(context.Background(), store, owner, now); err != nil {
			t.Error(err)
		}
	}()
	<-store.started
	// A solve lands and its recompute finishes while the read above still holds
	// the pre-solve evidence.
	store.mu.Lock()
	store.evidence[owner] = RewardEvidence{AttestedSolves: 2}
	store.mu.Unlock()
	h.replaceRewardEvidence(owner, h.rewardEvidenceVersion(owner), now, RewardEvidence{AttestedSolves: 2})
	close(store.release)
	<-done

	got, err := h.cachedRewardEvidence(context.Background(), store, owner, now)
	if err != nil {
		t.Fatal(err)
	}
	if got.AttestedSolves != 2 || store.calls != 1 {
		t.Fatalf("stale load re-armed the cache: evidence=%+v calls=%d", got, store.calls)
	}
}

func TestRewardEvidenceCacheDropsARecomputeThatAnotherOvertook(t *testing.T) {
	const owner = "owner-1"
	store := newRewardTestStore()
	store.evidence[owner] = RewardEvidence{AttestedSolves: 3}
	h := NewHandler(store, coachingTestAuth{})
	now := time.Now()

	first, second := h.rewardEvidenceVersion(owner), h.rewardEvidenceVersion(owner)
	h.replaceRewardEvidence(owner, second, now, RewardEvidence{AttestedSolves: 2})
	h.replaceRewardEvidence(owner, first, now, RewardEvidence{AttestedSolves: 1})
	got, err := h.cachedRewardEvidence(context.Background(), store, owner, now)
	if err != nil {
		t.Fatal(err)
	}
	if got.AttestedSolves != 3 {
		t.Fatalf("evidence=%+v, want a fresh read after overlapping recomputes", got)
	}
}

func TestRewardsAfterARecomputeAreServedFromItsEvidence(t *testing.T) {
	store := &blockingRewardStore{rewardTestStore: newRewardTestStore()}
	learner := signedInLearner()
	store.evidence[learner.ID] = RewardEvidence{SolvedProblems: 7}
	mux := newRewardsMux(store, learner)

	serveRewards(t, mux, http.MethodGet, "/api/learning/rewards", "")
	store.evidence[learner.ID] = RewardEvidence{SolvedProblems: 8}
	postRecompute(t, mux, `{}`)
	rec := serveRewards(t, mux, http.MethodGet, "/api/learning/rewards", "")
	if !strings.Contains(rec.Body.String(), `"solvedProblems":8`) {
		t.Fatalf("a read after the recompute = %s, want its evidence", rec.Body.String())
	}
	if store.calls != 2 {
		t.Fatalf("evidence was read %d times, want 2 (the first read and the recompute)", store.calls)
	}
}

func TestRewardEvidenceCacheIgnoresOtherOwnerInvalidation(t *testing.T) {
	const owner = "owner-1"
	store := &blockingRewardStore{
		rewardTestStore: newRewardTestStore(),
		started:         make(chan struct{}),
		release:         make(chan struct{}),
		block:           true,
	}
	store.evidence[owner] = RewardEvidence{AttestedSolves: 1}
	h := NewHandler(store, coachingTestAuth{})
	now := time.Now().UTC()
	type result struct {
		evidence RewardEvidence
		err      error
	}
	done := make(chan result, 1)
	go func() {
		evidence, err := h.cachedRewardEvidence(context.Background(), store, owner, now)
		done <- result{evidence, err}
	}()
	<-store.started
	h.replaceRewardEvidence("owner-2", h.rewardEvidenceVersion("owner-2"), now, RewardEvidence{})
	close(store.release)
	got := <-done
	if got.err != nil || got.evidence.AttestedSolves != 1 {
		t.Fatalf("evidence=%+v, err=%v", got.evidence, got.err)
	}
	if _, err := h.cachedRewardEvidence(context.Background(), store, owner, now); err != nil {
		t.Fatal(err)
	}
	store.mu.Lock()
	calls := store.calls
	store.mu.Unlock()
	if calls != 1 {
		t.Fatalf("other owner's invalidation triggered %d evidence reads, want 1", calls)
	}
}

func TestRewardEvidenceCacheCoalescesConcurrentLoads(t *testing.T) {
	const owner = "owner-1"
	store := &blockingRewardStore{
		rewardTestStore: newRewardTestStore(),
		started:         make(chan struct{}),
		release:         make(chan struct{}),
		block:           true,
	}
	store.evidence[owner] = RewardEvidence{AttestedSolves: 3}
	h := NewHandler(store, coachingTestAuth{})
	now := time.Now()
	var readers sync.WaitGroup
	for range 24 {
		readers.Add(1)
		go func() {
			defer readers.Done()
			evidence, err := h.cachedRewardEvidence(context.Background(), store, owner, now)
			if err != nil || evidence.AttestedSolves != 3 {
				t.Errorf("evidence=%+v err=%v", evidence, err)
			}
		}()
	}
	<-store.started
	time.Sleep(20 * time.Millisecond)
	close(store.release)
	readers.Wait()
	store.mu.Lock()
	calls := store.calls
	store.mu.Unlock()
	if calls != 1 {
		t.Fatalf("concurrent misses made %d store calls, want 1", calls)
	}
}

func TestRewardEvidenceCacheRefreshesAcrossUTCDay(t *testing.T) {
	const owner = "owner-1"
	store := &blockingRewardStore{rewardTestStore: newRewardTestStore()}
	store.evidence[owner] = RewardEvidence{AttestedSolves: 1}
	h := NewHandler(store, coachingTestAuth{})
	beforeMidnight := time.Now().UTC().Truncate(24 * time.Hour).Add(24*time.Hour - time.Second)
	if _, err := h.cachedRewardEvidence(context.Background(), store, owner, beforeMidnight); err != nil {
		t.Fatal(err)
	}
	store.evidence[owner] = RewardEvidence{AttestedSolves: 2}
	got, err := h.cachedRewardEvidence(context.Background(), store, owner, beforeMidnight.Add(2*time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if got.AttestedSolves != 2 || store.calls != 2 {
		t.Fatalf("UTC day rollover served stale evidence: evidence=%+v calls=%d", got, store.calls)
	}
}
