package calendly

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleAdminAvailability(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.schedulingReader(w, r); !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	ownerID := strings.TrimSpace(r.URL.Query().Get("owner_profile_id"))
	if ownerID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "owner_profile_id required")
		return
	}
	av, err := store.GetAdminAvailability(r.Context(), ownerID)
	if errors.Is(err, errAdminNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "owner not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "availability query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, av)
}

func (h *Handler) handleAdminUpsertAvailabilityOverride(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	actor, ok := h.fullAdmin(w, r)
	if !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	var body struct {
		OwnerProfileID string `json:"ownerProfileId"`
		Reason         string `json:"reason"`
		OnDate         string `json:"onDate"`
		Available      bool   `json:"available"`
		StartMinute    *int   `json:"startMinute"`
		EndMinute      *int   `json:"endMinute"`
	}
	if decodeBody(r, &body) != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason, valid := validateReason(body.Reason)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3 to 500 characters")
		return
	}
	ownerID := strings.TrimSpace(body.OwnerProfileID)
	if ownerID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "ownerProfileId required")
		return
	}
	in := OverrideInput{OnDate: strings.TrimSpace(body.OnDate), Available: body.Available}
	if body.Available {
		in.StartMinute, in.EndMinute = body.StartMinute, body.EndMinute
	}
	if err := validateAvailabilityOverride(in, time.Now()); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	av, err := store.AdminUpsertOverride(r.Context(), actor, audit.RequestMetaFromRequest(r), ownerID, in, reason)
	if adminWriteError(w, err) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, av)
}

func (h *Handler) handleAdminDeleteAvailabilityOverride(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	actor, ok := h.fullAdmin(w, r)
	if !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	var body struct {
		OwnerProfileID string `json:"ownerProfileId"`
		Reason         string `json:"reason"`
	}
	if decodeBody(r, &body) != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason, valid := validateReason(body.Reason)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3 to 500 characters")
		return
	}
	ownerID := strings.TrimSpace(body.OwnerProfileID)
	if ownerID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "ownerProfileId required")
		return
	}
	av, err := store.AdminDeleteOverride(r.Context(), actor, audit.RequestMetaFromRequest(r), ownerID, r.PathValue("id"), reason)
	if adminWriteError(w, err) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, av)
}

func (h *Handler) handleAdminReplaceAvailability(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	actor, ok := h.fullAdmin(w, r)
	if !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	var body struct {
		OwnerProfileID string      `json:"ownerProfileId"`
		Reason         string      `json:"reason"`
		Rules          []RuleInput `json:"rules"`
		// The rules the admin loaded. When present, a save over rules the host
		// (or another admin) changed since is refused instead of erasing them.
		ExpectedRules *[]RuleInput `json:"expectedRules"`
	}
	if decodeBody(r, &body) != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason, valid := validateReason(body.Reason)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3 to 500 characters")
		return
	}
	ownerID := strings.TrimSpace(body.OwnerProfileID)
	if ownerID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "ownerProfileId required")
		return
	}
	if err := validateAvailabilityRules(body.Rules); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	av, err := store.AdminReplaceRules(r.Context(), actor, audit.RequestMetaFromRequest(r), ownerID, body.Rules, body.ExpectedRules, reason)
	if adminWriteError(w, err) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, av)
}

func (h *Handler) handleAdminBookingAction(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.fullAdmin(w, r)
	if !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	var body struct {
		Action   string `json:"action"`
		Reason   string `json:"reason"`
		StartsAt string `json:"startsAt"`
	}
	if decodeBody(r, &body) != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason, valid := validateReason(body.Reason)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3 to 500 characters")
		return
	}
	id := r.PathValue("id")
	meta := audit.RequestMetaFromRequest(r)
	var booking *AdminBooking
	action := strings.TrimSpace(body.Action)
	switch action {
	case "cancel":
		before, lookupErr := store.GetAdminBooking(r.Context(), id)
		if lookupErr != nil || before == nil {
			if lookupErr == nil {
				lookupErr = errAdminNotFound
			}
			err = lookupErr
			break
		}
		et, lookupErr := h.repo.GetEventTypeByID(r.Context(), before.EventTypeID)
		if lookupErr != nil || et == nil {
			if lookupErr == nil {
				lookupErr = errAdminNotFound
			}
			err = lookupErr
			break
		}
		writer, ok := store.(adminBookingEffectWriter)
		if !ok {
			err = errAdminUnavailable
			break
		}
		booking, err = writer.AdminCancelBookingWithEffects(r.Context(), actor, meta, id, reason, bookingEffects{
			EventType: *et, Notification: NotifyCanceled,
		})
	case "complete", "no_show":
		status := "completed"
		if action == "no_show" {
			status = "no_show"
		}
		booking, err = store.AdminSetBookingStatus(r.Context(), actor, meta, id, status, reason)
	case "reschedule":
		// The only action here that books a NEW slot, so it is the only one
		// that closes — POST /api/calendly/manage/{t}/reschedule already
		// refuses the same write on the invitee side. Gating per action rather
		// than per route keeps "cancel" (the drain) and the terminal
		// complete/no_show bookkeeping reachable during a freeze.
		if !h.requireInterviewEnabled(w, r) {
			return
		}
		booking, err = h.adminReschedule(r, store, actor, meta, id, body.StartsAt, reason)
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "invalid action")
		return
	}
	if adminWriteError(w, err) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, adminBookingResponse{Booking: booking})
}

func (h *Handler) adminReschedule(r *http.Request, store adminSchedulingStore, actor *identitykit.Profile, meta audit.RequestMeta, id, rawStart, reason string) (*AdminBooking, error) {
	start, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(rawStart))
	if err != nil {
		return nil, errAdminInvalidStart
	}
	start = start.UTC()
	bk, err := store.GetAdminBooking(r.Context(), id)
	if err != nil || bk == nil {
		if err == nil {
			err = errAdminNotFound
		}
		return nil, err
	}
	// As on the owner and manage routes, a meeting that already ended is not
	// moved: the invitee would be mailed a new time for a meeting that happened.
	if bk.Status != "confirmed" || !bk.EndsAt.After(time.Now()) {
		return nil, errAdminConflict
	}
	if h.repo == nil {
		return nil, errAdminUnavailable
	}
	et, err := h.repo.GetEventTypeByID(r.Context(), bk.EventTypeID)
	if err != nil {
		return nil, err
	}
	if !h.publicBookable(r.Context(), et) {
		return nil, errAdminNotFound
	}
	rules, overrides, err := h.availabilityFor(r.Context(), et.OwnerProfileID)
	if err != nil {
		return nil, err
	}
	booked, err := h.busyBetween(r.Context(), et.OwnerProfileID, start.Add(-24*time.Hour-bufferPad(et)), start.Add(48*time.Hour+bufferPad(et)), &Booking{StartsAt: bk.StartsAt, EndsAt: bk.EndsAt}, true)
	if err != nil {
		return nil, err
	}
	end, valid := ValidateSlot(*et, rules, overrides, booked, start, time.Now())
	if !valid {
		return nil, ErrSlotTaken
	}
	writer, ok := store.(adminBookingEffectWriter)
	if !ok {
		return nil, errAdminUnavailable
	}
	return writer.AdminRescheduleBookingWithEffects(
		r.Context(), actor, meta, id, start, end,
		start.Add(-time.Duration(et.BufferBeforeMin)*time.Minute),
		end.Add(time.Duration(et.BufferAfterMin)*time.Minute),
		reason,
		bookingEffects{EventType: *et, Notification: NotifyRescheduled},
	)
}

func adminWriteError(w http.ResponseWriter, err error) bool {
	if err == nil {
		return false
	}
	switch {
	case errors.Is(err, errAdminNotFound):
		httputil.WriteErr(w, http.StatusNotFound, "not found")
	case errors.Is(err, errAvailabilityChanged):
		httputil.WriteErr(w, http.StatusConflict, "availability changed since it was loaded; reload and try again")
	case errors.Is(err, ErrSlotTaken):
		httputil.WriteErr(w, http.StatusConflict, "that time is not available")
	case errors.Is(err, errAdminConflict):
		httputil.WriteErr(w, http.StatusConflict, "booking cannot make that transition")
	case errors.Is(err, errAdminInvalidStart):
		httputil.WriteErr(w, http.StatusBadRequest, "invalid startsAt")
	case errors.Is(err, errAdminUnavailable):
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling delivery unavailable")
	default:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "operation failed")
	}
	return true
}
