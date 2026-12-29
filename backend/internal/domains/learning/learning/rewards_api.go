package learning

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const rewardsEvidenceTTL = 60 * time.Second

type rewardsEvidenceCacheEntry struct {
	at       time.Time
	evidence RewardEvidence
}

var errRewardEvidenceRetry = errors.New("reward evidence load invalidated or canceled")

func (h *Handler) cachedRewardEvidence(
	ctx context.Context,
	store RewardStore,
	owner string,
	now time.Time,
) (RewardEvidence, error) {
	if h == nil {
		return store.RewardEvidence(ctx, owner, now)
	}
	c := &h.rewardsEvidenceCache
	day := now.UTC().Format("2006-01-02")
	for {
		if err := ctx.Err(); err != nil {
			return RewardEvidence{}, err
		}
		c.mu.Lock()
		if entry, ok := c.byOwner[owner]; ok && now.Sub(entry.at) < rewardsEvidenceTTL &&
			entry.at.UTC().Format("2006-01-02") == day {
			c.mu.Unlock()
			return entry.evidence, nil
		}
		gen := c.versions.currentLocked(&c.mu, owner, rewardsEvidenceTTL)
		c.mu.Unlock()

		key := strconv.FormatUint(gen, 10) + "\x00" + owner + "\x00" + day
		flight := c.flights.DoChan(key, func() (any, error) {
			c.mu.Lock()
			if !c.versions.matchesLocked(owner, gen) {
				c.mu.Unlock()
				return nil, errRewardEvidenceRetry
			}
			if entry, ok := c.byOwner[owner]; ok && now.Sub(entry.at) < rewardsEvidenceTTL &&
				entry.at.UTC().Format("2006-01-02") == day {
				c.mu.Unlock()
				return entry.evidence, nil
			}
			c.mu.Unlock()

			evidence, err := store.RewardEvidence(ctx, owner, now)
			if err != nil {
				if ctx.Err() != nil {
					return nil, errRewardEvidenceRetry
				}
				return nil, err
			}
			c.mu.Lock()
			defer c.mu.Unlock()
			if !c.versions.matchesLocked(owner, gen) {
				return nil, errRewardEvidenceRetry
			}
			h.keepRewardEvidenceLocked(owner, now, evidence)
			return evidence, nil
		})
		select {
		case <-ctx.Done():
			return RewardEvidence{}, ctx.Err()
		case result := <-flight:
			if errors.Is(result.Err, errRewardEvidenceRetry) {
				continue
			}
			if result.Err != nil {
				return RewardEvidence{}, result.Err
			}
			return result.Val.(RewardEvidence), nil
		}
	}
}

func (h *Handler) keepRewardEvidenceLocked(owner string, now time.Time, evidence RewardEvidence) {
	c := &h.rewardsEvidenceCache
	if c.byOwner == nil {
		c.byOwner = map[string]rewardsEvidenceCacheEntry{}
	}
	expiry := func(e rewardsEvidenceCacheEntry) time.Time { return e.at.Add(rewardsEvidenceTTL) }
	evictForInsert(c.byOwner, owner, now, expiry)
	c.byOwner[owner] = rewardsEvidenceCacheEntry{at: now, evidence: evidence}
	scheduleCachePrune(&c.pruner, &c.mu, &c.byOwner, expiry)
}

// rewardEvidenceVersion is taken before a recompute reads evidence, for
// replaceRewardEvidence.
func (h *Handler) rewardEvidenceVersion(owner string) uint64 {
	c := &h.rewardsEvidenceCache
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.versions.currentLocked(&c.mu, owner, rewardsEvidenceTTL)
}

// replaceRewardEvidence serves the evidence a recompute just read to the reads
// that follow it. Loads still in flight are older and are discarded. If another
// recompute finished since version was taken, neither result is kept.
func (h *Handler) replaceRewardEvidence(owner string, version uint64, now time.Time, evidence RewardEvidence) {
	c := &h.rewardsEvidenceCache
	c.mu.Lock()
	defer c.mu.Unlock()
	unchanged := c.versions.matchesLocked(owner, version)
	c.versions.advanceLocked(&c.mu, owner, time.Now(), rewardsEvidenceTTL)
	delete(c.byOwner, owner)
	if unchanged {
		h.keepRewardEvidenceLocked(owner, now, evidence)
	}
}

// xpAwards is the whole XP economy, server-side. Nothing on the request names a
// source or an amount any more: the server derives which sources today's rows
// support (RewardEvidence.TodaySources) and looks the amount up here. The
// ledger's (profile, day, source) primary key then caps each source at once per
// UTC day even if the recompute is called after every solve.
var xpAwards = map[string]int{
	"problem_solved":    20,
	"daily_challenge":   25,
	"review_session":    10,
	"lesson_read":       5,
	"checkpoint_passed": 15,
}

// AchievementDTO is one badge from the learning catalog. EarnedAt is nil for a
// badge the learner has not unlocked — the wall shows the whole set so progress
// is legible, which is the point of a badge wall.
type AchievementDTO struct {
	ID          string     `json:"id"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Icon        string     `json:"icon"`
	Points      int        `json:"points"`
	SortOrder   int        `json:"sortOrder"`
	EarnedAt    *time.Time `json:"earnedAt,omitempty"`
	// Progress and Threshold are the counter behind the badge and the value it
	// has to reach, filled in by attachProgress from the same rule table that
	// grants it. Both absent means no rule governs this badge, which is the only
	// honest way to say "no distance to report".
	Progress  *int `json:"progress,omitempty"`
	Threshold *int `json:"threshold,omitempty"`
}

// XPEventDTO is one row of the idempotency ledger.
type XPEventDTO struct {
	Day    string `json:"day"`
	Source string `json:"source"`
	Amount int    `json:"amount"`
}

// RewardEvidence is everything the server can say about a learner from rows it
// owns. It is the ONLY input to a grant: no field here can be set by a request,
// which is what makes the badge wall unforgeable by a crafted POST.
//
// Trust is not uniform across these counters and the field names say so.
// AttestedSolves counts problem_progress.run_passed, which only the profile-bound
// runner HMAC path in trust.go can set.
// SolvedProblems still reports run_passed OR mastered for UI distance, but
// solve/topic badge rules read AttestedSolves / run_passed-only topic mastery
// so a sync push of mastered:true cannot mint the ladder.
type RewardEvidence struct {
	SolvedProblems int `json:"solvedProblems"`
	// AttestedSolves counts problems with a verified run that was not assisted
	// (verified after the learner viewed the reference solution).
	AttestedSolves   int `json:"attestedSolves"`
	DailyCompletions int `json:"dailyCompletions"`
	DailyStreak      int `json:"dailyStreak"`
	// StudyDayStreak counts consecutive UTC days with a server-stamped attempt or
	// daily completion. It deliberately ignores the study_events activity days the
	// client pushes: those carry a client-chosen date, so a streak built on them
	// would be a streak the client wrote.
	StudyDayStreak int `json:"studyDayStreak"`
	// BestStudyDayStreak is the longest such run in the scanned window. The
	// certification rules threshold the BEST run (certifications/rules.go), not
	// the current one, so a finished streak still satisfies them.
	BestStudyDayStreak int `json:"bestStudyDayStreak"`
	// ReviewReps counts spaced re-reviews: graded reviews of a card that was
	// already graded, at most one per card per UTC day, plus memory-house
	// scheduler evidence. Neither sum(review_schedule.reps) nor a first grade
	// counts; both are one cheap request per new card.
	ReviewReps int `json:"reviewReps"`
	// CoursesCompleted counts courses whose course evidence is complete
	// (course_evidence.go, the same rule as completion and track credentials).
	// Enrollment completed_at is client-mirrored and ignored on sync.
	CoursesCompleted int `json:"coursesCompleted"`
	TopicsMastered   int `json:"topicsMastered"`
	// LateNightUTC is true when an attempt landed between 00:00 and 04:00 UTC.
	// The server does not know what midnight means where the learner is, so the
	// badge copy names UTC (migration 136) rather than implying local time.
	LateNightUTC bool `json:"lateNightUtc"`
	// TodaySources are the xpAwards keys today's rows support, sorted.
	TodaySources []string `json:"todaySources"`
}

// RewardsDTO is the learner's standing: the same profiles.xp and generated
// level the arcade writes, plus the learning badge wall and the evidence that
// wall was derived from, so the UI can show "12 / 50" rather than a locked box
// with no distance to it.
type RewardsDTO struct {
	XP           int              `json:"xp"`
	Level        int              `json:"level"`
	Achievements []AchievementDTO `json:"achievements"`
	RecentXP     []XPEventDTO     `json:"recentXp"`
	Evidence     *RewardEvidence  `json:"evidence,omitempty"`
}

// achievementRules is the entire grant policy for the Learn badge catalog
// seeded by migration 135. Every rule reads RewardEvidence and nothing else, so
// the only way to add a badge is to add a counter the server can compute. An id
// absent from this table can never be granted, and the catalog join inside
// AwardAchievements is a second gate behind it.
//
// Each rule is a counter and the threshold it has to reach, rather than an
// opaque predicate, so "earned" and "how far off is it" come from the same
// number. A client that wanted to show distance-to-badge would otherwise have to
// restate these thresholds and drift out of sync with the grant policy the
// moment one changed.
var achievementRules = []struct {
	id   string
	have func(RewardEvidence) int
	need int
}{
	{"learn-first-solve", func(e RewardEvidence) int { return e.AttestedSolves }, 1},
	{"learn-ten-solves", func(e RewardEvidence) int { return e.AttestedSolves }, 10},
	{"learn-fifty-solves", func(e RewardEvidence) int { return e.AttestedSolves }, 50},
	{"learn-streak-7", func(e RewardEvidence) int { return e.StudyDayStreak }, 7},
	{"learn-streak-30", func(e RewardEvidence) int { return e.StudyDayStreak }, 30},
	{"learn-streak-100", func(e RewardEvidence) int { return e.StudyDayStreak }, 100},
	{"learn-daily-first", func(e RewardEvidence) int { return e.DailyCompletions }, 1},
	{"learn-daily-30", func(e RewardEvidence) int { return e.DailyCompletions }, 30},
	{"learn-review-100", func(e RewardEvidence) int { return e.ReviewReps }, 100},
	{"learn-course-clear", func(e RewardEvidence) int { return e.CoursesCompleted }, 1},
	{"learn-topic-master", func(e RewardEvidence) int { return e.TopicsMastered }, 1},
	{"learn-night-owl", func(e RewardEvidence) int { return boolCount(e.LateNightUTC) }, 1},
}

// boolCount lets a yes/no condition sit in the same counter/threshold shape as
// the rest of the table. Night owl has no meaningful "3 of 5".
func boolCount(v bool) int {
	if v {
		return 1
	}
	return 0
}

// earnedAchievements returns the badge ids the evidence supports, in catalog
// order. Already-unlocked ids stay in the list: the insert is idempotent, so
// filtering them here would cost a read to learn what the write already knows.
func earnedAchievements(evidence RewardEvidence) []string {
	out := make([]string, 0, len(achievementRules))
	for _, rule := range achievementRules {
		if rule.have(evidence) >= rule.need {
			out = append(out, rule.id)
		}
	}
	return out
}

// attachProgress stamps each badge with the counter behind it and the threshold
// it has to reach. Only badges this table governs get one — a badge the catalog
// carries but no rule grants has no honest progress to report, and sending 0/0
// would render as a bar that can never move.
func attachProgress(achievements []AchievementDTO, evidence RewardEvidence) {
	byID := make(map[string]int, len(achievementRules))
	for i, rule := range achievementRules {
		byID[rule.id] = i
	}
	for i := range achievements {
		idx, governed := byID[achievements[i].ID]
		if !governed {
			continue
		}
		rule := achievementRules[idx]
		// Clamp so an unlocked badge never reads "63 / 50": the wall is showing
		// distance to a threshold, not a lifetime total.
		have := min(rule.have(evidence), rule.need)
		achievements[i].Progress = &have
		achievements[i].Threshold = &rule.need
	}
}

// RewardStore is the optional persistence surface for XP and achievements. It
// extends the tables 001_arcade_schema.sql already defines rather than standing
// up a second economy beside them.
type RewardStore interface {
	// AwardXP inserts one ledger row for (owner, day, source) and rolls the
	// amount into profiles.xp. It returns the amount actually awarded — zero when
	// the day/source pair was already claimed.
	AwardXP(ctx context.Context, ownerID string, day time.Time, source string, amount int) (int, error)
	// AwardAchievements unlocks learning-scoped badges, returning the ids that
	// were newly unlocked by this call.
	AwardAchievements(ctx context.Context, ownerID string, ids []string) ([]string, error)
	// Rewards reads the learner's totals, badge wall and recent ledger.
	Rewards(ctx context.Context, ownerID string, recentDays int) (RewardsDTO, error)
	// RewardEvidence derives, from server-owned rows only, everything a grant is
	// allowed to depend on.
	RewardEvidence(ctx context.Context, ownerID string, now time.Time) (RewardEvidence, error)
}

// rewardDayXPBatcher awards multiple XP sources for one day in a single
// transaction (optional; production repository implements it).
type rewardDayXPBatcher interface {
	AwardDayXP(ctx context.Context, ownerID string, day time.Time, sources map[string]int) (int, error)
}

// rewardLedgerWindow is how much of the XP ledger the read endpoint returns:
// enough for "what did I earn this week" without paging.
const rewardLedgerWindow = 14

func (h *Handler) registerRewardRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization), httproute.Access(httproute.User))
	saved.HandleFunc("GET /api/learning/rewards", h.learnGated(h.handleGetRewards))
	saved.HandleFunc("POST /api/learning/rewards/recompute", h.learnGated(h.handleRecomputeRewards))
}

func (h *Handler) rewardStore(w http.ResponseWriter) (RewardStore, bool) {
	return storeOrUnavailable[RewardStore](h, w, "rewards unavailable")
}

// readRewards loads the standing and normalizes the slices so the JSON never
// carries a null where the client expects an array.
func readRewards(
	ctx context.Context, store RewardStore, owner string, evidence RewardEvidence,
) (RewardsDTO, error) {
	rewards, err := store.Rewards(ctx, owner, rewardLedgerWindow)
	if err != nil {
		return RewardsDTO{}, err
	}
	if rewards.Achievements == nil {
		rewards.Achievements = []AchievementDTO{}
	}
	if rewards.RecentXP == nil {
		rewards.RecentXP = []XPEventDTO{}
	}
	if evidence.TodaySources == nil {
		evidence.TodaySources = []string{}
	}
	attachProgress(rewards.Achievements, evidence)
	rewards.Evidence = &evidence
	return rewards, nil
}

func (h *Handler) handleGetRewards(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.rewardStore(w)
	if !ok {
		return
	}
	// The read grants nothing; it reports the evidence the recompute would act
	// on so the wall can render distance-to-badge.
	evidence, err := h.cachedRewardEvidence(r.Context(), store, owner, time.Now().UTC())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	rewards, err := readRewards(r.Context(), store, owner, evidence)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, rewards)
}

// recomputeRewards is the entire grant path: derive evidence, award the XP
// sources today's rows support, unlock the badges the counters support.
// Idempotent by construction — the XP ledger key and the achievement primary
// key each absorb a replay — so it is safe to call on sign-in and after a solve.
func recomputeRewards(
	ctx context.Context,
	store RewardStore,
	owner string,
	now time.Time,
) (RewardEvidence, int, []string, error) {
	evidence, err := store.RewardEvidence(ctx, owner, now)
	if err != nil {
		return RewardEvidence{}, 0, nil, err
	}
	day := utcDay(now)
	sources := make(map[string]int)
	for _, source := range evidence.TodaySources {
		amount, known := xpAwards[source]
		if !known {
			continue
		}
		sources[source] = amount
	}
	awarded := 0
	if batcher, ok := store.(rewardDayXPBatcher); ok {
		n, err := batcher.AwardDayXP(ctx, owner, day, sources)
		if err != nil {
			return RewardEvidence{}, 0, nil, err
		}
		awarded = n
	} else {
		for source, amount := range sources {
			n, err := store.AwardXP(ctx, owner, day, source, amount)
			if err != nil {
				return RewardEvidence{}, 0, nil, err
			}
			awarded += n
		}
	}
	unlocked, err := store.AwardAchievements(ctx, owner, earnedAchievements(evidence))
	if err != nil {
		return RewardEvidence{}, 0, nil, err
	}
	if unlocked == nil {
		unlocked = []string{}
	}
	return evidence, awarded, unlocked, nil
}

// handleRecomputeRewards re-evaluates the learner's rewards from server data.
//
// The request body is never read, and that is the point of this endpoint. Its
// predecessor took `{"source": …, "achievementIds": […]}` and believed both, so
// a signed-in caller could unlock every badge — "Solved 50 problems" included —
// with one request, and mint XP by naming a source they had not earned. Nothing
// a client can put on the wire reaches a grant now.
func (h *Handler) handleRecomputeRewards(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.rewardStore(w)
	if !ok {
		return
	}
	var (
		evidence RewardEvidence
		awarded  int
		unlocked []string
		rewards  RewardsDTO
	)
	recompute := func(ctx context.Context) error {
		var err error
		now, version := time.Now().UTC(), h.rewardEvidenceVersion(owner)
		evidence, awarded, unlocked, err = recomputeRewards(ctx, store, owner, now)
		if err != nil {
			return err
		}
		h.replaceRewardEvidence(owner, version, now, evidence)
		rewards, err = readRewards(ctx, store, owner, evidence)
		return err
	}
	var err error
	if locker, ok := store.(checkpointGradeLocker); ok {
		err = locker.WithCheckpointGradeLock(r.Context(), owner, "rewards:recompute", recompute)
	} else {
		err = recompute(r.Context())
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, rewardsRecomputeResponse{
		XPAwarded:    awarded,
		Unlocked:     unlocked,
		XP:           rewards.XP,
		Level:        rewards.Level,
		Achievements: rewards.Achievements,
		RecentXP:     rewards.RecentXP,
		Evidence:     rewards.Evidence,
	})
}
