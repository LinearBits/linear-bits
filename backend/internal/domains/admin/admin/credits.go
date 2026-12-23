package admin

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// CreditsAdjuster is the slice of the Jobs apply-credit ledger the admin
// portal needs. Credits are the Jobs ledger only (linear_job): the same
// balance GET /api/jobs/credits shows and assisted apply spends. It is
// expressed with only builtin types so the admin package stays decoupled from
// the jobs package (satisfied by *jobs.Repository).
type CreditsAdjuster interface {
	GetCreditBalance(ctx context.Context, profileID string, initialGrant int) (int, error)
	AdjustCredits(ctx context.Context, profileID string, delta int, reason, refID string, initialGrant int) (balance int, ok bool, err error)
}

// creditsLedgerViewer lists a member's recent ledger rows for display.
type creditsLedgerViewer interface {
	CreditLedgerView(ctx context.Context, profileID string) (any, error)
}

// monthlyCreditGranter tops the balance up to this calendar month's plan
// allotment through the ledger, the way GET /api/jobs/credits does before it
// reads. Seeding a fresh balance at the allotment without that ledger row let
// the member's next Jobs visit grant the same month again.
type monthlyCreditGranter interface {
	GrantMonthlyCredits(ctx context.Context, profileID string, allotment int, periodRef string) (bool, error)
}

func (h *Handler) grantMonthlyCredits(ctx context.Context, id string, allotment int) error {
	granter, ok := h.credits.(monthlyCreditGranter)
	if !ok {
		return nil
	}
	_, err := granter.GrantMonthlyCredits(ctx, id, allotment, "calendar:"+time.Now().UTC().Format("2006-01"))
	return err
}

type creditsAtomicAdjuster interface {
	AdjustCreditsWithAudit(
		context.Context, string, int, string, string, int,
		func(context.Context, pgx.Tx, int) error,
	) (balance int, ok bool, err error)
}

func creditOperationRef(actor *identitykit.Profile, r *http.Request) (string, error) {
	// Only a caller-chosen key names an intent. X-Request-ID is rewritten per
	// request by the logger, so it made every retry look like a new operation.
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		var nonce [16]byte
		if _, err := rand.Read(nonce[:]); err != nil {
			return "", err
		}
		key = fmt.Sprintf("%x", nonce[:])
	}
	actorID := "unknown"
	if actor != nil && strings.TrimSpace(actor.ID) != "" {
		actorID = actor.ID
	}
	sum := sha256.Sum256([]byte(key))
	return fmt.Sprintf("admin-credit:%s:%x", actorID, sum[:12]), nil
}

// maxCreditAdjustment bounds one manual apply-credit correction.
const maxCreditAdjustment = 100_000

func (h *Handler) registerCreditRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/users/{id}/credits", h.handleGetUserCredits)
	mux.HandleFunc("POST /api/admin/users/{id}/credits", h.handleAdjustUserCredits)
}

// initialGrantFor is the monthly plan grant used to seed a profile's balance
// the first time it is touched, matching the user-facing credits endpoint. A
// failed profile lookup is returned rather than read as a zero allotment, so
// the caller answers 500 without granting or seeding anything.
func (h *Handler) initialGrantFor(ctx context.Context, id string) (int, error) {
	if h.profiles == nil {
		return 0, nil
	}
	p, err := h.profiles.ProfileByID(ctx, id)
	if err != nil {
		return 0, fmt.Errorf("load profile for the credit grant: %w", err)
	}
	if p == nil {
		return 0, nil
	}
	return billing.MonthlyApplyCreditsAt(h.engine, p.PlanID, p.SubscriptionStatus, p.CurrentPeriodEnd), nil
}

func (h *Handler) handleGetUserCredits(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if h.credits == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "credits unavailable")
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid user id")
		return
	}
	initialGrant, err := h.initialGrantFor(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if err := h.grantMonthlyCredits(r.Context(), id, initialGrant); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	balance, err := h.credits.GetCreditBalance(r.Context(), id, initialGrant)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	out := map[string]any{"balance": balance, "ledger": []any{}}
	if viewer, ok := h.credits.(creditsLedgerViewer); ok {
		ledger, err := viewer.CreditLedgerView(r.Context(), id)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
			return
		}
		out["ledger"] = ledger
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) handleAdjustUserCredits(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling)
	if !ok {
		return
	}
	id := r.PathValue("id")
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid user id")
		return
	}
	id = database.PgUUIDString(uid)
	var body struct {
		Delta  int    `json:"delta"`
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Delta == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "delta must be non-zero")
		return
	}
	// An unbounded delta overflowed the balance column (500) or left an absurd
	// balance; the same bound as a learn-token correction.
	if body.Delta > maxCreditAdjustment || body.Delta < -maxCreditAdjustment {
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("delta must be within ±%d", maxCreditAdjustment))
		return
	}
	if h.credits == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "credits unavailable")
		return
	}
	if body.Delta > 0 && refuseSelfGrant(w, actor, id) {
		return
	}
	reason := strings.TrimSpace(body.Reason)
	// Characters, as the message says: a byte count refused a 300-character
	// reason written in a non-Latin script.
	if reason == "" || utf8.RuneCountInString(reason) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "reason is required (max 500 characters)")
		return
	}
	refID, err := creditOperationRef(actor, r)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not allocate operation id")
		return
	}
	initialGrant, err := h.initialGrantFor(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "adjust failed")
		return
	}
	if err := h.grantMonthlyCredits(r.Context(), id, initialGrant); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "adjust failed")
		return
	}
	var balance int
	var adjusted bool
	if atomic, ok := h.credits.(creditsAtomicAdjuster); ok {
		balance, adjusted, err = atomic.AdjustCreditsWithAudit(
			r.Context(), id, body.Delta, reason, refID, initialGrant,
			func(ctx context.Context, tx pgx.Tx, nextBalance int) error {
				before, _ := json.Marshal(map[string]any{"balance": nextBalance - body.Delta})
				after, _ := json.Marshal(map[string]any{
					"balance": nextBalance, "delta": body.Delta, "reason": reason,
					"operationRef": refID,
				})
				return insertAudit(ctx, tx, actor, r, auditEntry{
					Action: auditCredit, Resource: "user_credits", RecordID: id,
					Summary: fmt.Sprintf("Adjusted credits for %s by %+d (%s) → balance %d", id, body.Delta, reason, nextBalance),
					Before:  before, After: after,
				})
			},
		)
	} else {
		balance, adjusted, err = h.credits.AdjustCredits(
			r.Context(), id, body.Delta, reason, refID, initialGrant,
		)
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "adjust failed")
		return
	}
	if !adjusted {
		httputil.WriteJSON(w, http.StatusConflict, balanceConflictResponse{
			Error:   "insufficient balance for that deduction",
			Balance: balance,
		})
		return
	}
	if _, atomic := h.credits.(creditsAtomicAdjuster); !atomic {
		h.recordAudit(r.Context(), actor, r, auditEntry{
			Action: auditCredit, Resource: "user_credits", RecordID: id,
			Summary: fmt.Sprintf("Adjusted credits for %s by %+d (%s) → balance %d", id, body.Delta, reason, balance),
		})
	}
	httputil.WriteJSON(w, http.StatusOK, creditAdjustResponse{Balance: balance, OK: true})
}
