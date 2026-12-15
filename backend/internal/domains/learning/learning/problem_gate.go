package learning

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// LearningProblemGate reports whether the catalog paywall bars a learner from a
// problem, keyed by problem id. Satisfied by *content.Handler.
type LearningProblemGate interface {
	ProblemLockedForProfile(ctx context.Context, p *identitykit.Profile, problemID string) bool
	ProblemsLockedForProfile(ctx context.Context, p *identitykit.Profile, problemIDs []string) map[string]bool
}

// checkedProblemGate is the optional half of LearningProblemGate that reports
// an unreadable source instead of folding it into "locked". Satisfied by
// *content.Handler.
type checkedProblemGate interface {
	ProblemsLockedForProfileChecked(ctx context.Context, p *identitykit.Profile, problemIDs []string) (map[string]bool, error)
}

// errProblemGateUnavailable means a catalog gate (problem- or item-keyed)
// could not decide. A learner-state read answers 503 on it: the client keeps
// its local copy on a failed pull, but replaces it with whatever a 200 carries,
// so an outage folded into "locked" emptied the learner's progress and review
// deck on the device.
var errProblemGateUnavailable = errors.New("catalog access unavailable")

// problemLockVerdicts is ProblemsLockedForProfile for read paths: a gate that
// can tell an outage from a lock reports it as errProblemGateUnavailable.
func (h *Handler) problemLockVerdicts(
	ctx context.Context, p *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	if checked, ok := h.problemGate.(checkedProblemGate); ok {
		locked, err := checked.ProblemsLockedForProfileChecked(ctx, p, ids)
		if err != nil {
			return nil, fmt.Errorf("%w: %w", errProblemGateUnavailable, err)
		}
		return locked, nil
	}
	return h.problemGate.ProblemsLockedForProfile(ctx, p, ids), nil
}

// writeReadErr answers a failed learner-state read: 503 when the catalog gate
// could not decide, otherwise the caller's status and message.
func (h *Handler) writeReadErr(w http.ResponseWriter, r *http.Request, err error, status int, publicMsg string) {
	if errors.Is(err, errProblemGateUnavailable) {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	h.writeErr(w, r, err, status, publicMsg)
}

const memoryHouseTwoPointersAccessItem = "two-sum-sorted"

// catalogAccessItemID maps server-owned evidence namespaces back to the catalog
// item whose access they represent. Unknown namespaces remain unknown and are
// therefore refused by the fail-closed gate. The Memory House two-pointers
// locus is the one retired locus learners hold rows for.
func catalogAccessItemID(itemID string) string {
	if itemID == memoryHouseProblemPrefix+"two-pointers" {
		return memoryHouseTwoPointersAccessItem
	}
	return itemID
}

// gatedProgressIDs lists the ids in a progress batch that the catalog paywall
// can decide. Dojo aggregate rows (`dojo:<gameId>`) are not among them.
//
// The Dojo hub mirrors one row per game into the shared progress table, as
// counters of the learner's own play for cross-device restore. They name no
// catalog problem, so the gate used to see an id with no placement and lock it:
// PUT /api/progress answered 200 and stored nothing, and GET hid the rows, for
// every account that does not bypass the catalog. The catalog gate does not
// apply to these rows; canSyncDojoProgress checks the personalization grant.
// The rows latch no trusted field (stripClientProgressTrust runs on each push).
func gatedProgressIDs(ids []string) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		if !isDojoProgressID(id) {
			out = append(out, id)
		}
	}
	return out
}

func (h *Handler) canSyncDojoProgress(ctx context.Context, p *identitykit.Profile) bool {
	if h == nil || p == nil {
		return false
	}
	opts := tokenResolveOptions(p)
	if entitlementkit.Bypass(opts) {
		return true
	}
	if h.engine == nil {
		return false
	}
	resolved, err := h.engine.Resolve(ctx, opts)
	return err == nil && resolved != nil && resolved.HasFlag(entitlementkit.FlagPersonalization)
}

// dojoProgressCounter is the store read behind maxDojoProgressRows.
type dojoProgressCounter interface {
	CountDojoProgress(ctx context.Context, ownerID string) (int, error)
}

// capNewDojoRows holds an account to maxDojoProgressRows distinct dojo: rows.
//
// Taking the dojo namespace out of the catalog gate (gatedProgressIDs) also took
// away the only bound on how many distinct ids an account could create: every
// other stored progress id must be a placed problem, but any `dojo:<anything>`
// would otherwise become a row, up to maxProgressPush new ids per request. Rows
// the account already has always pass, so a full account keeps syncing the games
// it plays. Only ids beyond the ceiling are dropped, the way paywalled rows are
// dropped, not refused: the client mirrors its whole map on every push, so a 4xx
// would wedge sync for the legitimate rows riding in the same batch.
//
// stored is the account's existing rows among the ids in this push. The count
// is one read per push, and only when the push names a dojo id the account does
// not have yet. Concurrent pushes can each pass the count before either commits,
// so the ceiling can be overshot once by the requests in flight; after that the
// count holds every later push at the ceiling.
func (h *Handler) capNewDojoRows(
	ctx context.Context,
	owner string,
	rows []ProblemProgressDTO,
	stored map[string]ProblemProgressDTO,
) ([]ProblemProgressDTO, error) {
	fresh := map[string]struct{}{}
	for _, row := range rows {
		if !isDojoProgressID(row.ProblemID) {
			continue
		}
		if _, have := stored[row.ProblemID]; !have {
			fresh[row.ProblemID] = struct{}{}
		}
	}
	if len(fresh) == 0 {
		return rows, nil
	}
	held, err := h.countDojoProgress(ctx, owner)
	if err != nil {
		return nil, err
	}
	room := maxDojoProgressRows - held
	admitted := make(map[string]struct{}, len(fresh))
	kept := make([]ProblemProgressDTO, 0, len(rows))
	for _, row := range rows {
		if _, isNew := fresh[row.ProblemID]; isNew {
			if _, ok := admitted[row.ProblemID]; !ok {
				if room <= 0 {
					continue
				}
				room--
				admitted[row.ProblemID] = struct{}{}
			}
		}
		kept = append(kept, row)
	}
	return kept, nil
}

func (h *Handler) countDojoProgress(ctx context.Context, owner string) (int, error) {
	if counter, ok := h.repo.(dojoProgressCounter); ok {
		return counter.CountDojoProgress(ctx, owner)
	}
	// A store without the count (a test fake that implements only Store) falls
	// back to the capped full list, as existingProgressForSoftLatch does.
	rows, err := h.repo.ListProgress(ctx, owner, maxProgressPush)
	if err != nil {
		return 0, err
	}
	n := 0
	for _, row := range rows {
		if isDojoProgressID(row.ProblemID) {
			n++
		}
	}
	return n, nil
}

var _ dojoProgressCounter = (*Repository)(nil)

// SetProblemGate makes the evidence-writing endpoints honour the same paywall
// the read path applies.
//
// The read paths were already gated, but POST /api/learning/submissions and
// POST /api/learning/run-challenges take a client-supplied problemId and wrote
// solve evidence for it unconditionally — so a locked problem could still
// accrue submissions, pass rates, XP and credentials, making the paywall a
// suggestion rather than a gate.
func (h *Handler) SetProblemGate(gate LearningProblemGate) { h.problemGate = gate }

// problemLocked reports whether this caller may record evidence for a problem.
//
// A nil profile is an ANONYMOUS caller, and it is evaluated by the gate like any
// other. It used to short-circuit to "not locked", which made the guest limit a
// client-side courtesy: whatever the UI shows a signed-out visitor, the server
// accepted evidence for any problem id from a request that carried no profile.
// The gate resolves nil as a signed-out free viewer (content.resolveOpts), which
// is exactly the caller the curated free set clamps to the leading
// guestTasteCount problems.
//
// This is a tightening in every configuration: the removed branch only ever
// returned "open", so no caller that is refused now would have been refused
// before, and none that is allowed now was refused before.
//
// Fails CLOSED when no gate is wired — a missed SetProblemGate must not accept
// evidence for locked problems. Unit tests that need an open gate call
// SetProblemGate(openProblemGate{}).
func (h *Handler) problemLocked(ctx context.Context, p *identitykit.Profile, problemID string) bool {
	if h.problemGate == nil {
		return true
	}
	return h.problemGate.ProblemLockedForProfile(ctx, p, problemID)
}

// accessibleReviewCards keeps review-derived read surfaces inside the same
// catalog boundary as review writes. A missing gate or an incomplete verdict
// map is treated as locked so due queues and recommendations never disclose a
// problem the caller cannot open.
func (h *Handler) accessibleReviewCards(
	ctx context.Context,
	p *identitykit.Profile,
	cards []ReviewCardDTO,
) ([]ReviewCardDTO, error) {
	if len(cards) == 0 || h.problemGate == nil {
		return []ReviewCardDTO{}, nil
	}
	ids := make([]string, len(cards))
	for i, card := range cards {
		ids[i] = catalogAccessItemID(card.ProblemID)
	}
	locked, err := h.problemLockVerdicts(ctx, p, ids)
	if err != nil {
		return nil, err
	}
	out := make([]ReviewCardDTO, 0, len(cards))
	for _, card := range cards {
		isLocked, known := locked[catalogAccessItemID(card.ProblemID)]
		if known && !isLocked {
			out = append(out, card)
		}
	}
	return out, nil
}

func (h *Handler) accessibleProgress(
	ctx context.Context,
	p *identitykit.Profile,
	rows []ProblemProgressDTO,
) ([]ProblemProgressDTO, error) {
	if len(rows) == 0 || h.problemGate == nil {
		return []ProblemProgressDTO{}, nil
	}
	canSyncDojo := false
	for _, row := range rows {
		if isDojoProgressID(row.ProblemID) {
			canSyncDojo = h.canSyncDojoProgress(ctx, p)
			break
		}
	}
	ids := make([]string, len(rows))
	for i, row := range rows {
		ids[i] = catalogAccessItemID(row.ProblemID)
	}
	var locked map[string]bool
	if gated := gatedProgressIDs(ids); len(gated) > 0 {
		var err error
		if locked, err = h.problemLockVerdicts(ctx, p, gated); err != nil {
			return nil, err
		}
	}
	out := make([]ProblemProgressDTO, 0, len(rows))
	for _, row := range rows {
		if isDojoProgressID(row.ProblemID) {
			if canSyncDojo {
				out = append(out, row)
			}
			continue
		}
		isLocked, known := locked[catalogAccessItemID(row.ProblemID)]
		if known && !isLocked {
			out = append(out, row)
		}
	}
	return out, nil
}

func (h *Handler) accessibleAttempts(
	ctx context.Context,
	p *identitykit.Profile,
	rows []AttemptDTO,
) ([]AttemptDTO, error) {
	if len(rows) == 0 || h.problemGate == nil {
		return []AttemptDTO{}, nil
	}
	ids := make([]string, len(rows))
	for i, row := range rows {
		ids[i] = catalogAccessItemID(row.ProblemID)
	}
	locked, err := h.problemLockVerdicts(ctx, p, ids)
	if err != nil {
		return nil, err
	}
	out := make([]AttemptDTO, 0, len(rows))
	for _, row := range rows {
		isLocked, known := locked[catalogAccessItemID(row.ProblemID)]
		if known && !isLocked {
			out = append(out, row)
		}
	}
	return out, nil
}

func (h *Handler) accessibleMemoryCards(
	ctx context.Context,
	p *identitykit.Profile,
	cards []ProblemMemoryCardDTO,
) ([]ProblemMemoryCardDTO, error) {
	if len(cards) == 0 || h.problemGate == nil {
		return []ProblemMemoryCardDTO{}, nil
	}
	ids := make([]string, len(cards))
	for i, card := range cards {
		ids[i] = card.ProblemID
	}
	locked, err := h.problemLockVerdicts(ctx, p, ids)
	if err != nil {
		return nil, err
	}
	out := make([]ProblemMemoryCardDTO, 0, len(cards))
	for _, card := range cards {
		isLocked, known := locked[card.ProblemID]
		if known && !isLocked {
			out = append(out, card)
		}
	}
	return out, nil
}

// writeProblemLocked answers a refused write. 402 matches the status the rest
// of the paywall surface uses for "entitlement required".
func writeProblemLocked(w http.ResponseWriter) {
	httputil.WriteErr(w, http.StatusPaymentRequired, "this problem is locked")
}
