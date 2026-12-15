package admin

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// Operator tools for the learn-token wallet.
//
// Since migration 240 a learner's whole experience is priced against a monthly
// balance: a problem costs a token, a run costs a token, and running out stops
// them. That makes three things day-one necessities rather than nice-to-haves,
// and none of them existed:
//
//  1. SEEING a wallet. "I was charged and it didn't run" is unanswerable
//     without the ledger, and the ledger's reason column is the action key, so
//     it reads as a list of what the tokens bought.
//  2. FIXING one. A support agent who can see a bad charge and not reverse it
//     is worse off than one who cannot see it.
//  3. REPRICING. Every claim that "deactivating a price row is the kill switch"
//     is only true if an operator can reach the row without a psql session at
//     two in the morning.
//
// Adjustments are audited and idempotent, exactly like the jobs credit meter
// next door — a refund applied twice because a support tool was double-clicked
// is the same defect as a charge applied twice, pointing the other way.

const (
	// maxLedgerPage bounds the ledger read. A wallet spending a token per run
	// accumulates entries quickly, and support wants the recent tail.
	maxLedgerPage     = 200
	defaultLedgerPage = 50
	// maxTokenAdjustment bounds a single manual correction. Generous enough for
	// any real goodwill grant, small enough that a slipped digit is caught here
	// rather than in a quarter's revenue.
	maxTokenAdjustment = 100_000
	// maxTokenReasonRunes bounds the ledger reason in characters — the unit the
	// console's input counts — not bytes, which halved it for non-Latin text.
	maxTokenReasonRunes = 200
)

// truncateRunes keeps at most n characters of s, never splitting one.
func truncateRunes(s string, n int) string {
	return audit.ClipRunes(s, n)
}

// errNoTokenPriceRow separates "this action was never seeded" from a database
// fault, so the handler can answer 404 rather than 500.
var errNoTokenPriceRow = errors.New("no such token price row")

func (h *Handler) registerLearnTokenRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/users/{id}/learn-tokens", h.handleGetLearnTokens)
	mux.HandleFunc("POST /api/admin/users/{id}/learn-tokens", h.handleAdjustLearnTokens)
	mux.HandleFunc("GET /api/admin/billing/token-prices", h.handleListTokenPrices)
	mux.HandleFunc("PUT /api/admin/billing/token-prices/{action}", h.handleUpsertTokenPrice)
}

// learnTokenAdjustRef keys the ledger row so a retried or double-submitted
// correction lands once. Mirrors creditOperationRef; the actor is part of the
// key so two agents fixing the same account do not collide.
func learnTokenAdjustRef(actor *identitykit.Profile, r *http.Request) (string, error) {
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
	return fmt.Sprintf("admin-learn-token:%s:%x", actorID, sum[:12]), nil
}

func (h *Handler) handleGetLearnTokens(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "user id required")
		return
	}
	target, ok := h.learnTokenTarget(w, r, id)
	if !ok {
		return
	}

	state, err := h.engine.TokenStateFor(r.Context(), entitlementkit.ResolveOptions{
		ProfileID: target.ID, PlanID: target.PlanID,
		SubscriptionStatus: target.SubscriptionStatus,
		CurrentPeriodEnd:   target.CurrentPeriodEnd, IsAdmin: target.HasStaffEntitlements(),
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "wallet unavailable")
		return
	}
	ledger, err := h.engine.ListLedger(
		r.Context(), target.ID, entitlementkit.MeterLearnTokens, ledgerLimit(r),
	)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "ledger unavailable")
		return
	}
	unlocks, err := h.engine.ListTokenUnlocks(r.Context(), target.ID)
	if err != nil {
		// The wallet is the answer support came for; the unlock list is
		// context. Losing it is not worth failing the whole page.
		unlocks = nil
	}

	// A balance in a shared cache would be handed to the next operator looking
	// at a different account.
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"profile_id": target.ID,
		"plan_id":    target.PlanID,
		"balance":    state.Balance,
		"allowance":  state.Allowance,
		"cap":        state.Cap,
		"unlimited":  state.Unlimited,
		"period_ref": state.PeriodRef,
		"period_end": state.PeriodEnd,
		"ledger":     ledger,
		"unlocks":    unlocks,
	})
}

// learnTokenTarget loads the wallet owner. A lookup fault is a 500, not a 404:
// "user not found" during a database blip sent support chasing a deleted
// account that was never gone.
func (h *Handler) learnTokenTarget(w http.ResponseWriter, r *http.Request, id string) (*identitykit.Profile, bool) {
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid user id")
		return nil, false
	}
	target, err := h.profiles.ProfileByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "user lookup failed")
		return nil, false
	}
	if target == nil {
		httputil.WriteErr(w, http.StatusNotFound, "user not found")
		return nil, false
	}
	return target, true
}

func ledgerLimit(r *http.Request) int {
	raw := strings.TrimSpace(r.URL.Query().Get("limit"))
	if raw == "" {
		return defaultLedgerPage
	}
	var n int
	if _, err := fmt.Sscanf(raw, "%d", &n); err != nil || n <= 0 {
		return defaultLedgerPage
	}
	if n > maxLedgerPage {
		return maxLedgerPage
	}
	return n
}

type learnTokenAdjustment struct {
	// Delta is signed: negative reverses a grant that should not have landed,
	// positive refunds a charge or extends goodwill.
	Delta int `json:"delta"`
	// Reason is written to the ledger beside every ordinary spend, so it has to
	// read as an explanation months later.
	Reason string `json:"reason"`
}

func (h *Handler) handleAdjustLearnTokens(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling)
	if !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "user id required")
		return
	}
	var body learnTokenAdjustment
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Delta == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "delta must not be zero")
		return
	}
	if body.Delta > maxTokenAdjustment || body.Delta < -maxTokenAdjustment {
		httputil.WriteErr(w, http.StatusBadRequest,
			fmt.Sprintf("delta must be within ±%d", maxTokenAdjustment))
		return
	}
	if body.Delta > 0 && refuseSelfGrant(w, actor, id) {
		return
	}
	// An unexplained correction in a money ledger is indistinguishable from a
	// mistake when someone reads it back.
	reason := strings.TrimSpace(body.Reason)
	if reason == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "reason required")
		return
	}
	reason = truncateRunes(reason, maxTokenReasonRunes)

	target, ok := h.learnTokenTarget(w, r, id)
	if !ok {
		return
	}
	state, err := h.engine.TokenStateFor(r.Context(), entitlementkit.ResolveOptions{
		ProfileID: target.ID, PlanID: target.PlanID,
		SubscriptionStatus: target.SubscriptionStatus,
		CurrentPeriodEnd:   target.CurrentPeriodEnd, IsAdmin: target.HasStaffEntitlements(),
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "wallet unavailable")
		return
	}
	if state.Unlimited {
		// Crediting a wallet that is never debited would leave a ledger row
		// that explains nothing and a balance nobody reads.
		httputil.WriteErr(w, http.StatusConflict,
			"this account is on an unlimited plan and is never charged tokens")
		return
	}

	ref, err := learnTokenAdjustRef(actor, r)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "adjustment failed")
		return
	}
	// The audit row is written inside the ledger transaction, and only for a
	// movement that was newly applied. Committing the ledger first and
	// discarding the audit error left money moved with no record when the audit
	// insert failed, and a replayed Idempotency-Key recorded a second correction
	// that never happened. A failed audit now rolls the movement back.
	balance, applied, err := h.engine.AdjustLearnTokensWithAudit(
		r.Context(), target.ID, body.Delta, "admin_adjust:"+reason, ref,
		func(ctx context.Context, tx pgx.Tx, nextBalance int) error {
			after, _ := json.Marshal(map[string]any{
				"profile_id": target.ID, "delta": body.Delta,
				"reason": reason, "balance": nextBalance,
			})
			return insertAudit(ctx, tx, actor, r, auditEntry{
				Action: "billing.learn_tokens_adjust", Resource: "learn_tokens",
				RecordID: target.ID,
				Summary:  fmt.Sprintf("Adjusted learn tokens by %+d for %s", body.Delta, target.ID),
				After:    after,
			})
		},
	)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "adjustment failed")
		return
	}
	if !applied {
		// A debit that would take the balance negative. Refusing beats writing
		// a wallet the rest of the system cannot reason about.
		httputil.WriteJSON(w, http.StatusConflict, map[string]any{
			"error": "adjustment would take the balance below zero", "balance": balance,
		})
		return
	}

	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "profile_id": target.ID, "delta": body.Delta, "balance": balance,
	})
}

func (h *Handler) handleListTokenPrices(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBillingCatalog); !ok {
		return
	}
	if h.engine == nil || h.engine.Registry == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	prices, err := h.engine.Registry.TokenPricesAll(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "token prices unavailable")
		return
	}
	if prices == nil {
		prices = []entitlement.TokenPrice{}
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"prices": prices})
}

type tokenPriceUpdate struct {
	// Pointers so an omitted field means "leave it alone": a client that sends
	// only {"active": false} must not silently reprice the row to 0.
	Cost        *int    `json:"cost"`
	Active      *bool   `json:"active"`
	DisplayName *string `json:"display_name"`
	Description *string `json:"description"`
}

func (h *Handler) handleUpsertTokenPrice(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	// Answered explicitly rather than by falling out of the handler: a bare
	// return here writes nothing, and net/http then sends a 200 with an empty
	// body — so a repricing that never happened reads to the caller as one that
	// did. On a kill switch that is the difference between "the meter is off"
	// and "I clicked the button".
	if h.engine == nil || h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "billing catalog unavailable")
		return
	}
	action := strings.TrimSpace(r.PathValue("action"))
	if action == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "action key required")
		return
	}
	var body tokenPriceUpdate
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	// A zero or negative cost is not "free" — billing.token_prices CHECKs
	// cost > 0, and free is expressed by deactivating the row.
	if body.Cost != nil && *body.Cost <= 0 {
		httputil.WriteErr(w, http.StatusBadRequest,
			"cost must be positive; set active=false to take the action off tokens")
		return
	}

	// Rows are SEEDED by migration, never created here: target_kind decides
	// whether a spend writes a grant or merely debits, and inventing one from
	// an admin form is how a consumable becomes an unlimited unlock.
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(),
			`select to_jsonb(p) from billing.token_prices p where action_key = $1 for update`, action))
		if err != nil {
			return auditEntry{}, err
		}
		if before == nil {
			return auditEntry{}, errNoTokenPriceRow
		}
		if _, err := tx.Exec(r.Context(), `
update billing.token_prices set
  cost = coalesce($2, cost),
  active = coalesce($3, active),
  display_name = coalesce($4, display_name),
  description = coalesce($5, description),
  updated_at = now()
where action_key = $1`,
			action, body.Cost, body.Active, body.DisplayName, body.Description); err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(),
			`select to_jsonb(p) from billing.token_prices p where action_key = $1`, action))
		return auditEntry{
			Action: "billing.token_price_update", Resource: "billing_token_price",
			RecordID: action, Summary: "Updated token price " + action,
			Before: before, After: after,
		}, err
	})
	if errors.Is(err, errNoTokenPriceRow) {
		httputil.WriteErr(w, http.StatusNotFound,
			"no such priced action; token prices are seeded by migration, not created here")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	// Without this the change waits out the registry's cache TTL, and an
	// operator pulling the kill switch would watch it appear to do nothing.
	h.engine.Registry.Invalidate()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "action_key": action})
}
