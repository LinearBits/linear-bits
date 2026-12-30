package calendly

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Advisory size / range bounds.
const (
	maxTitle       = 200
	maxDescription = 5000
	maxLocation    = 500
	maxName        = 200
	maxEmail       = 320
	maxPhone       = 40
	maxNotes       = 5000
	minDuration    = 5
	maxDuration    = 1440
	maxBuffer      = 1440
	maxNoticeMin   = 100000
	maxAdvanceDays = 365
	dayInMinutes   = 1440
)

// Store is the data access surface required by the calendly HTTP handler.
type Store interface {
	ListEventTypes(ctx context.Context, ownerID string) ([]EventType, error)
	GetEventType(ctx context.Context, id, ownerID string) (*EventType, error)
	GetEventTypeByID(ctx context.Context, id string) (*EventType, error)
	GetEventTypeByToken(ctx context.Context, token string) (*EventType, error)
	CreateEventType(ctx context.Context, ownerID string, in EventTypeInput) (*EventType, error)
	UpdateEventType(ctx context.Context, id, ownerID string, patch EventTypePatch) (*EventType, bool, error)
	DeleteEventType(ctx context.Context, id, ownerID string) (bool, error)
	RotateEventTypeToken(ctx context.Context, id, ownerID string) (*EventType, bool, error)

	GetAvailability(ctx context.Context, ownerID string) (*Availability, error)
	RulesForOwner(ctx context.Context, ownerID string) ([]AvailabilityRule, error)
	OverridesForOwner(ctx context.Context, ownerID string) ([]Override, error)
	ReplaceRules(ctx context.Context, ownerID string, rules []RuleInput, expected *[]RuleInput) error
	UpsertOverride(ctx context.Context, ownerID string, o OverrideInput) (*Override, error)
	DeleteOverride(ctx context.Context, id, ownerID string) (bool, error)

	ListBookings(ctx context.Context, ownerID string) ([]Booking, error)
	GetBooking(ctx context.Context, id, ownerID string) (*Booking, error)
	GetBookingByToken(ctx context.Context, manageToken string) (*Booking, error)
	ConfirmedBookingsInRange(ctx context.Context, ownerID string, from, to time.Time) ([]Slot, error)
	CreateBooking(ctx context.Context, in BookingInput) (*Booking, error)
	CancelBooking(ctx context.Context, id, ownerID string) (bool, error)
	CancelBookingByToken(ctx context.Context, manageToken string) (bool, error)
	RescheduleBookingByToken(ctx context.Context, manageToken, ownerID, excludeID string, startsAt, endsAt, guardStart, guardEnd time.Time) (*Booking, error)
	LinkBookingJob(ctx context.Context, id, ownerID, jobID, applicationID string) (*Booking, bool, error)
	LinkBookingInterview(ctx context.Context, id, ownerID, interviewSessionID string) (*Booking, bool, error)

	UpdateBookingStatus(ctx context.Context, id, ownerID, status string) (bool, error)
	// UpcomingBookings returns bookings within the horizon that still owe an
	// unclaimed, due reminder for one of leads.
	UpcomingBookings(ctx context.Context, horizon time.Time, leads []int) ([]Booking, error)
	// DeliverReminder claims one (booking, lead) reminder and runs deliver
	// before the claim commits; false means it is in flight elsewhere or sent.
	DeliverReminder(ctx context.Context, bookingID string, leadMin int, deliver func(context.Context) error) (bool, error)
	// ClaimedReminderLeads returns the lead offsets already claimed per booking,
	// so a pass skips the DeliverReminder claim for reminders already sent.
	ClaimedReminderLeads(ctx context.Context, bookingIDs []string) (map[string]map[int]bool, error)
	BookingStats(ctx context.Context, ownerID string) (*Stats, error)
	BookingsDaily(ctx context.Context, ownerID, tz string) ([]DayCount, error)
}

// ProfileLookup resolves owner display name / email for notifications.
type ProfileLookup interface {
	ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error)
}

// InterviewCreator provisions an interview session when an interview-kind link
// is booked. It is optional; when nil, interview auto-creation is skipped.
type InterviewCreator interface {
	CreateInterviewSession(ctx context.Context, ownerID, title string) (string, error)
}

// LinkTargetVerifier confirms the caller owns job/application/interview targets
// before a booking link mutates foreign-key references.
type LinkTargetVerifier interface {
	OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error)
	OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error)
	OwnsInterviewSession(ctx context.Context, ownerID, sessionID string) (bool, error)
}

// Handler serves the /api/calendly/* routes.
type Handler struct {
	repo          Store
	auth          identitykit.Authenticator
	profiles      ProfileLookup
	notifier      Notifier
	interviews    InterviewCreator
	linkTargets   LinkTargetVerifier
	publicBaseURL string
	flags         featureflags.Gate
	engine        BookingAllowances
	events        *domainevents.Bus
	calendarBusy  busyCache
	reminderRetry reminderBackoff
}

// HandlerOption configures optional dependencies on a calendly Handler.
type HandlerOption func(*Handler)

// WithFeatureGate wires the release gate. Scheduling and public booking are the
// invitee-facing half of the `interview` product, so they close with it.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithEventBus injects the domain event bus for booking lifecycle events.
func WithEventBus(bus *domainevents.Bus) HandlerOption {
	return func(h *Handler) { h.events = bus }
}

// WithInterviewCreator wires interview auto-provisioning for interview-kind
// event types. Optional — leave unset to disable auto-creation.
func WithInterviewCreator(c InterviewCreator) HandlerOption {
	return func(h *Handler) { h.interviews = c }
}

// WithLinkTargetVerifier wires ownership checks for booking link mutations.
func WithLinkTargetVerifier(v LinkTargetVerifier) HandlerOption {
	return func(h *Handler) { h.linkTargets = v }
}

// NewHandler constructs the calendly HTTP handler.
func NewHandler(repo Store, auth identitykit.Authenticator, profiles ProfileLookup, notifier Notifier, opts ...HandlerOption) *Handler {
	h := &Handler{
		repo:     repo,
		auth:     auth,
		profiles: profiles,
		notifier: notifier,
		// Manage links in emails/ICS need an absolute URL. Follow the canonical
		// app origin precedence so links resolve to the mapped custom domain
		// instead of being emitted as bare "/manage/..." paths.
		publicBaseURL: strings.TrimRight(config.FirstString(
			"APP_URL",
			"PUBLIC_APP_URL",
			"APP_PUBLIC_URL",
			"APP_BASE_URL",
		), "/"),
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// writeInterviewUnavailable answers a release-gated route the same way
// internal/interview does, so a booker and a host see one story.
func writeInterviewUnavailable(w http.ResponseWriter) {
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
}

// requireInterviewEnabled refuses a route while the `interview` product is
// switched off. Never wrap featureflags.Enabled in `if h.flags != nil` — that
// inverts the fail-closed contract on exactly the handlers whose gate was
// forgotten, which is how this package ended up ungated in the first place.
func (h *Handler) requireInterviewEnabled(w http.ResponseWriter, r *http.Request) bool {
	if featureflags.Enabled(r.Context(), h.flags, featureflags.Interview) {
		return true
	}
	writeInterviewUnavailable(w)
	return false
}

// verifyLinkTargets confirms the caller owns each supplied job/application
// target. A bare jobId is as much a foreign reference as an applicationId, so
// it gets the same check. Returns (0, "") when there is nothing to reject.
func (h *Handler) verifyLinkTargets(ctx context.Context, ownerID, jobID, appID string) (int, string) {
	if jobID == "" && appID == "" {
		return 0, ""
	}
	if h.linkTargets == nil {
		return http.StatusServiceUnavailable, "link verification unavailable"
	}
	if jobID != "" {
		owns, err := h.linkTargets.OwnsJob(ctx, ownerID, jobID)
		if err != nil {
			slog.WarnContext(ctx, "calendly: job ownership check failed", "jobId", jobID, "error", err)
			return http.StatusInternalServerError, "link failed"
		}
		if !owns {
			return http.StatusForbidden, "job not found"
		}
	}
	if appID != "" {
		owns, err := h.linkTargets.OwnsApplication(ctx, ownerID, appID)
		if err != nil {
			slog.WarnContext(ctx, "calendly: application ownership check failed", "applicationId", appID, "error", err)
			return http.StatusInternalServerError, "link failed"
		}
		if !owns {
			return http.StatusForbidden, "application not found"
		}
	}
	return 0, ""
}

// Register mounts calendly routes. Everything under /api/calendly/book/ is
// public (token is the credential); all other routes self-guard on sign-in.
//
// Release policy for the `interview` flag — drain, do not lock out. Switching
// the interview product off must stop the funnel from CREATING anything new,
// while leaving every person who already has a booking able to see it and get
// out of it. This is an explicit allow-list, not a pattern: if you add a route
// here, decide which side it is on and say why.
//
// CLOSED when `interview` is off (each creates something new):
//   - POST   /api/calendly/book/{token}/reserve         new booking + mail + interview session
//   - POST   /api/calendly/manage/{t}/reschedule        books a new slot
//   - POST   /api/calendly/event-types                  new bookable link
//   - PATCH  /api/calendly/event-types/{id}             can re-enable / re-point a link,
//     EXCEPT a patch that only unpublishes or archives — see
//     adminEventPatchIsDeEscalationOnly. A kill switch that also disables the
//     host's own unpublish button is a lockout, not a drain.
//
// OPEN while `interview` is off:
//   - every GET (owner lists, public link view, slots, .ics)  reads create nothing
//   - POST   /api/calendly/manage/{t}/cancel            the drain operation itself;
//     an invitee holding a manage link must always be able to cancel, for the same
//     reason internal/notificationemail keeps unsubscribe open during an outage
//   - DELETE /api/calendly/event-types/{id}             de-escalates (kills a link)
//   - POST   /api/calendly/event-types/{id}/rotate-token  de-escalates (revokes the old link)
//   - availability rules/overrides writes               owner config; books nothing
//   - /api/calendly/connections[/{provider}[/connect|/callback|/calendars]]
//     owner config (connect, settings, disconnect); books nothing, and a
//     disconnect must stay possible during a freeze
//   - PATCH  /api/calendly/bookings/{id}                owner metadata on an existing row
//   - PATCH  /api/calendly/event-types/{id}             when the patch only disables the
//     link and/or archives — de-escalation is what a freeze is for
//
// The /api/admin/scheduling/* console is the other half of this same funnel and
// runs the same policy; its allow-list lives next to registerAdminRoutes in
// admin_api.go, where the operator-only actions it adds can be justified one by
// one. Admin availability writes close there even though the owner's stay open
// here: the owner is editing their own calendar, while an operator republishing
// someone else's week is the "publish new bookable hours" step of the funnel,
// and the host's own de-escalation path is not on that route anyway.
func (h *Handler) Register(mux httproute.Router) {
	// owner
	user := httproute.With(mux, httproute.Access(httproute.User))
	// Token routes: the booking or manage token is the credential, no session.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	user.HandleFunc("GET /api/calendly/event-types", h.handleListEventTypes)
	user.HandleFunc("POST /api/calendly/event-types", h.handleCreateEventType)
	user.HandleFunc("GET /api/calendly/event-types/{id}", h.handleGetEventType)
	user.HandleFunc("PATCH /api/calendly/event-types/{id}", h.handleUpdateEventType)
	user.HandleFunc("DELETE /api/calendly/event-types/{id}", h.handleDeleteEventType)
	user.HandleFunc("POST /api/calendly/event-types/{id}/rotate-token", h.handleRotateToken)
	user.HandleFunc("GET /api/calendly/availability", h.handleGetAvailability)
	user.HandleFunc("PUT /api/calendly/availability/rules", h.handleReplaceRules)
	user.HandleFunc("POST /api/calendly/availability/overrides", h.handleUpsertOverride)
	user.HandleFunc("DELETE /api/calendly/availability/overrides/{id}", h.handleDeleteOverride)
	user.HandleFunc("GET /api/calendly/bookings", h.handleListBookings)
	user.HandleFunc("GET /api/calendly/bookings/{id}/calendar.ics", h.handleOwnerBookingICS)
	user.HandleFunc("PATCH /api/calendly/bookings/{id}", h.handleUpdateBooking)
	user.HandleFunc("GET /api/calendly/analytics", h.handleAnalytics)
	// public (token) booking routes — no account required.
	delegated.HandleFunc("GET /api/calendly/book/{token}", h.handlePublicEventType)
	delegated.HandleFunc("GET /api/calendly/book/{token}/slots", h.handlePublicSlots)
	delegated.HandleFunc("POST /api/calendly/book/{token}/reserve", h.handlePublicReserve)
	// Manage API lives under /manage/ (not /book/manage/) — Go's ServeMux
	// rejects "/book/manage/{m}" as ambiguous with "/book/{token}/slots".
	delegated.HandleFunc("GET /api/calendly/manage/{manageToken}", h.handleManageGet)
	delegated.HandleFunc("GET /api/calendly/manage/{manageToken}/slots", h.handleManageSlots)
	delegated.HandleFunc("GET /api/calendly/manage/{manageToken}/calendar.ics", h.handleBookingICS)
	delegated.HandleFunc("POST /api/calendly/manage/{manageToken}/cancel", h.handleManageCancel)
	delegated.HandleFunc("POST /api/calendly/manage/{manageToken}/reschedule", h.handleManageReschedule)
	h.registerCalendarRoutes(mux)
	h.registerAdminRoutes(mux)
}

// owner resolves a signed-in, non-anonymous profile for calendly owner routes.
// Anonymous guests cannot create or mutate event types, availability, or bookings.
func (h *Handler) owner(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		return nil, code, msg
	}
	if p == nil || p.IsAnonymous {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return p, 0, ""
}
