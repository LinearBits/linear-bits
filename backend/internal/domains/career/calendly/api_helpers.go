package calendly

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

func (h *Handler) availabilityFor(ctx context.Context, ownerID string) ([]AvailabilityRule, []Override, error) {
	rules, err := h.repo.RulesForOwner(ctx, ownerID)
	if err != nil {
		return nil, nil, err
	}
	overrides, err := h.repo.OverridesForOwner(ctx, ownerID)
	if err != nil {
		return nil, nil, err
	}
	return rules, overrides, nil
}

// computeSlots derives free slots for an event type over a date window. When
// excludeBooking is set (reschedule), that booking is removed from conflicts.
// truncated reports that the window holds more than one response carries; see
// slotsResponse.
func (h *Handler) computeSlots(ctx context.Context, et *EventType, fromStr, toStr string, excludeBooking *Booking) (slots []Slot, truncated bool, err error) {
	now := time.Now().UTC()
	fromT := truncateDayUTC(now)
	if t, err := time.Parse("2006-01-02", fromStr); err == nil {
		fromT = t.UTC()
	}
	toT := fromT.Add(14 * 24 * time.Hour)
	if t, err := time.Parse("2006-01-02", toStr); err == nil {
		toT = t.UTC().Add(24 * time.Hour)
	}
	maxSpan := time.Duration(et.MaxAdvanceDays) * 24 * time.Hour
	if toT.Sub(fromT) > maxSpan {
		toT = fromT.Add(maxSpan)
	}
	if !toT.After(fromT) {
		return []Slot{}, false, nil
	}
	// from/to are the invitee's calendar dates (the booking page sends its local
	// today), and the invitee's zone is unknown here. Read as UTC midnights,
	// "today" east of UTC started hours late and hid that morning's slots, so
	// cover the dates in every zone from UTC+14 to UTC-12. Starts already past
	// are still cut by the min-notice bound.
	fromT = fromT.Add(-14 * time.Hour)
	toT = toT.Add(12 * time.Hour)
	slots, truncated, err = h.freeSlotsBetween(ctx, et, fromT, toT, now, excludeBooking)
	if err != nil {
		return nil, false, err
	}
	if excludeBooking != nil {
		for i, slot := range slots {
			if slot.StartUTC.Equal(excludeBooking.StartsAt) {
				slots = append(slots[:i], slots[i+1:]...)
				break
			}
		}
	}
	return slots, truncated, nil
}

// freeSlotsBetween is the event type's bookable slots within [from, to), after
// the owner's rules, overrides, bookings and connected Google calendars.
func (h *Handler) freeSlotsBetween(ctx context.Context, et *EventType, from, to, now time.Time, excludeBooking *Booking) ([]Slot, bool, error) {
	rules, overrides, err := h.availabilityFor(ctx, et.OwnerProfileID)
	if err != nil {
		return nil, false, err
	}
	booked, err := h.busyBetween(ctx, et.OwnerProfileID, from.Add(-24*time.Hour-bufferPad(et)), to.Add(24*time.Hour+bufferPad(et)), excludeBooking, false)
	if err != nil {
		return nil, false, err
	}
	slots, truncated := computeFreeSlots(*et, rules, overrides, booked, from, to, now)
	return slots, truncated, nil
}

// slotsResponse is the body of both public slot reads. A window with more open
// times than one response carries (a year of 15-minute slots) stops at the cap
// with hasMore set and nextFrom, the date to ask from next. That window
// overlaps this one, so a client merges the two by startUtc. Clients that
// ignore both fields still get the first window, as before.
func slotsResponse(slots []Slot, truncated bool, timezone string) map[string]any {
	body := map[string]any{"slots": slots, "timezone": timezone}
	if truncated && len(slots) > 0 {
		body["hasMore"] = true
		body["nextFrom"] = slots[len(slots)-1].StartUTC.UTC().Format("2006-01-02")
	}
	return body
}

func (h *Handler) publicProjection(ctx context.Context, et *EventType, revealLocation bool) PublicEventType {
	location := publicLocationLabel(et.Location)
	if revealLocation {
		location = et.Location
	}
	return PublicEventType{
		Title:           et.Title,
		Description:     et.Description,
		DurationMinutes: et.DurationMinutes,
		Timezone:        et.Timezone,
		Location:        location,
		Color:           et.Color,
		Kind:            et.Kind,
		OwnerName:       h.ownerName(ctx, et.OwnerProfileID),
	}
}

// publicLocationLabel keeps a private conference URL out of an unauthenticated
// event preview while still telling the invitee how the meeting will happen.
func publicLocationLabel(raw string) string {
	location := strings.TrimSpace(raw)
	if strings.HasPrefix(strings.ToLower(location), "tel:") || looksLikePhoneLocation(location) {
		return "Phone call"
	}
	parsed, ok := publicLocationURL(location)
	if !ok {
		if location == "" {
			return "Location shared after booking"
		}
		return "In person"
	}
	host := strings.TrimSuffix(strings.ToLower(parsed.Hostname()), ".")
	switch {
	case hostMatchesDomain(host, "zoom.us"):
		return "Zoom"
	case hostMatchesDomain(host, "meet.google.com"):
		return "Google Meet"
	case hostMatchesDomain(host, "teams.microsoft.com") || hostMatchesDomain(host, "teams.live.com"):
		return "Microsoft Teams"
	default:
		return "Online meeting"
	}
}

func looksLikePhoneLocation(location string) bool {
	digits := 0
	for _, char := range location {
		switch {
		case char >= '0' && char <= '9':
			digits++
		case char == '+' || char == '-' || char == '(' || char == ')' || char == '.' || char == ' ':
		default:
			return false
		}
	}
	return digits >= 7
}

func publicLocationURL(location string) (*url.URL, bool) {
	if location == "" || strings.ContainsAny(location, " \t\r\n") {
		return nil, false
	}
	candidate := location
	switch {
	case strings.HasPrefix(candidate, "//"):
		candidate = "https:" + candidate
	case !strings.Contains(candidate, "://"):
		candidate = "https://" + candidate
	}
	parsed, err := url.Parse(candidate)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Hostname() == "" {
		return nil, false
	}
	host := strings.TrimSuffix(parsed.Hostname(), ".")
	if !strings.Contains(host, ".") {
		return nil, false
	}
	return parsed, true
}

func hostMatchesDomain(host, domain string) bool {
	return host == domain || strings.HasSuffix(host, "."+domain)
}

func (h *Handler) ownerName(ctx context.Context, ownerID string) string {
	if ownerID == "" || h.profiles == nil {
		return ""
	}
	if p, err := h.profiles.ProfileByID(ctx, ownerID); err == nil && p != nil {
		return p.DisplayName
	}
	return ""
}

func (h *Handler) ownerEmail(ctx context.Context, ownerID string) string {
	if ownerID == "" || h.profiles == nil {
		return ""
	}
	if p, err := h.profiles.ProfileByID(ctx, ownerID); err == nil && p != nil {
		return p.Email
	}
	return ""
}

func (h *Handler) manageURL(token string) string {
	// Must match the frontend route (/manage/{token}) and the API's manage path.
	if h.publicBaseURL == "" {
		return "/manage/" + token
	}
	return h.publicBaseURL + "/manage/" + token
}

// bookable reports whether an event type can take bookings: live, and still
// owned (a hard-deleted owner leaves owner_profile_id null).
func bookable(et *EventType) bool {
	return et != nil && et.LinkEnabled && et.Status == "active" && et.OwnerProfileID != ""
}

func (h *Handler) ownerActive(ctx context.Context, ownerProfileID string) bool {
	if ownerProfileID == "" {
		return false
	}
	if h.profiles == nil {
		return true
	}
	owner, err := h.profiles.ProfileByID(ctx, ownerProfileID)
	if err != nil {
		return true
	}
	return owner != nil && !owner.IsSuspended()
}

// publicBookable is bookable plus an owner who may still be booked: a
// suspended account (which includes one pending closure) stops taking
// bookings and sending platform mail. A failed lookup does not close the link.
func (h *Handler) publicBookable(ctx context.Context, et *EventType) bool {
	return bookable(et) && h.ownerActive(ctx, et.OwnerProfileID)
}

// writeBookingNotConfirmed answers a change to a booking that still exists but
// is no longer confirmed; a 404 would tell the invitee it had vanished.
func writeBookingNotConfirmed(w http.ResponseWriter, status string) {
	msg := "booking has already ended"
	if status == "canceled" {
		msg = "booking is already canceled"
	}
	httputil.WriteProblem(w, nil, httputil.Problem{
		Status: http.StatusConflict,
		Code:   "booking_not_confirmed",
		Detail: msg,
		Fields: map[string]any{"status": status},
	})
}

func bookingHasEnded(booking *Booking, now time.Time) bool {
	if booking == nil {
		return false
	}
	end := booking.EndsAt
	if end.IsZero() {
		end = booking.StartsAt
	}
	return !end.After(now)
}

func bookingCanReschedule(booking *Booking, eventType *EventType, now time.Time) bool {
	return booking != nil && booking.Status == "confirmed" && !bookingHasEnded(booking, now) &&
		bookable(eventType)
}

// bufferPad is the spacing enforced on each side of a slot for the SQL overlap
// guard, matching the buffer-aware in-memory availability check (which expands
// both the candidate and each existing booking by the buffers). Every
// ConfirmedBookingsInRange fetch widens its window by it too: buffers can run
// to a day each side, past the fixed 24h margin.
func bufferPad(et *EventType) time.Duration {
	return time.Duration(et.BufferBeforeMin+et.BufferAfterMin) * time.Minute
}

func excludeInterval(slots []Slot, start, end time.Time) []Slot {
	out := make([]Slot, 0, len(slots))
	for _, s := range slots {
		if s.StartUTC.Equal(start) && s.EndUTC.Equal(end) {
			continue
		}
		out = append(out, s)
	}
	return out
}

func decodeBody(r *http.Request, v any) error {
	if err := json.NewDecoder(r.Body).Decode(v); err != nil && !errors.Is(err, io.EOF) {
		return err
	}
	return nil
}

func clampStr(s string, max int) string {
	s = strings.ToValidUTF8(s, "")
	s = strings.ReplaceAll(s, "\x00", "")
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) > max {
		s = string([]rune(s)[:max])
	}
	return s
}

func titleOr(s, def string, max int) string {
	s = clampStr(s, max)
	if s == "" {
		return def
	}
	return s
}

func clampIntPtr(p *int, lo, hi int) *int {
	if p == nil {
		return nil
	}
	v := min(max(*p, lo), hi)
	return &v
}

func intOr(p *int, def int) int {
	if p == nil {
		return def
	}
	return *p
}

// sanitizeKind coerces an event-type kind to a known value (default 'meeting').
func sanitizeKind(kind string) string {
	if strings.TrimSpace(kind) == "interview" {
		return "interview"
	}
	return "meeting"
}

// validTimezone reports whether tz names a zone the server can load.
// time.LoadLocation also accepts "" and "Local" (the server's own zone), which
// neither the booking page's Intl.DateTimeFormat nor Postgres understand.
func validTimezone(tz string) bool {
	if tz == "" || tz == "Local" || len(tz) > 64 {
		return false
	}
	_, err := time.LoadLocation(tz)
	return err == nil
}

func sanitizeTimezone(tz string) string {
	tz = strings.TrimSpace(tz)
	if !validTimezone(tz) {
		return "UTC"
	}
	return tz
}

// ownerTimezone validates an event type's own zone. Blank still means UTC, but
// an unknown name is refused: coercing it would silently move every slot.
func ownerTimezone(tz string) (string, bool) {
	tz = strings.TrimSpace(tz)
	if tz == "" {
		return "UTC", true
	}
	return tz, validTimezone(tz)
}

// eventColorPattern is the accent an event type may carry: a hex colour or a
// bare palette token. The public booking page renders it, so nothing that can
// break out of a CSS value is stored.
var eventColorPattern = regexp.MustCompile(`^(#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|[a-z][a-z0-9-]{0,31})$`)

func sanitizeColor(color string) (string, bool) {
	color = strings.TrimSpace(color)
	if color == "" || eventColorPattern.MatchString(color) {
		return color, true
	}
	return "", false
}

func truncateDayUTC(t time.Time) time.Time {
	y, m, d := t.UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}
