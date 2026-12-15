package learning

import (
	"context"
	"errors"
	"hash/fnv"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// dayLayout is the wire format for a challenge date. Dates here are always
	// UTC calendar days, never a device's local calendar.
	dayLayout = "2006-01-02"
	// maxDailyHistory is how many past completions the GET returns — enough for
	// a month grid plus the previous month's tail.
	maxDailyHistory = 60
	// dailyStreakScan bounds the completion scan behind the streak. A streak
	// longer than this is capped, which is a good problem to have.
	dailyStreakScan = 400
	// maxDailyPoolSize bounds the eligible-item scan. The free pool is a few
	// hundred items; the cap only exists so a runaway catalog cannot turn the
	// first request of the day into a full-table read.
	maxDailyPoolSize = 2000
	// maxDailyItemID mirrors learning_daily_completions.item_id's length check.
	maxDailyItemID = 200
)

var errNoDailyPool = errors.New("no daily challenge pool")

// errDailyNotSolvedMessage is the 409 body. It names the precondition rather
// than the failure so the client can render something a learner can act on.
const errDailyNotSolvedMessage = "solve today's challenge before completing it"

// DailyCompletionDTO is one learner's completion of one day's challenge.
type DailyCompletionDTO struct {
	Date        string    `json:"date"`
	ItemID      string    `json:"itemId"`
	CompletedAt time.Time `json:"completedAt"`
}

// DailyChallengeStore is the optional persistence surface for the daily
// challenge. Kept off the legacy learner Store so narrow test doubles that
// embed Store keep compiling.
type DailyChallengeStore interface {
	// FreeDailyPool returns the catalog item ids eligible to be a daily, in a
	// stable order. Only non-paywalled problems belong here: a paywalled daily
	// would dead-end every free learner at the Store.
	FreeDailyPool(ctx context.Context, limit int) ([]string, error)
	// DailyChallenge returns the item already claimed for `date`, or "" when the
	// day is unclaimed.
	DailyChallenge(ctx context.Context, date time.Time) (string, error)
	// EnsureDailyChallenge claims day `date` for `itemID` if it is unclaimed and
	// returns whatever item the day actually holds, so two concurrent first
	// requests agree.
	EnsureDailyChallenge(ctx context.Context, date time.Time, itemID string) (string, error)
	// CompleteDailyChallenge records the owner's completion, reporting whether
	// this call is the one that created it.
	CompleteDailyChallenge(
		ctx context.Context, ownerID string, date time.Time, itemID string,
	) (bool, error)
	// ListDailyCompletions returns the owner's completions newest day first.
	ListDailyCompletions(ctx context.Context, ownerID string, limit int) ([]DailyCompletionDTO, error)
	// DailySolveEvidence reports whether the server's own rows show the owner
	// working `itemID` to a pass on the UTC day `date`. It is the precondition
	// for recording a completion: without it a bare POST advanced a streak.
	DailySolveEvidence(
		ctx context.Context, ownerID, itemID string, date time.Time,
	) (bool, error)
}

func (h *Handler) registerDailyChallengeRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Free())
	free.HandleFunc("GET /api/learning/daily", h.learnGated(h.handleGetDailyChallenge))
	saved.HandleFunc("POST /api/learning/daily/complete", h.learnGated(h.handleCompleteDailyChallenge))
}

func (h *Handler) dailyChallengeStore(w http.ResponseWriter) (DailyChallengeStore, bool) {
	return storeOrUnavailable[DailyChallengeStore](h, w, "daily challenge unavailable")
}

// pickDailyItem chooses the day's item from an ordered pool. It is a pure
// function of the UTC date, so every learner on every device gets the same one
// and the pick does not move when a learner's own progress or entitlements do —
// the exact inverse of the client-side pick it replaces.
func pickDailyItem(pool []string, date time.Time) (string, error) {
	if len(pool) == 0 {
		return "", errNoDailyPool
	}
	h := fnv.New64a()
	_, _ = h.Write([]byte("linear-learn:daily:"))
	_, _ = h.Write([]byte(utcDay(date).Format(dayLayout)))
	return pool[int(h.Sum64()%uint64(len(pool)))], nil
}

// dailyState is the shared body of both daily endpoints.
type dailyState struct {
	Date        string               `json:"date"`
	ItemID      string               `json:"itemId"`
	Completed   bool                 `json:"completed"`
	Streak      int                  `json:"streak"`
	BestStreak  int                  `json:"bestStreak"`
	TotalDays   int                  `json:"totalDays"`
	CompletedAt *time.Time           `json:"completedAt,omitempty"`
	History     []DailyCompletionDTO `json:"history"`
}

func buildDailyState(
	today time.Time,
	itemID string,
	completions []DailyCompletionDTO,
) dailyState {
	day := utcDay(today)
	days := make([]time.Time, 0, len(completions))
	for _, c := range completions {
		parsed, err := time.Parse(dayLayout, c.Date)
		if err != nil {
			continue
		}
		days = append(days, parsed)
	}
	// Streak arithmetic runs over the whole scan window; only the returned
	// history is trimmed, so a long streak is never truncated into a short one.
	state := dailyState{
		Date:       day.Format(dayLayout),
		ItemID:     itemID,
		Streak:     dailyStreak(days, day),
		BestStreak: bestDailyStreak(days),
		TotalDays:  len(days),
		History:    trimDailyHistory(completions),
	}
	if state.History == nil {
		state.History = []DailyCompletionDTO{}
	}
	for i := range completions {
		if completions[i].Date == state.Date {
			state.Completed = true
			at := completions[i].CompletedAt
			state.CompletedAt = &at
			break
		}
	}
	return state
}

// todaysChallenge resolves (and, on the first request of the day, claims) the
// day's item. A pool the server cannot supply is NOT an error: the endpoint
// answers with an empty itemId and the client keeps its offline pick.
//
// The already-claimed day is read first and short-circuits: this runs on every
// dashboard load, and once the day is decided there is nothing to gain from
// re-scanning the catalog pool — or from turning a read into a write.
func (h *Handler) todaysChallenge(
	ctx context.Context,
	store DailyChallengeStore,
	day time.Time,
) (string, error) {
	if claimed, err := store.DailyChallenge(ctx, day); err == nil && claimed != "" {
		return canonicalItemID(claimed), nil
	} else if err != nil {
		return "", err
	}
	pool, err := store.FreeDailyPool(ctx, maxDailyPoolSize)
	if err != nil {
		// Callers (handleGetDailyChallenge/handleCompleteDailyChallenge) log this
		// via httputil.LogAndWriteErr; logging here too would double every
		// failure in Sentry/stdout.
		return "", err
	}
	candidate, err := pickDailyItem(pool, day)
	if err != nil {
		// Empty pool is a valid unseeded catalog state.
		candidate = ""
	}
	itemID, err := store.EnsureDailyChallenge(ctx, day, candidate)
	if err != nil {
		return "", err
	}
	return itemID, nil
}

func (h *Handler) handleGetDailyChallenge(w http.ResponseWriter, r *http.Request) {
	var owner string
	if entitlement.FreeLearningPolicy(r.Context(), h.engine) {
		viewer := h.optionalViewer(r)
		if h.canSavePersonalization(r.Context(), viewer) {
			owner = viewer.ID
		}
	} else {
		var ok bool
		owner, ok = h.owner(w, r)
		if !ok {
			return
		}
	}
	store, ok := h.dailyChallengeStore(w)
	if !ok {
		return
	}
	day := utcDay(time.Now())
	itemID, err := h.todaysChallenge(r.Context(), store, day)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "daily challenge unavailable")
		return
	}
	var completions []DailyCompletionDTO
	if owner != "" {
		completions, err = store.ListDailyCompletions(r.Context(), owner, dailyStreakScan)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
	}
	state := buildDailyState(day, itemID, completions)
	httputil.WriteJSON(w, http.StatusOK, state)
}

// dailyCompletionGrace is how long after UTC midnight a completion may still
// land on the previous day: a solve at 23:59:50 whose POST arrives at 00:00:05
// would otherwise be checked against the new day's item and lose the streak.
const dailyCompletionGrace = 10 * time.Minute

// previousDailyInGrace reports the previous UTC day and its claimed item when
// now is within dailyCompletionGrace of midnight and the owner has solve
// evidence for that item from that day.
func previousDailyInGrace(
	ctx context.Context, store DailyChallengeStore, owner string, now time.Time,
) (time.Time, string, bool, error) {
	day := utcDay(now)
	if now.Sub(day) >= dailyCompletionGrace {
		return time.Time{}, "", false, nil
	}
	prevDay := day.AddDate(0, 0, -1)
	prevItem, err := store.DailyChallenge(ctx, prevDay)
	prevItem = canonicalItemID(prevItem)
	if err != nil || prevItem == "" {
		return time.Time{}, "", false, err
	}
	solved, err := store.DailySolveEvidence(ctx, owner, prevItem, prevDay)
	if err != nil || !solved {
		return time.Time{}, "", false, err
	}
	return prevDay, prevItem, true, nil
}

func (h *Handler) handleCompleteDailyChallenge(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.dailyChallengeStore(w)
	if !ok {
		return
	}
	// The body is accepted but the DATE never is: the completion date is always
	// the server's current UTC day. A client-chosen date is exactly the backfill
	// hole 129_daily_challenge_attempts.sql documents for the arcade daily.
	var body struct {
		ItemID string `json:"itemId"`
	}
	// The body is optional: an empty POST is the common case, so a missing body
	// must not be a 400 the client cannot act on.
	if !decodeOptional(w, r, &body) {
		return
	}
	now := time.Now()
	day := utcDay(now)
	itemID, err := h.todaysChallenge(r.Context(), store, day)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "daily challenge unavailable")
		return
	}
	if itemID == "" {
		// No server pick today: fall back to the client's offline pick so an
		// unseeded catalog cannot cost the learner their streak. It lands on the
		// learner's OWN completion row only — the shared day row is claimed with a
		// placeholder — so one client cannot name everybody's daily, and the
		// evidence check below still has to pass against whatever it names.
		itemID = canonicalItemID(stripNUL(body.ItemID))
		if len(itemID) > maxDailyItemID {
			httputil.WriteErr(w, http.StatusBadRequest, "itemId too long")
			return
		}
	}
	if itemID == "" {
		// Neither a server pick nor a client one: there is nothing to check the
		// solve against, and a completion of "no item" is exactly the bare POST
		// this endpoint no longer accepts.
		httputil.WriteErr(w, http.StatusBadRequest, "itemId required")
		return
	}
	// The completion is a claim about work, so it needs the work behind it. The
	// endpoint used to record a streak day for any POST at all.
	solved, err := store.DailySolveEvidence(r.Context(), owner, itemID, day)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !solved {
		prevDay, prevItem, ok, err := previousDailyInGrace(r.Context(), store, owner, now)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if !ok {
			httputil.WriteErr(w, http.StatusConflict, errDailyNotSolvedMessage)
			return
		}
		day, itemID = prevDay, prevItem
	}
	created, err := store.CompleteDailyChallenge(r.Context(), owner, day, itemID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if created {
		h.recordActivityDay(r.Context(), owner, ActivityDaily)
	}
	completions, err := store.ListDailyCompletions(r.Context(), owner, dailyStreakScan)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	state := buildDailyState(day, itemID, completions)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"date":        state.Date,
		"itemId":      state.ItemID,
		"completed":   true,
		"alreadyDone": !created,
		"streak":      state.Streak,
		"bestStreak":  state.BestStreak,
		"totalDays":   state.TotalDays,
		"completedAt": state.CompletedAt,
		"history":     state.History,
	})
}

// trimDailyHistory keeps the response small while the streak math still runs
// over the full scan window.
func trimDailyHistory(completions []DailyCompletionDTO) []DailyCompletionDTO {
	if len(completions) <= maxDailyHistory {
		return completions
	}
	return completions[:maxDailyHistory]
}
