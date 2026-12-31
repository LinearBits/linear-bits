package calendly

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ---------------------------------------------------------------------------
// Owner: availability
// ---------------------------------------------------------------------------

func (h *Handler) handleGetAvailability(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	av, err := h.repo.GetAvailability(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, av)
}

func (h *Handler) handleReplaceRules(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body struct {
		Rules []struct {
			DayOfWeek   int `json:"dayOfWeek"`
			StartMinute int `json:"startMinute"`
			EndMinute   int `json:"endMinute"`
		} `json:"rules"`
		// The rules this editor loaded. When present, a save over rules another
		// tab (or an admin) changed since is refused instead of erasing them.
		ExpectedRules *[]RuleInput `json:"expectedRules"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	rules := make([]RuleInput, 0, len(body.Rules))
	for _, ru := range body.Rules {
		rules = append(rules, RuleInput{DayOfWeek: ru.DayOfWeek, StartMinute: ru.StartMinute, EndMinute: ru.EndMinute})
	}
	if err := validateAvailabilityRules(rules); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.repo.ReplaceRules(ctx, p.ID, rules, body.ExpectedRules); err != nil {
		if errors.Is(err, errAvailabilityChanged) {
			httputil.WriteErr(w, http.StatusConflict, "availability changed since it was loaded; reload and try again")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	av, err := h.repo.GetAvailability(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, av)
}

func (h *Handler) handleUpsertOverride(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body struct {
		OnDate      string `json:"onDate"`
		Available   bool   `json:"available"`
		StartMinute *int   `json:"startMinute"`
		EndMinute   *int   `json:"endMinute"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	in := OverrideInput{OnDate: strings.TrimSpace(body.OnDate), Available: body.Available}
	if body.Available {
		in.StartMinute = body.StartMinute
		in.EndMinute = body.EndMinute
	}
	if err := validateAvailabilityOverride(in, time.Now()); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	ov, err := h.repo.UpsertOverride(ctx, p.ID, in)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, overrideResponse{Override: ov})
}

func (h *Handler) handleDeleteOverride(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	ok, err := h.repo.DeleteOverride(ctx, r.PathValue("id"), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, deletedResponse{Deleted: true})
}

// ---------------------------------------------------------------------------
// Owner: bookings
// ---------------------------------------------------------------------------

type ownerBookingResponse struct {
	ID                 string    `json:"id"`
	EventTypeID        string    `json:"eventTypeId"`
	OwnerProfileID     string    `json:"ownerProfileId"`
	BookerProfileID    string    `json:"bookerProfileId"`
	StartsAt           time.Time `json:"startsAt"`
	EndsAt             time.Time `json:"endsAt"`
	InviteeName        string    `json:"inviteeName"`
	InviteeEmail       string    `json:"inviteeEmail"`
	InviteePhone       string    `json:"inviteePhone"`
	InviteeNotes       string    `json:"inviteeNotes"`
	InviteeTimezone    string    `json:"inviteeTimezone"`
	Status             string    `json:"status"`
	JobID              string    `json:"jobId"`
	ApplicationID      string    `json:"applicationId"`
	InterviewSessionID string    `json:"interviewSessionId"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

func ownerBookingProjection(bk Booking) ownerBookingResponse {
	return ownerBookingResponse{
		ID:                 bk.ID,
		EventTypeID:        bk.EventTypeID,
		OwnerProfileID:     bk.OwnerProfileID,
		BookerProfileID:    bk.BookerProfileID,
		StartsAt:           bk.StartsAt,
		EndsAt:             bk.EndsAt,
		InviteeName:        bk.InviteeName,
		InviteeEmail:       bk.InviteeEmail,
		InviteePhone:       bk.InviteePhone,
		InviteeNotes:       bk.InviteeNotes,
		InviteeTimezone:    bk.InviteeTimezone,
		Status:             bk.Status,
		JobID:              bk.JobID,
		ApplicationID:      bk.ApplicationID,
		InterviewSessionID: bk.InterviewSessionID,
		CreatedAt:          bk.CreatedAt,
		UpdatedAt:          bk.UpdatedAt,
	}
}

func (h *Handler) handleListBookings(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	list, err := h.repo.ListBookings(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	hasMore := len(list) > listBookingsLimit
	if hasMore {
		list = list[:listBookingsLimit]
	}
	var bookings []ownerBookingResponse
	if list != nil {
		bookings = make([]ownerBookingResponse, len(list))
		for i, bk := range list {
			bookings[i] = ownerBookingProjection(bk)
		}
	}
	// The query has no paging yet: newest-first, capped. hasMore tells the
	// client the oldest bookings were left out instead of letting it render a
	// truncated history as the whole record.
	httputil.WriteJSON(w, http.StatusOK, ownerBookingsResponse{
		Bookings: bookings,
		HasMore:  hasMore,
	})
}

func (h *Handler) handleOwnerBookingICS(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	bk, err := h.repo.GetBooking(ctx, r.PathValue("id"), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if bk == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	ownerBooking := *bk
	ownerBooking.ManageToken = ""
	h.writeBookingICS(w, ctx, &ownerBooking, "", false)
}

func (h *Handler) handleUpdateBooking(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	id := r.PathValue("id")
	var body struct {
		Action             string `json:"action"`
		JobID              string `json:"jobId"`
		ApplicationID      string `json:"applicationId"`
		InterviewSessionID string `json:"interviewSessionId"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	switch body.Action {
	case "cancel":
		existing, err := h.repo.GetBooking(ctx, id, p.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if existing == nil {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		if existing.Status != "confirmed" {
			writeBookingNotConfirmed(w, existing.Status)
			return
		}
		if bookingHasEnded(existing, time.Now()) {
			httputil.WriteErr(w, http.StatusConflict, "booking has already ended")
			return
		}
		et, err := h.repo.GetEventTypeByID(ctx, existing.EventTypeID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if et == nil {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		effectWriter, durable := h.repo.(bookingEffectWriter)
		if !durable {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "booking delivery unavailable")
			return
		}
		_, ok, err := effectWriter.CancelBookingWithEffects(ctx, id, p.ID, bookingEffects{
			EventType: *et, Notification: NotifyCanceled,
		})
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "cancel failed")
			return
		}
		if !ok {
			current, err := h.repo.GetBooking(ctx, id, p.ID)
			if err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
				return
			}
			if current != nil {
				if current.Status != "confirmed" {
					writeBookingNotConfirmed(w, current.Status)
					return
				}
				httputil.WriteErr(w, http.StatusConflict, "booking changed while canceling; reload and try again")
				return
			}
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, canceledResponse{Canceled: true})
	case "linkJob":
		jobID := strings.TrimSpace(body.JobID)
		appID := strings.TrimSpace(body.ApplicationID)
		if code, msg := h.verifyLinkTargets(ctx, p.ID, jobID, appID); code != 0 {
			httputil.WriteErr(w, code, msg)
			return
		}
		bk, ok, err := h.repo.LinkBookingJob(ctx, id, p.ID, jobID, appID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "link failed")
			return
		}
		if !ok {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, ownerBookingEnvelope{Booking: ownerBookingProjection(*bk)})
	case "linkInterview":
		sessionID := strings.TrimSpace(body.InterviewSessionID)
		if sessionID == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "interviewSessionId required")
			return
		}
		if h.linkTargets == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "link verification unavailable")
			return
		}
		owns, err := h.linkTargets.OwnsInterviewSession(ctx, p.ID, sessionID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "link failed")
			return
		}
		if !owns {
			httputil.WriteErr(w, http.StatusForbidden, "interview not found")
			return
		}
		bk, ok, err := h.repo.LinkBookingInterview(ctx, id, p.ID, sessionID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "link failed")
			return
		}
		if !ok {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, ownerBookingEnvelope{Booking: ownerBookingProjection(*bk)})
	case "complete", "noShow":
		existing, err := h.repo.GetBooking(ctx, id, p.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if existing == nil {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		if existing.Status != "confirmed" {
			httputil.WriteErr(w, http.StatusConflict, "booking is no longer confirmed")
			return
		}
		if !bookingHasEnded(existing, time.Now()) {
			httputil.WriteErr(w, http.StatusConflict, "booking has not ended")
			return
		}
		status := "completed"
		if body.Action == "noShow" {
			status = "no_show"
		}
		ok, err := h.repo.UpdateBookingStatus(ctx, id, p.ID, status)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
			return
		}
		if !ok {
			// The update guards on status='confirmed', so a miss means either the
			// booking is gone (404) or it is no longer confirmed — e.g. canceled in
			// another tab. The latter is a conflict, not a not-found: retrying can
			// never succeed, so say so rather than inviting a pointless retry.
			existing, err := h.repo.GetBooking(ctx, id, p.ID)
			if err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
				return
			}
			if existing != nil {
				httputil.WriteErr(w, http.StatusConflict, "booking is no longer confirmed")
				return
			}
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, statusResponse{Status: status})
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "unknown action")
	}
}

// handleAnalytics returns the owner's booking summary + daily trend. The
// optional ?tz= is the viewer's zone, so the trend's days match their calendar.
func (h *Handler) handleAnalytics(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	stats, err := h.repo.BookingStats(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	daily, err := h.repo.BookingsDaily(ctx, p.ID, sanitizeTimezone(r.URL.Query().Get("tz")))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, Analytics{Stats: *stats, Daily: daily})
}
