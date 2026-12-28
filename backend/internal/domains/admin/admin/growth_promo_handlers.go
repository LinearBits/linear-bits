package admin

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleListPromoCodes(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		httputil.WriteErr(w, http.StatusBadRequest, errLedgerQueryTooLong.Error())
		return
	}
	status := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status")))
	if status != "" && status != "all" && !promoListStatuses[status] {
		httputil.WriteErr(w, http.StatusBadRequest,
			"status must be live, scheduled, expired, exhausted, inactive, archived, or all")
		return
	}
	// Status is derived (dates and capacity), so it is computed once in Go
	// rather than restated in SQL; the code ledger is small enough to filter
	// after the read.
	items, err := h.listPromoCodes(r.Context(), q, status)
	if errors.Is(err, errPromoScanFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "scan failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	total := len(items)
	start, end := promoListWindow(r)
	start, end = min(start, total), min(end, total)
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, promoCodesListResponse{Items: items[start:end], Total: total})
}

func (h *Handler) handleCreatePromoCode(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	raw, ok := decodePromoCodeBody(w, r)
	if !ok {
		return
	}
	spec := defaultPromoCodeSpec()
	if err := applyPromoCodeInput(&spec, raw, true); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := normalizePromoCodeSpec(&spec); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	// A retried create (same Idempotency-Key) answers with the code the first
	// request made, generated or typed, instead of a second code or a 409.
	ref := promoOperationRef(actor, r)
	if replayed, ok := h.replayPromoCreate(w, r, ref); ok || replayed {
		return
	}
	meta := audit.RequestMetaFromRequest(r)
	generated := spec.Code == ""
	var id string
	var err error
	for attempt := 0; attempt < promoCodeGenAttempts; attempt++ {
		if generated {
			if spec.Code, err = newPromoCode(spec.TrialDays); err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not generate a code")
				return
			}
		}
		id, err = h.insertPromoCode(r.Context(), actor, meta, spec, ref)
		if !errors.Is(err, errPromoCodeExists) || !generated {
			break
		}
	}
	// Two concurrent retries: the loser's unique violation may be the key's.
	if errors.Is(err, errPromoCodeExists) {
		if replayed, ok := h.replayPromoCreate(w, r, ref); ok || replayed {
			return
		}
	}
	switch {
	case errors.Is(err, errPromoCodeExists):
		httputil.WriteErr(w, http.StatusConflict, "a promo code with that code already exists")
		return
	case errors.Is(err, errPromoUnknownPlans):
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	case err != nil:
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create the promo code")
		return
	}
	row, err := h.loadPromoCode(r.Context(), h.db.Pool(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the promo code")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, row)
}

// promoOperationRef keys a create to the console's Idempotency-Key, scoped to
// the operator the way compOperationRef scopes a gift. No key, no ref.
func promoOperationRef(actor *identitykit.Profile, r *http.Request) string {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		return ""
	}
	actorID := "unknown"
	if actor != nil && strings.TrimSpace(actor.ID) != "" {
		actorID = actor.ID
	}
	sum := sha256.Sum256([]byte(key))
	return fmt.Sprintf("admin-promo:%s:%x", actorID, sum[:12])
}

// replayPromoCreate answers 200 with the code an earlier request under the
// same ref created. ok reports that it wrote a response (the replay, or an
// error); replayed is false when there is nothing to replay.
func (h *Handler) replayPromoCreate(w http.ResponseWriter, r *http.Request, ref string) (replayed, ok bool) {
	if ref == "" {
		return false, false
	}
	id, found, err := h.findPromoIDByOperationRef(r.Context(), ref)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the promo code")
		return false, true
	}
	if !found {
		return false, false
	}
	row, err := h.loadPromoCode(r.Context(), h.db.Pool(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the promo code")
		return false, true
	}
	httputil.WriteJSON(w, http.StatusOK, row)
	return true, true
}

// promoPathID reads and validates the {id} wildcard.
func promoPathID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return "", false
	}
	return id, true
}

func (h *Handler) handlePatchPromoCode(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	id, ok := promoPathID(w, r)
	if !ok {
		return
	}
	raw, ok := decodePromoCodeBody(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	if err := h.patchPromoCodeTx(ctx, actor, audit.RequestMetaFromRequest(r), id, raw); err != nil {
		switch {
		case errors.Is(err, errPromoNotFound):
			httputil.WriteErr(w, http.StatusNotFound, errPromoNotFound.Error())
		case errors.Is(err, errPromoInputInvalid):
			msg := strings.TrimPrefix(err.Error(), errPromoInputInvalid.Error()+"\n")
			httputil.WriteErr(w, http.StatusBadRequest, msg)
		case errors.Is(err, errPromoLookupFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		case errors.Is(err, errPromoAuditFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not update the promo code")
		}
		return
	}
	row, err := h.loadPromoCode(ctx, h.db.Pool(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the promo code")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

func (h *Handler) handleArchivePromoCode(w http.ResponseWriter, r *http.Request) {
	h.setPromoCodeArchived(w, r, true)
}

func (h *Handler) handleRestorePromoCode(w http.ResponseWriter, r *http.Request) {
	h.setPromoCodeArchived(w, r, false)
}

// setPromoCodeArchived archives or restores a code. Repeating the request is a
// no-op that answers the current row and writes no second audit entry.
func (h *Handler) setPromoCodeArchived(w http.ResponseWriter, r *http.Request, archive bool) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	id, ok := promoPathID(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	if err := h.setPromoCodeArchivedTx(ctx, actor, audit.RequestMetaFromRequest(r), id, archive); err != nil {
		if errors.Is(err, errPromoAuditFailed) {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not update the promo code")
		return
	}
	row, err := h.loadPromoCode(ctx, h.db.Pool(), id)
	if errors.Is(err, errPromoNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the promo code")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

// promoRedemptionRow is one Checkout that carried the code.
type promoRedemptionRow struct {
	ID                string  `json:"id"`
	ProfileID         *string `json:"profile_id"`
	Email             *string `json:"email"`
	PlanID            string  `json:"plan_id"`
	Interval          string  `json:"interval"`
	TrialDays         int     `json:"trial_days"`
	Status            string  `json:"status"`
	StartedAt         string  `json:"started_at"`
	TrialStartedAt    *string `json:"trial_started_at"`
	ConvertedAt       *string `json:"converted_at"`
	CanceledAt        *string `json:"canceled_at"`
	CheckoutSessionID *string `json:"checkout_session_id"`
}

func (h *Handler) handleListPromoRedemptions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	id, ok := promoPathID(w, r)
	if !ok {
		return
	}
	start, end := parsePagination(r)
	items, total, err := h.listPromoRedemptions(r.Context(), id, start, end)
	if errors.Is(err, errPromoNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if errors.Is(err, errPromoScanFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "scan failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, promoRedemptionsListResponse{Items: items, Total: total})
}

// promoSeriesPoint is one UTC day of redemption events: Checkouts opened with a
// code, trials that started, trials that converted and trials canceled.
type promoSeriesPoint struct {
	Date      string `json:"date"`
	Started   int    `json:"started"`
	Trialing  int    `json:"trialing"`
	Converted int    `json:"converted"`
	Canceled  int    `json:"canceled"`
}

// handlePromoOverview answers the Growth overview's promo cards for a window:
// the redemptions whose Checkout opened in it (stats derived like a code's
// own) and a zero-filled daily series of each event on the day it happened.
// Same window rules as the referral overview (?days= 7..365, default 30).
func (h *Handler) handlePromoOverview(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	days, err := parseReferralOverviewDays(r.URL.Query().Get("days"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	now := time.Now().UTC()
	start := referralWindowStart(now, days)
	stats, series, err := h.loadPromoOverview(r.Context(), start, now, days)
	if errors.Is(err, errPromoScanFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "scan failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, promoOverviewResponse{
		Days:   days,
		Stats:  stats,
		Series: series,
	})
}
