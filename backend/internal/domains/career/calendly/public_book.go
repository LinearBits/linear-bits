package calendly

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

var (
	errInviteeNameRequired = errors.New("name required")
	errInviteeNameInvalid  = errors.New("invalid name")
	errInviteeNameTooLong  = errors.New("name is too long")
	errInviteeEmailInvalid = errors.New("valid email required")
	errInviteeEmailTooLong = errors.New("email is too long")
	errInviteePhoneInvalid = errors.New("invalid phone")
	errInviteePhoneTooLong = errors.New("phone is too long")
	errInviteeNotesInvalid = errors.New("invalid notes")
	errInviteeNotesTooLong = errors.New("notes are too long")
)

type inviteeDetails struct {
	name  string
	email string
	phone string
	notes string
}

func validateInviteeDetails(name, email, phone, notes string) (inviteeDetails, error) {
	details := inviteeDetails{
		name:  strings.TrimSpace(name),
		email: strings.TrimSpace(email),
		phone: strings.TrimSpace(phone),
		notes: strings.TrimSpace(notes),
	}
	if details.name == "" {
		return inviteeDetails{}, errInviteeNameRequired
	}
	if !utf8.ValidString(details.name) || hasUnsafeControl(details.name, false) {
		return inviteeDetails{}, errInviteeNameInvalid
	}
	if utf8.RuneCountInString(details.name) > maxName {
		return inviteeDetails{}, errInviteeNameTooLong
	}
	if len(details.email) > maxEmail {
		return inviteeDetails{}, errInviteeEmailTooLong
	}
	address, err := mail.ParseAddress(details.email)
	if err != nil || address.Address != details.email || hasUnsafeControl(details.email, false) {
		return inviteeDetails{}, errInviteeEmailInvalid
	}
	if utf8.RuneCountInString(details.phone) > maxPhone {
		return inviteeDetails{}, errInviteePhoneTooLong
	}
	if details.phone != "" && !validInviteePhone(details.phone) {
		return inviteeDetails{}, errInviteePhoneInvalid
	}
	if !utf8.ValidString(details.notes) || hasUnsafeControl(details.notes, true) {
		return inviteeDetails{}, errInviteeNotesInvalid
	}
	if utf8.RuneCountInString(details.notes) > maxNotes {
		return inviteeDetails{}, errInviteeNotesTooLong
	}
	return details, nil
}

func hasUnsafeControl(value string, multiline bool) bool {
	for _, r := range value {
		if !unicode.IsControl(r) {
			continue
		}
		if multiline && (r == '\n' || r == '\r' || r == '\t') {
			continue
		}
		return true
	}
	return false
}

func validInviteePhone(phone string) bool {
	digits := 0
	for _, r := range phone {
		if r >= '0' && r <= '9' {
			digits++
			continue
		}
		if unicode.IsSpace(r) {
			continue
		}
		switch r {
		case '+', '-', '(', ')', '.', '/', ',', '#', '*', 'x', 'X', 'e', 'E', 't', 'T':
		default:
			return false
		}
	}
	return digits >= 3
}

// ---------------------------------------------------------------------------
// Public: booking (token is the credential — no ProfileFromRequest gate)
// ---------------------------------------------------------------------------

func setManageTokenResponseHeaders(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Pragma", "no-cache")
}

func (h *Handler) handlePublicEventType(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	et, err := h.repo.GetEventTypeByToken(ctx, r.PathValue("token"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !h.publicBookable(ctx, et) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, publicEventTypeResponse{EventType: h.publicProjection(ctx, et, false)})
}

func (h *Handler) handlePublicSlots(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	et, err := h.repo.GetEventTypeByToken(ctx, r.PathValue("token"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !h.publicBookable(ctx, et) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	slots, truncated, err := h.computeSlots(ctx, et, r.URL.Query().Get("from"), r.URL.Query().Get("to"), nil)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, slotsResponse(slots, truncated, et.Timezone))
}

func (h *Handler) handlePublicReserve(w http.ResponseWriter, r *http.Request) {
	setManageTokenResponseHeaders(w)
	ctx := r.Context()
	// Reserving creates — a booking row, confirmation mail, and for interview-kind
	// links the same interview_sessions row POST /api/interviews refuses while
	// the interview feature is disabled. Carry the decision into the write.
	interviewEnabled := featureflags.Enabled(ctx, h.flags, featureflags.Interview)
	if !interviewEnabled {
		writeInterviewUnavailable(w)
		return
	}
	et, err := h.repo.GetEventTypeByToken(ctx, r.PathValue("token"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !h.publicBookable(ctx, et) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	var body struct {
		StartsAt string `json:"startsAt"`
		Name     string `json:"name"`
		Email    string `json:"email"`
		Phone    string `json:"phone"`
		Notes    string `json:"notes"`
		Timezone string `json:"timezone"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "your notes are too long to send; shorten them and try again")
		return
	}
	startUTC, perr := time.Parse(time.RFC3339Nano, strings.TrimSpace(body.StartsAt))
	if perr != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid startsAt")
		return
	}
	invitee, validationErr := validateInviteeDetails(body.Name, body.Email, body.Phone, body.Notes)
	if validationErr != nil {
		httputil.WriteErr(w, http.StatusBadRequest, validationErr.Error())
		return
	}
	rules, overrides, err := h.availabilityFor(ctx, et.OwnerProfileID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	startUTC = startUTC.UTC()
	booked, err := h.busyBetween(ctx, et.OwnerProfileID, startUTC.Add(-24*time.Hour-bufferPad(et)), startUTC.Add(48*time.Hour+bufferPad(et)), nil, true)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	endUTC, ok := ValidateSlot(*et, rules, overrides, booked, startUTC, time.Now())
	if !ok {
		httputil.WriteErr(w, http.StatusConflict, "slot not available")
		return
	}
	bookerID := ""
	if h.auth != nil {
		if bp, bcode, _ := h.auth.ProfileFromRequest(ctx, r); bcode == 0 && bp != nil && !bp.IsAnonymous {
			bookerID = bp.ID
		}
	}
	in := BookingInput{
		EventTypeID:     et.ID,
		OwnerID:         et.OwnerProfileID,
		BookerID:        bookerID,
		StartsAt:        startUTC,
		EndsAt:          endUTC,
		GuardStart:      startUTC.Add(-time.Duration(et.BufferBeforeMin) * time.Minute),
		GuardEnd:        endUTC.Add(time.Duration(et.BufferAfterMin) * time.Minute),
		InviteeName:     invitee.name,
		InviteeEmail:    invitee.email,
		InviteePhone:    invitee.phone,
		InviteeNotes:    invitee.notes,
		InviteeTimezone: sanitizeTimezone(body.Timezone),
		JobID:           et.JobID,
		ApplicationID:   et.ApplicationID,
	}
	effectWriter, ok := h.repo.(bookingEffectWriter)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "booking delivery unavailable")
		return
	}
	effects := bookingEffects{
		EventType:          *et,
		Notification:       NotifyCreated,
		ProvisionInterview: et.Kind == "interview" && interviewEnabled,
		Caps:               defaultPublicBookingCaps,
	}
	if effects.ProvisionInterview {
		effects.InterviewBoardLimit, err = h.interviewBoardLimit(ctx, et.OwnerProfileID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "interview availability unavailable")
			return
		}
	}
	bk, err := effectWriter.CreateBookingWithEffects(ctx, in, effects)
	if errors.Is(err, ErrSlotTaken) {
		httputil.WriteErr(w, http.StatusConflict, "slot no longer available")
		return
	}
	if errors.Is(err, ErrBoardLimitReached) {
		httputil.WriteErr(w, http.StatusConflict, "The host has no live boards available. Check with the host before booking.")
		return
	}
	if writePublicCapRefusal(w, r, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reserve failed")
		return
	}
	writePublicBooking(w, http.StatusCreated, bk, et.Location)
}

func writePublicBooking(w http.ResponseWriter, status int, bk *Booking, location string) {
	httputil.WriteJSON(w, status, publicBookingResponse{Booking: publicBookingItem{
		ID:          bk.ID,
		StartsAt:    bk.StartsAt,
		EndsAt:      bk.EndsAt,
		ManageToken: bk.ManageToken,
		Location:    location,
	}})
}

// interviewTitle derives a readable interview-session title from the booking.
func interviewTitle(bk Booking, et EventType) string {
	name := textutil.FirstNonEmpty(bk.InviteeName, bk.InviteeEmail, "Candidate")
	if et.JobTitle != "" {
		return et.JobTitle + " — " + name
	}
	return et.Title + " — " + name
}

func (h *Handler) handleManageGet(w http.ResponseWriter, r *http.Request) {
	setManageTokenResponseHeaders(w)
	ctx := r.Context()
	bk, err := h.repo.GetBookingByToken(ctx, r.PathValue("manageToken"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if bk == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	et, err := h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	publicOK := h.publicBookable(ctx, et)
	resp := manageBookingResponse{
		CanReschedule: featureflags.Enabled(ctx, h.flags, featureflags.Interview) && publicOK && bookingCanReschedule(bk, et, time.Now()),
		Booking: manageBookingItem{
			ID:              bk.ID,
			Status:          bk.Status,
			StartsAt:        bk.StartsAt,
			EndsAt:          bk.EndsAt,
			InviteeName:     bk.InviteeName,
			InviteeEmail:    bk.InviteeEmail,
			InviteeNotes:    bk.InviteeNotes,
			InviteeTimezone: bk.InviteeTimezone,
			ManageToken:     bk.ManageToken,
		},
	}
	if et != nil {
		// The private meeting URL is for an upcoming meeting only; a canceled
		// or past booking's link (or a suspended owner's link) must not keep opening the owner's room.
		reveal := h.ownerActive(ctx, et.OwnerProfileID) && bk.Status == "confirmed" && !bookingHasEnded(bk, time.Now())
		projected := h.publicProjection(ctx, et, reveal)
		resp.EventType = &projected
	}
	httputil.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) handleManageSlots(w http.ResponseWriter, r *http.Request) {
	setManageTokenResponseHeaders(w)
	ctx := r.Context()
	bk, err := h.repo.GetBookingByToken(ctx, r.PathValue("manageToken"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if bk == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// The owner's free/busy grid is for moving a live booking; a canceled or
	// past one's token must not outlive a rotated public link.
	if bk.Status != "confirmed" {
		writeBookingNotConfirmed(w, bk.Status)
		return
	}
	if bookingHasEnded(bk, time.Now()) {
		httputil.WriteErr(w, http.StatusConflict, "booking has already ended")
		return
	}
	et, err := h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !h.publicBookable(ctx, et) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	slots, truncated, err := h.computeSlots(ctx, et, r.URL.Query().Get("from"), r.URL.Query().Get("to"), bk)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, slotsResponse(slots, truncated, et.Timezone))
}

func (h *Handler) handleManageCancel(w http.ResponseWriter, r *http.Request) {
	setManageTokenResponseHeaders(w)
	ctx := r.Context()
	token := r.PathValue("manageToken")
	bk, err := h.repo.GetBookingByToken(ctx, token)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if bk == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if bk.Status != "confirmed" {
		writeBookingNotConfirmed(w, bk.Status)
		return
	}
	if bookingHasEnded(bk, time.Now()) {
		httputil.WriteErr(w, http.StatusConflict, "booking has already ended")
		return
	}
	et, err := h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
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
	_, ok, err := effectWriter.CancelBookingByTokenWithEffects(ctx, token, bookingEffects{
		EventType: *et, Notification: NotifyCanceled,
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "cancel failed")
		return
	}
	if !ok {
		current, err := h.repo.GetBookingByToken(ctx, token)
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
}

func (h *Handler) handleManageReschedule(w http.ResponseWriter, r *http.Request) {
	setManageTokenResponseHeaders(w)
	// Rescheduling books a new slot, so it closes with the product. Cancel and
	// the manage GET above stay open — see the drain allow-list in api.go.
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	ctx := r.Context()
	token := r.PathValue("manageToken")
	bk, err := h.repo.GetBookingByToken(ctx, token)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if bk == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if bk.Status != "confirmed" {
		writeBookingNotConfirmed(w, bk.Status)
		return
	}
	if bookingHasEnded(bk, time.Now()) {
		httputil.WriteErr(w, http.StatusConflict, "booking has already ended")
		return
	}
	et, err := h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !h.publicBookable(ctx, et) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	var body struct {
		StartsAt string `json:"startsAt"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	startUTC, perr := time.Parse(time.RFC3339Nano, strings.TrimSpace(body.StartsAt))
	if perr != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid startsAt")
		return
	}
	startUTC = startUTC.UTC()
	if startUTC.Equal(bk.StartsAt) {
		writePublicBooking(w, http.StatusOK, bk, et.Location)
		return
	}
	rules, overrides, err := h.availabilityFor(ctx, et.OwnerProfileID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	booked, err := h.busyBetween(ctx, et.OwnerProfileID, startUTC.Add(-24*time.Hour-bufferPad(et)), startUTC.Add(48*time.Hour+bufferPad(et)), bk, true)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	endUTC, ok := ValidateSlot(*et, rules, overrides, booked, startUTC, time.Now())
	if !ok {
		httputil.WriteErr(w, http.StatusConflict, "slot not available")
		return
	}
	guardStart := startUTC.Add(-time.Duration(et.BufferBeforeMin) * time.Minute)
	guardEnd := endUTC.Add(time.Duration(et.BufferAfterMin) * time.Minute)
	effectWriter, durable := h.repo.(bookingEffectWriter)
	if !durable {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "booking delivery unavailable")
		return
	}
	nb, err := effectWriter.RescheduleBookingByTokenWithEffects(
		ctx, token, et.OwnerProfileID, bk.ID, startUTC, endUTC, guardStart, guardEnd,
		bookingEffects{EventType: *et, Notification: NotifyRescheduled, Caps: defaultPublicBookingCaps},
	)
	if errors.Is(err, ErrSlotTaken) {
		httputil.WriteErr(w, http.StatusConflict, "slot no longer available")
		return
	}
	if writePublicCapRefusal(w, r, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reschedule failed")
		return
	}
	if nb == nil {
		current, err := h.repo.GetBookingByToken(ctx, token)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if current != nil {
			if current.Status != "confirmed" {
				writeBookingNotConfirmed(w, current.Status)
				return
			}
			httputil.WriteErr(w, http.StatusConflict, "booking changed while rescheduling; reload and try again")
			return
		}
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	writePublicBooking(w, http.StatusOK, nb, et.Location)
}

// handleBookingICS serves a booking as a downloadable .ics (invite or, once
// canceled, a CANCEL that removes it). Public — the manage token is the credential.
func (h *Handler) handleBookingICS(w http.ResponseWriter, r *http.Request) {
	setManageTokenResponseHeaders(w)
	ctx := r.Context()
	bk, err := h.repo.GetBookingByToken(ctx, r.PathValue("manageToken"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if bk == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.writeBookingICS(w, ctx, bk, h.manageURL(bk.ManageToken), true)
}

func (h *Handler) writeBookingICS(w http.ResponseWriter, ctx context.Context, bk *Booking, manageURL string, invitee bool) {
	et, err := h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
	if err != nil {
		slog.WarnContext(ctx, "calendly: ics event type lookup failed", "error", err, "booking", bk.ID)
	}
	if et == nil {
		et = &EventType{Title: "Meeting"}
	}
	// The manage view's reveal rule: a canceled or past booking's token (or a
	// suspended owner's) must not keep handing out the private meeting URL.
	if invitee && strings.TrimSpace(et.Location) != "" &&
		!(h.ownerActive(ctx, et.OwnerProfileID) && bk.Status == "confirmed" && !bookingHasEnded(bk, time.Now())) {
		masked := *et
		masked.Location = publicLocationLabel(et.Location)
		et = &masked
	}
	method := ICSRequest
	if bk.Status == "canceled" {
		method = ICSCancel
	}
	data := BuildICS(ICSInput{
		Booking:       *bk,
		EventType:     *et,
		OrganizerName: h.ownerName(ctx, et.OwnerProfileID),
		OrganizerMail: h.ownerEmail(ctx, et.OwnerProfileID),
		ManageURL:     manageURL,
		Method:        method,
		Sequence:      icsSequence(*bk, method),
	})
	w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="booking.ics"`)
	w.Header().Set("Cache-Control", "private, no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}
