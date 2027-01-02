package calendly

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const adminPageLimit = 100

var (
	errAdminNotFound     = errors.New("calendly admin: not found")
	errAdminConflict     = errors.New("calendly admin: invalid lifecycle transition")
	errAdminUnavailable  = errors.New("calendly admin: store unavailable")
	errAdminInvalidStart = errors.New("calendly admin: invalid start time")
	// errAvailabilityChanged: the rules changed since the admin loaded them.
	errAvailabilityChanged = errors.New("calendly admin: availability changed")
)

type AdminBooking struct {
	ID                 string    `json:"id"`
	EventTypeID        string    `json:"eventTypeId"`
	EventTitle         string    `json:"eventTitle"`
	OwnerProfileID     string    `json:"ownerProfileId"`
	OwnerName          string    `json:"ownerName"`
	OwnerEmail         string    `json:"ownerEmail"`
	StartsAt           time.Time `json:"startsAt"`
	EndsAt             time.Time `json:"endsAt"`
	InviteeName        string    `json:"inviteeName"`
	InviteeEmail       string    `json:"inviteeEmail"`
	InviteeTimezone    string    `json:"inviteeTimezone"`
	Status             string    `json:"status"`
	InterviewSessionID string    `json:"interviewSessionId"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

type AdminEventType struct {
	ID              string    `json:"id"`
	OwnerProfileID  string    `json:"ownerProfileId"`
	OwnerName       string    `json:"ownerName"`
	OwnerEmail      string    `json:"ownerEmail"`
	LinkEnabled     bool      `json:"linkEnabled"`
	Status          string    `json:"status"`
	Title           string    `json:"title"`
	Description     string    `json:"description"`
	DurationMinutes int       `json:"durationMinutes"`
	BufferBeforeMin int       `json:"bufferBeforeMin"`
	BufferAfterMin  int       `json:"bufferAfterMin"`
	MinNoticeMin    int       `json:"minNoticeMin"`
	MaxAdvanceDays  int       `json:"maxAdvanceDays"`
	Timezone        string    `json:"timezone"`
	Location        string    `json:"location"`
	Color           string    `json:"color"`
	Kind            string    `json:"kind"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

type AdminBookingFilter struct {
	Query          string
	Status         string
	OwnerProfileID string
	EventTypeID    string
	From           *time.Time
	To             *time.Time
	Offset         int
	Limit          int
}

type AdminEventTypeFilter struct {
	Query          string
	Status         string
	OwnerProfileID string
	Offset         int
	Limit          int
}

type adminSchedulingStore interface {
	ListAdminBookings(context.Context, AdminBookingFilter) ([]AdminBooking, int, error)
	GetAdminBooking(context.Context, string) (*AdminBooking, error)
	ListAdminEventTypes(context.Context, AdminEventTypeFilter) ([]AdminEventType, int, error)
	AdminCreateEventType(context.Context, *identitykit.Profile, audit.RequestMeta, string, EventTypeInput, *bool, *string, string) (*AdminEventType, error)
	AdminUpdateEventType(context.Context, *identitykit.Profile, audit.RequestMeta, string, EventTypePatch, string) (*AdminEventType, error)
	GetAdminAvailability(context.Context, string) (*Availability, error)
	AdminReplaceRules(context.Context, *identitykit.Profile, audit.RequestMeta, string, []RuleInput, *[]RuleInput, string) (*Availability, error)
	AdminUpsertOverride(context.Context, *identitykit.Profile, audit.RequestMeta, string, OverrideInput, string) (*Availability, error)
	AdminDeleteOverride(context.Context, *identitykit.Profile, audit.RequestMeta, string, string, string) (*Availability, error)
	AdminCancelBooking(context.Context, *identitykit.Profile, audit.RequestMeta, string, string) (*AdminBooking, error)
	AdminSetBookingStatus(context.Context, *identitykit.Profile, audit.RequestMeta, string, string, string) (*AdminBooking, error)
	AdminRescheduleBooking(context.Context, *identitykit.Profile, audit.RequestMeta, string, time.Time, time.Time, time.Time, time.Time, string) (*AdminBooking, error)
}

type adminBookingEffectWriter interface {
	AdminCancelBookingWithEffects(context.Context, *identitykit.Profile, audit.RequestMeta, string, string, bookingEffects) (*AdminBooking, error)
	AdminRescheduleBookingWithEffects(context.Context, *identitykit.Profile, audit.RequestMeta, string, time.Time, time.Time, time.Time, time.Time, string, bookingEffects) (*AdminBooking, error)
}

// registerAdminRoutes mounts the operator console half of scheduling. It runs
// under the same featureflags.Interview drain policy as Register's public/owner
// table —
// see the allow-list there. The admin surface is the one that MANUFACTURES
// bookable links, so leaving it open while the public half is closed would just
// move the funnel one file over.
//
// CLOSED when `interview` is off (each one puts a new bookable slot in front of
// an invitee):
//   - POST   /api/admin/scheduling/event-types            a brand-new bookable link
//   - PATCH  /api/admin/scheduling/event-types/{id}       only when the patch is not
//     pure de-escalation — see adminEventPatchIsDeEscalationOnly
//   - PUT    /api/admin/scheduling/availability           republishes the whole week
//   - POST   /api/admin/scheduling/availability/overrides opens or reshapes a day
//   - DELETE /api/admin/scheduling/availability/overrides/{id}  a deleted override may
//     have been the blackout that was holding a day shut; the route cannot tell which
//     direction it moves without reading the row, so it fails closed
//   - POST   /api/admin/scheduling/bookings/{id}/actions  action "reschedule" only —
//     it books a NEW slot, the same write the public manage route already refuses
//
// OPEN while `interview` is off:
//   - every GET (bookings, event types, availability)     reads create nothing, and an
//     operator running a freeze needs to see what is on the calendar
//   - POST .../bookings/{id}/actions action "cancel"      the drain operation itself
//   - POST .../bookings/{id}/actions "complete"/"no_show" terminal bookkeeping on a
//     booking that already happened; neither creates or moves a slot
//   - PATCH .../event-types/{id} when the patch only disables the link and/or archives
//     the event type — taking a link OFF the air is what a freeze is FOR
func (h *Handler) registerAdminRoutes(mux httproute.Router) {
	// The guard words its refusal the way schedulingAdmin does.
	admin := httproute.With(mux, httproute.Access(httproute.Staff),
		httproute.Denied("interview ops or site config access required"))
	admin.HandleFunc("GET /api/admin/scheduling/bookings", h.handleAdminBookings)
	admin.HandleFunc("POST /api/admin/scheduling/bookings/{id}/actions", h.handleAdminBookingAction)
	admin.HandleFunc("GET /api/admin/scheduling/event-types", h.handleAdminEventTypes)
	admin.HandleFunc("POST /api/admin/scheduling/event-types", h.handleAdminCreateEventType)
	admin.HandleFunc("PATCH /api/admin/scheduling/event-types/{id}", h.handleAdminUpdateEventType)
	admin.HandleFunc("GET /api/admin/scheduling/availability", h.handleAdminAvailability)
	admin.HandleFunc("PUT /api/admin/scheduling/availability", h.handleAdminReplaceAvailability)
	admin.HandleFunc("POST /api/admin/scheduling/availability/overrides", h.handleAdminUpsertAvailabilityOverride)
	admin.HandleFunc("DELETE /api/admin/scheduling/availability/overrides/{id}", h.handleAdminDeleteAvailabilityOverride)
}

// canReadAdminScheduling and canWriteAdminScheduling are the console's two
// scheduling boundaries. The panel lives inside Interview Ops, so that module's
// grant opens it (view reads, manage writes); Site Config keeps the access it
// always had, because scheduling's settings were filed there first.
func canReadAdminScheduling(p *identitykit.Profile) bool {
	return p.CanViewModule(identitykit.ModuleInterview) || p.CanManageSiteConfig()
}

func canWriteAdminScheduling(p *identitykit.Profile) bool {
	return p.CanManageModule(identitykit.ModuleInterview) || p.CanManageSiteConfig()
}

// fullAdmin authorizes a scheduling write.
func (h *Handler) fullAdmin(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.schedulingAdmin(w, r, canWriteAdminScheduling)
}

// schedulingReader authorizes a scheduling read.
func (h *Handler) schedulingReader(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.schedulingAdmin(w, r, canReadAdminScheduling)
}

func (h *Handler) schedulingAdmin(
	w http.ResponseWriter, r *http.Request, allowed func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if !allowed(p) {
		httputil.WriteErr(w, http.StatusForbidden, "interview ops or site config access required")
		return nil, false
	}
	return p, true
}

func (h *Handler) adminScheduling() (adminSchedulingStore, error) {
	s, ok := h.repo.(adminSchedulingStore)
	if !ok || s == nil {
		return nil, errAdminUnavailable
	}
	return s, nil
}

func adminPagination(r *http.Request) (int, int) {
	start, _ := strconv.Atoi(r.URL.Query().Get("_start"))
	end, err := strconv.Atoi(r.URL.Query().Get("_end"))
	if start < 0 {
		start = 0
	}
	if err != nil || end <= start {
		end = start + 50
	}
	if end-start > adminPageLimit {
		end = start + adminPageLimit
	}
	return start, end - start
}

func parseAdminTime(raw string) (*time.Time, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	t, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil {
		return nil, err
	}
	t = t.UTC()
	return &t, nil
}

func validateReason(reason string) (string, bool) {
	if !utf8.ValidString(reason) || strings.ContainsRune(reason, 0) {
		return "", false
	}
	reason = strings.TrimSpace(reason)
	n := utf8.RuneCountInString(reason)
	return reason, n >= 3 && n <= 500
}

func (h *Handler) handleAdminBookings(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.schedulingReader(w, r); !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status != "" && status != "confirmed" && status != "canceled" && status != "completed" && status != "no_show" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid status")
		return
	}
	from, err := parseAdminTime(r.URL.Query().Get("from"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid from")
		return
	}
	to, err := parseAdminTime(r.URL.Query().Get("to"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid to")
		return
	}
	if from != nil && to != nil && !to.After(*from) {
		httputil.WriteErr(w, http.StatusBadRequest, "to must be after from")
		return
	}
	offset, limit := adminPagination(r)
	ownerProfileID := strings.TrimSpace(r.URL.Query().Get("owner_profile_id"))
	if ownerProfileID != "" {
		if _, ok := database.ResourceUUID(ownerProfileID); !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid owner_profile_id")
			return
		}
	}
	eventTypeID := strings.TrimSpace(r.URL.Query().Get("event_type_id"))
	if eventTypeID != "" {
		if _, ok := database.ResourceUUID(eventTypeID); !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid event_type_id")
			return
		}
	}
	rows, total, err := store.ListAdminBookings(r.Context(), AdminBookingFilter{
		Query: clampStr(r.URL.Query().Get("q"), 200), Status: status,
		OwnerProfileID: ownerProfileID,
		EventTypeID:    eventTypeID,
		From:           from, To: to, Offset: offset, Limit: limit,
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "list failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, adminBookingsResponse{Rows: rows, Total: total})
}

func (h *Handler) handleAdminEventTypes(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.schedulingReader(w, r); !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status != "" && status != "active" && status != "archived" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid status")
		return
	}
	offset, limit := adminPagination(r)
	ownerProfileID := strings.TrimSpace(r.URL.Query().Get("owner_profile_id"))
	if ownerProfileID != "" {
		if _, ok := database.ResourceUUID(ownerProfileID); !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid owner_profile_id")
			return
		}
	}
	rows, total, err := store.ListAdminEventTypes(r.Context(), AdminEventTypeFilter{
		Query: clampStr(r.URL.Query().Get("q"), 200), Status: status,
		OwnerProfileID: ownerProfileID, Offset: offset, Limit: limit,
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "list failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, adminEventTypesResponse{Rows: rows, Total: total})
}

type adminEventTypeBody struct {
	OwnerProfileID string `json:"ownerProfileId"`
	Reason         string `json:"reason"`
	eventTypePatchBody
}

func (h *Handler) handleAdminCreateEventType(w http.ResponseWriter, r *http.Request) {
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
	var body adminEventTypeBody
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
	patch, patchErr := body.patch()
	if patchErr != "" {
		httputil.WriteErr(w, http.StatusBadRequest, patchErr)
		return
	}
	in := patch.applyTo(EventTypeInput{Title: "Meeting", DurationMinutes: 30, MinNoticeMin: 240, MaxAdvanceDays: 60, Timezone: "UTC", Kind: "meeting"})
	et, err := store.AdminCreateEventType(r.Context(), actor, audit.RequestMetaFromRequest(r), ownerID, in, patch.LinkEnabled, patch.Status, reason)
	if adminWriteError(w, err) {
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, adminEventTypeResponse{EventType: et})
}

// adminEventPatchIsDeEscalationOnly reports whether a patch does nothing but
// take an event type OFF the air: turning its public link off and/or archiving
// it.
//
// Gating the whole PATCH was the tempting answer and the wrong one. The single
// write an operator most needs DURING a freeze is the unpublish — closing the
// route would hand them a kill switch that also disables the kill switch. The
// payload is a field-level patch, so the split is honest rather than a guess:
// linkEnabled:false and status:"archived" strictly reduce what an invitee can
// reach, and every other field (title, duration, timezone, kind, or flipping
// either of those two back on) can put a bookable link back in front of
// someone. A patch that mixes a de-escalation with any other field closes —
// otherwise "linkEnabled":false becomes a password that unlocks the rest.
func adminEventPatchIsDeEscalationOnly(p EventTypePatch) bool {
	if p.Title != nil || p.Description != nil || p.DurationMinutes != nil ||
		p.BufferBeforeMin != nil || p.BufferAfterMin != nil || p.MinNoticeMin != nil ||
		p.MaxAdvanceDays != nil || p.Timezone != nil || p.Location != nil ||
		p.Color != nil || p.Kind != nil {
		return false
	}
	if p.LinkEnabled != nil && *p.LinkEnabled {
		return false
	}
	if p.Status != nil && *p.Status != "archived" {
		return false
	}
	// An all-nil patch is not a de-escalation; callers reject it as empty
	// before asking, but do not let it fall through as "open" if that ever
	// stops being true.
	return p.LinkEnabled != nil || p.Status != nil
}

func (h *Handler) handleAdminUpdateEventType(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.fullAdmin(w, r)
	if !ok {
		return
	}
	store, err := h.adminScheduling()
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "scheduling admin unavailable")
		return
	}
	var body adminEventTypeBody
	if decodeBody(r, &body) != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason, valid := validateReason(body.Reason)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3 to 500 characters")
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
	// Gate on the SHAPE of the patch, not the route. Evaluation order matters:
	// requireInterviewEnabled writes the 503, so it must only run once the
	// patch has been shown to be an escalation.
	if !adminEventPatchIsDeEscalationOnly(patch) && !h.requireInterviewEnabled(w, r) {
		return
	}
	et, err := store.AdminUpdateEventType(r.Context(), actor, audit.RequestMetaFromRequest(r), r.PathValue("id"), patch, reason)
	if adminWriteError(w, err) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, adminEventTypeResponse{EventType: et})
}
