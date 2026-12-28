package learning

import (
	"context"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Run ceilings (migration 287).
//
// The per-member daily quota is a product rule; this is a cost rule. Every
// minted token is one privileged sandbox execution, so even an unlimited plan
// gets a hard daily line, and the whole service gets one above it. Both are
// tunable (config.RunCeiling: CODE_RUN_DAILY_PER_USER_MAX and
// CODE_RUN_DAILY_GLOBAL_MAX) and default to the plan's numbers; 0 disables a
// line.
const (
	// runCeilingReason is the machine reason in the 429 body. The client maps
	// it in lib/run/runnerTypes.ts.
	runCeilingReason = "run_ceiling"
)

// RunMintStore records one mint per call and says whether the ceilings allow
// it. The record and the check are one statement so two replicas cannot both
// admit the last run of the day. ReleaseRunMint hands back a recorded slot
// when the plan gate after the ceiling refuses the run: a 402 executes
// nothing, so it must not occupy the day's line.
type RunMintStore interface {
	RecordRunMint(ctx context.Context, profileID string, day time.Time, perUserMax, globalMax int) (RunMintVerdict, error)
	ReleaseRunMint(ctx context.Context, profileID string, day time.Time) error
}

// RunMintVerdict is the outcome of one mint attempt.
type RunMintVerdict struct {
	Allowed bool
	// Scope is "user" or "global" when refused.
	Scope string
	// UserCount and GlobalCount are the day's counts BEFORE this attempt.
	UserCount, GlobalCount int
}

type runCeilingLimits struct {
	perUser int
	global  int
}

// ConfigureRunCeiling installs the store and limits. A nil store disables the
// check (logged once at boot); production refuses to boot that way (see
// RunCeilingArmed). A limit of 0 disables only its own line.
func (h *Handler) ConfigureRunCeiling(store RunMintStore, perUserMax, globalMax int) {
	h.runMints = store
	h.runCeiling = runCeilingLimits{perUser: perUserMax, global: globalMax}
	if store == nil {
		slog.Warn("learning: run ceilings disabled (no mint store)")
		return
	}
	slog.Info("learning: run ceilings armed", "per_user", perUserMax, "global", globalMax)
}

// RunCeilingArmed reports whether minted runs are counted against a store. The
// limits may still be 0 by operator choice; a missing store is a wiring fault.
func (h *Handler) RunCeilingArmed() bool {
	return h.runMints != nil
}

func noRunMintRelease() {}

// enforceRunCeiling answers 429 when today's mint would cross a ceiling. It
// resolves the profile itself when the caller has not, and stays silent for
// guests: the gate after it answers their 401, and a guest mints nothing.
//
// An admitted attempt holds its slot until the caller knows whether a token is
// issued; release gives the slot back and must be called on every path that
// answers without one. It is never nil.
func (h *Handler) enforceRunCeiling(w http.ResponseWriter, r *http.Request, p *identitykit.Profile) (denied bool, release func()) {
	if h.runMints == nil || (h.runCeiling.perUser <= 0 && h.runCeiling.global <= 0) {
		return false, noRunMintRelease
	}
	if p == nil && h.auth != nil {
		resolved, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			return false, noRunMintRelease
		}
		p = resolved
	}
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return false, noRunMintRelease
	}
	now := time.Now().UTC()
	verdict, err := h.runMints.RecordRunMint(r.Context(), p.ID, now, h.runCeiling.perUser, h.runCeiling.global)
	if err != nil {
		slog.WarnContext(r.Context(), "learning: run ceiling check failed", "error", err)
		w.Header().Set("Retry-After", "30")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "run accounting temporarily unavailable")
		return true, noRunMintRelease
	}
	if verdict.Allowed {
		store, profileID := h.runMints, p.ID
		return false, func() {
			// The request may already be cancelled (the 402 is written); the
			// slot still has to come back.
			ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 2*time.Second)
			defer cancel()
			if err := store.ReleaseRunMint(ctx, profileID, now); err != nil {
				slog.WarnContext(r.Context(), "learning: run ceiling release failed", "error", err)
			}
		}
	}
	resetsAt := now.Truncate(24 * time.Hour).Add(24 * time.Hour)
	w.Header().Set("Retry-After", strconv.Itoa(int(time.Until(resetsAt).Seconds())+1))
	message := "This account has reached today's run ceiling."
	if verdict.Scope == "global" {
		message = "The sandbox has reached its daily run ceiling."
	}
	httputil.WriteJSON(w, http.StatusTooManyRequests, runCeilingResponse{
		Error:    message,
		Reason:   runCeilingReason,
		Scope:    verdict.Scope,
		ResetsAt: resetsAt,
	})
	return true, noRunMintRelease
}
