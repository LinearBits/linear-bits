package calendly

import (
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ---------------------------------------------------------------------------
// Owner: event types
// ---------------------------------------------------------------------------

func (h *Handler) handleListEventTypes(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	list, err := h.repo.ListEventTypes(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, eventTypesResponse{EventTypes: list})
}

func (h *Handler) handleGetEventType(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	et, err := h.repo.GetEventType(ctx, r.PathValue("id"), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if et == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, eventTypeResponse{EventType: et})
}

func (h *Handler) handleCreateEventType(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body struct {
		Title           string `json:"title"`
		Description     string `json:"description"`
		DurationMinutes *int   `json:"durationMinutes"`
		BufferBeforeMin *int   `json:"bufferBeforeMin"`
		BufferAfterMin  *int   `json:"bufferAfterMin"`
		MinNoticeMin    *int   `json:"minNoticeMin"`
		MaxAdvanceDays  *int   `json:"maxAdvanceDays"`
		Timezone        string `json:"timezone"`
		Location        string `json:"location"`
		Color           string `json:"color"`
		Kind            string `json:"kind"`
		JobID           string `json:"jobId"`
		ApplicationID   string `json:"applicationId"`
		JobTitle        string `json:"jobTitle"`
		JobCompany      string `json:"jobCompany"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this event type is too large to save; shorten its text")
		return
	}
	timezone, ok := ownerTimezone(body.Timezone)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid timezone")
		return
	}
	color, ok := sanitizeColor(body.Color)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid color")
		return
	}
	appID := strings.TrimSpace(body.ApplicationID)
	jobID := strings.TrimSpace(body.JobID)
	if code, msg := h.verifyLinkTargets(ctx, p.ID, jobID, appID); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	in := EventTypeInput{
		Title:           titleOr(body.Title, "Meeting", maxTitle),
		Description:     clampStr(body.Description, maxDescription),
		DurationMinutes: min(max(intOr(body.DurationMinutes, 30), minDuration), maxDuration),
		BufferBeforeMin: min(max(intOr(body.BufferBeforeMin, 0), 0), maxBuffer),
		BufferAfterMin:  min(max(intOr(body.BufferAfterMin, 0), 0), maxBuffer),
		MinNoticeMin:    min(max(intOr(body.MinNoticeMin, 240), 0), maxNoticeMin),
		MaxAdvanceDays:  min(max(intOr(body.MaxAdvanceDays, 60), 1), maxAdvanceDays),
		Timezone:        timezone,
		Location:        clampStr(body.Location, maxLocation),
		Color:           color,
		Kind:            sanitizeKind(body.Kind),
		JobID:           jobID,
		ApplicationID:   appID,
		JobTitle:        clampStr(body.JobTitle, maxTitle),
		JobCompany:      clampStr(body.JobCompany, maxTitle),
	}
	limit, allowance, ok := h.allowAnotherBookingLink(w, r, p, "")
	if !ok {
		return
	}
	et, err := h.createEventType(ctx, p.ID, in, limit)
	if errors.Is(err, ErrBookingLinkLimit) {
		h.writeBookingLinkLimit(w, r, allowance)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, eventTypeResponse{EventType: et})
}

// eventTypePatchBody is the partial event-type payload shared by the owner and
// admin PATCH routes (the admin create route reuses it for its field set).
type eventTypePatchBody struct {
	Title           *string `json:"title"`
	Description     *string `json:"description"`
	DurationMinutes *int    `json:"durationMinutes"`
	BufferBeforeMin *int    `json:"bufferBeforeMin"`
	BufferAfterMin  *int    `json:"bufferAfterMin"`
	MinNoticeMin    *int    `json:"minNoticeMin"`
	MaxAdvanceDays  *int    `json:"maxAdvanceDays"`
	Timezone        *string `json:"timezone"`
	Location        *string `json:"location"`
	Color           *string `json:"color"`
	Kind            *string `json:"kind"`
	LinkEnabled     *bool   `json:"linkEnabled"`
	Status          *string `json:"status"`
}

// patch clamps and sanitizes every present field; the string result is a
// client-facing validation message (empty when the body is valid).
func (body eventTypePatchBody) patch() (EventTypePatch, string) {
	p := EventTypePatch{LinkEnabled: body.LinkEnabled}
	if body.Title != nil {
		v := titleOr(*body.Title, "Meeting", maxTitle)
		p.Title = &v
	}
	if body.Description != nil {
		v := clampStr(*body.Description, maxDescription)
		p.Description = &v
	}
	p.DurationMinutes = clampIntPtr(body.DurationMinutes, minDuration, maxDuration)
	p.BufferBeforeMin = clampIntPtr(body.BufferBeforeMin, 0, maxBuffer)
	p.BufferAfterMin = clampIntPtr(body.BufferAfterMin, 0, maxBuffer)
	p.MinNoticeMin = clampIntPtr(body.MinNoticeMin, 0, maxNoticeMin)
	p.MaxAdvanceDays = clampIntPtr(body.MaxAdvanceDays, 1, maxAdvanceDays)
	if body.Timezone != nil {
		v, ok := ownerTimezone(*body.Timezone)
		if !ok {
			return p, "invalid timezone"
		}
		p.Timezone = &v
	}
	if body.Location != nil {
		v := clampStr(*body.Location, maxLocation)
		p.Location = &v
	}
	if body.Color != nil {
		v, ok := sanitizeColor(*body.Color)
		if !ok {
			return p, "invalid color"
		}
		p.Color = &v
	}
	if body.Kind != nil {
		v := sanitizeKind(*body.Kind)
		p.Kind = &v
	}
	if body.Status != nil {
		v := strings.TrimSpace(*body.Status)
		if v != "active" && v != "archived" {
			return p, "invalid status"
		}
		p.Status = &v
	}
	return p, ""
}

func (h *Handler) handleUpdateEventType(w http.ResponseWriter, r *http.Request) {
	// NOTE: no gate here. This route is split by the SHAPE of the patch, not
	// by the route — see the check below the patch is assembled.
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body eventTypePatchBody
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this event type is too large to save; shorten its text")
		return
	}
	patch, patchErr := body.patch()
	if patchErr != "" {
		httputil.WriteErr(w, http.StatusBadRequest, patchErr)
		return
	}
	if patch.IsEmpty() {
		httputil.WriteErr(w, http.StatusBadRequest, "no fields to update")
		return
	}
	// Unpublishing or archiving stays reachable while `interview` is off;
	// anything that could put a bookable link back in front of an invitee
	// closes. requireInterviewEnabled writes the 503, so it must run only
	// after the patch has been shown to be an escalation.
	if !adminEventPatchIsDeEscalationOnly(patch) && !h.requireInterviewEnabled(w, r) {
		return
	}
	limit := -1
	var allowance entitlementkit.Allowance
	if patch.Status != nil && *patch.Status == "active" {
		var ok bool
		if limit, allowance, ok = h.allowAnotherBookingLink(w, r, p, r.PathValue("id")); !ok {
			return
		}
	}
	et, ok, err := h.updateEventType(ctx, r.PathValue("id"), p.ID, patch, limit)
	if errors.Is(err, ErrBookingLinkLimit) {
		h.writeBookingLinkLimit(w, r, allowance)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, eventTypeResponse{EventType: et})
}

func (h *Handler) handleDeleteEventType(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	ok, err := h.repo.DeleteEventType(ctx, r.PathValue("id"), p.ID)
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

func (h *Handler) handleRotateToken(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.owner(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	et, ok, err := h.repo.RotateEventTypeToken(ctx, r.PathValue("id"), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "rotate failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, eventTypeResponse{EventType: et})
}
