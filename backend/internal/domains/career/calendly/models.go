package calendly

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// EventType is a shareable booking link with its own duration, buffers, and
// timezone. The owner's weekly availability schedule is shared across all of
// their event types.
type EventType struct {
	ID              string    `json:"id"`
	OwnerProfileID  string    `json:"ownerProfileId"`
	PublicToken     string    `json:"publicToken"`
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
	JobID           string    `json:"jobId"`
	ApplicationID   string    `json:"applicationId"`
	JobTitle        string    `json:"jobTitle"`
	JobCompany      string    `json:"jobCompany"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

// PublicEventType is the sanitized projection served to unauthenticated bookers.
type PublicEventType struct {
	Title           string `json:"title"`
	Description     string `json:"description"`
	DurationMinutes int    `json:"durationMinutes"`
	Timezone        string `json:"timezone"`
	Location        string `json:"location"`
	Color           string `json:"color"`
	Kind            string `json:"kind"`
	OwnerName       string `json:"ownerName"`
}

// AvailabilityRule is one weekly recurring window (local minutes past midnight).
type AvailabilityRule struct {
	ID          string `json:"id"`
	DayOfWeek   int    `json:"dayOfWeek"`
	StartMinute int    `json:"startMinute"`
	EndMinute   int    `json:"endMinute"`
}

// Override is a date-specific availability replacement or block.
type Override struct {
	ID          string `json:"id"`
	OnDate      string `json:"onDate"`
	Available   bool   `json:"available"`
	StartMinute *int   `json:"startMinute"`
	EndMinute   *int   `json:"endMinute"`
}

// Availability bundles an owner's weekly rules and date overrides.
type Availability struct {
	Rules     []AvailabilityRule `json:"rules"`
	Overrides []Override         `json:"overrides"`
}

// Booking is an invitee reservation against an event type.
type Booking struct {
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
	ManageToken        string    `json:"manageToken"`
	JobID              string    `json:"jobId"`
	ApplicationID      string    `json:"applicationId"`
	InterviewSessionID string    `json:"interviewSessionId"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
	SlotSetAt          time.Time `json:"-"`
}

// Slot is a bookable interval in UTC.
type Slot struct {
	StartUTC      time.Time     `json:"startUtc"`
	EndUTC        time.Time     `json:"endUtc"`
	BufferBefore  time.Duration `json:"-"`
	BufferAfter   time.Duration `json:"-"`
	HasOwnBuffers bool          `json:"-"`
}

// EventTypeInput carries the create payload for a new event type.
type EventTypeInput struct {
	Title           string
	Description     string
	DurationMinutes int
	BufferBeforeMin int
	BufferAfterMin  int
	MinNoticeMin    int
	MaxAdvanceDays  int
	Timezone        string
	Location        string
	Color           string
	Kind            string
	JobID           string
	ApplicationID   string
	JobTitle        string
	JobCompany      string
}

// EventTypePatch carries partial-update fields; nil means "leave unchanged".
type EventTypePatch struct {
	Title           *string
	Description     *string
	DurationMinutes *int
	BufferBeforeMin *int
	BufferAfterMin  *int
	MinNoticeMin    *int
	MaxAdvanceDays  *int
	Timezone        *string
	Location        *string
	Color           *string
	Kind            *string
	LinkEnabled     *bool
	Status          *string
}

// IsEmpty reports whether the patch has no fields set.
func (p EventTypePatch) IsEmpty() bool {
	return p.Title == nil && p.Description == nil && p.DurationMinutes == nil &&
		p.BufferBeforeMin == nil && p.BufferAfterMin == nil && p.MinNoticeMin == nil &&
		p.MaxAdvanceDays == nil && p.Timezone == nil && p.Location == nil &&
		p.Color == nil && p.Kind == nil && p.LinkEnabled == nil && p.Status == nil
}

// applyTo overlays the patch's content fields onto a create input. LinkEnabled
// and Status are not part of EventTypeInput and stay with the caller.
func (p EventTypePatch) applyTo(in EventTypeInput) EventTypeInput {
	setStr := func(dst *string, v *string) {
		if v != nil {
			*dst = *v
		}
	}
	setInt := func(dst *int, v *int) {
		if v != nil {
			*dst = *v
		}
	}
	setStr(&in.Title, p.Title)
	setStr(&in.Description, p.Description)
	setInt(&in.DurationMinutes, p.DurationMinutes)
	setInt(&in.BufferBeforeMin, p.BufferBeforeMin)
	setInt(&in.BufferAfterMin, p.BufferAfterMin)
	setInt(&in.MinNoticeMin, p.MinNoticeMin)
	setInt(&in.MaxAdvanceDays, p.MaxAdvanceDays)
	setStr(&in.Timezone, p.Timezone)
	setStr(&in.Location, p.Location)
	setStr(&in.Color, p.Color)
	setStr(&in.Kind, p.Kind)
	return in
}

// RuleInput is one weekly availability window in a replace-all set.
type RuleInput struct {
	DayOfWeek   int
	StartMinute int
	EndMinute   int
}

// OverrideInput is a date-specific override upsert.
type OverrideInput struct {
	OnDate      string
	Available   bool
	StartMinute *int
	EndMinute   *int
}

// BookingInput carries a reserve payload. StartsAt/EndsAt are the stored
// interval; GuardStart/GuardEnd are buffer-expanded for conflict detection.
// JobID/ApplicationID are inherited from the event type so bookings link back
// to the Hub.
type BookingInput struct {
	EventTypeID     string
	OwnerID         string
	BookerID        string
	StartsAt        time.Time
	EndsAt          time.Time
	GuardStart      time.Time
	GuardEnd        time.Time
	InviteeName     string
	InviteeEmail    string
	InviteePhone    string
	InviteeNotes    string
	InviteeTimezone string
	JobID           string
	ApplicationID   string
}

// optInt maps a nullable pgtype.Int4 to *int (nil when absent).
func optInt(v pgtype.Int4) *int {
	if !v.Valid {
		return nil
	}
	i := int(v.Int32)
	return &i
}

func mapEventTypeFields(
	id string, owner pgtype.UUID, token string, linkEnabled bool,
	status, title, description string,
	duration, bufBefore, bufAfter, minNotice, maxAdvance int32,
	timezone, location, color, kind, jobID, applicationID, jobTitle, jobCompany string,
	createdAt, updatedAt pgtype.Timestamptz,
) EventType {
	return EventType{
		ID:              id,
		OwnerProfileID:  database.PgUUIDString(owner),
		PublicToken:     token,
		LinkEnabled:     linkEnabled,
		Status:          status,
		Title:           title,
		Description:     description,
		DurationMinutes: int(duration),
		BufferBeforeMin: int(bufBefore),
		BufferAfterMin:  int(bufAfter),
		MinNoticeMin:    int(minNotice),
		MaxAdvanceDays:  int(maxAdvance),
		Timezone:        timezone,
		Location:        location,
		Color:           color,
		Kind:            kind,
		JobID:           jobID,
		ApplicationID:   applicationID,
		JobTitle:        jobTitle,
		JobCompany:      jobCompany,
		CreatedAt:       database.PgTimestamptzTime(createdAt),
		UpdatedAt:       database.PgTimestamptzTime(updatedAt),
	}
}

func etFromCreate(r postgres.CreateCalendlyEventTypeRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func etFromGet(r postgres.GetCalendlyEventTypeRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func etFromGetByID(r postgres.GetCalendlyEventTypeByIDRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func etFromGetByToken(r postgres.GetCalendlyEventTypeByTokenRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func etFromUpdate(r postgres.UpdateCalendlyEventTypeRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func etFromRotate(r postgres.RotateCalendlyEventTypeTokenRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func etFromList(r postgres.ListCalendlyEventTypesRow) EventType {
	return mapEventTypeFields(r.ID, r.OwnerProfileID, r.PublicToken, r.LinkEnabled, r.Status, r.Title, r.Description, r.DurationMinutes, r.BufferBeforeMin, r.BufferAfterMin, r.MinNoticeMin, r.MaxAdvanceDays, r.Timezone, r.Location, r.Color, r.Kind, r.JobID, r.ApplicationID, r.JobTitle, r.JobCompany, r.CreatedAt, r.UpdatedAt)
}

func mapBookingFields(
	id, eventTypeID string, owner, booker pgtype.UUID,
	startsAt, endsAt pgtype.Timestamptz,
	name, email, phone, notes, tz, status, manageToken string,
	jobID, applicationID, interviewSessionID string,
	createdAt, updatedAt pgtype.Timestamptz,
) Booking {
	return Booking{
		ID:                 id,
		EventTypeID:        eventTypeID,
		OwnerProfileID:     database.PgUUIDString(owner),
		BookerProfileID:    database.PgUUIDString(booker),
		StartsAt:           database.PgTimestamptzTime(startsAt),
		EndsAt:             database.PgTimestamptzTime(endsAt),
		InviteeName:        name,
		InviteeEmail:       email,
		InviteePhone:       phone,
		InviteeNotes:       notes,
		InviteeTimezone:    tz,
		Status:             status,
		ManageToken:        manageToken,
		JobID:              jobID,
		ApplicationID:      applicationID,
		InterviewSessionID: interviewSessionID,
		CreatedAt:          database.PgTimestamptzTime(createdAt),
		UpdatedAt:          database.PgTimestamptzTime(updatedAt),
	}
}

func bkFromCreate(r postgres.CreateCalendlyBookingRow) Booking {
	return mapBookingFields(r.ID, r.EventTypeID, r.OwnerProfileID, r.BookerProfileID, r.StartsAt, r.EndsAt, r.InviteeName, r.InviteeEmail, r.InviteePhone, r.InviteeNotes, r.InviteeTimezone, r.Status, r.ManageToken, r.JobID, r.ApplicationID, r.InterviewSessionID, r.CreatedAt, r.UpdatedAt)
}

func bkFromGet(r postgres.GetCalendlyBookingRow) Booking {
	return mapBookingFields(r.ID, r.EventTypeID, r.OwnerProfileID, r.BookerProfileID, r.StartsAt, r.EndsAt, r.InviteeName, r.InviteeEmail, r.InviteePhone, r.InviteeNotes, r.InviteeTimezone, r.Status, r.ManageToken, r.JobID, r.ApplicationID, r.InterviewSessionID, r.CreatedAt, r.UpdatedAt)
}

func bkFromGetByToken(r postgres.GetCalendlyBookingByTokenRow) Booking {
	return mapBookingFields(r.ID, r.EventTypeID, r.OwnerProfileID, r.BookerProfileID, r.StartsAt, r.EndsAt, r.InviteeName, r.InviteeEmail, r.InviteePhone, r.InviteeNotes, r.InviteeTimezone, r.Status, r.ManageToken, r.JobID, r.ApplicationID, r.InterviewSessionID, r.CreatedAt, r.UpdatedAt)
}

func bkFromReschedule(r postgres.RescheduleCalendlyBookingByTokenRow) Booking {
	return mapBookingFields(r.ID, r.EventTypeID, r.OwnerProfileID, r.BookerProfileID, r.StartsAt, r.EndsAt, r.InviteeName, r.InviteeEmail, r.InviteePhone, r.InviteeNotes, r.InviteeTimezone, r.Status, r.ManageToken, r.JobID, r.ApplicationID, r.InterviewSessionID, r.CreatedAt, r.UpdatedAt)
}

func bkFromList(r postgres.ListCalendlyBookingsForOwnerRow) Booking {
	return mapBookingFields(r.ID, r.EventTypeID, r.OwnerProfileID, r.BookerProfileID, r.StartsAt, r.EndsAt, r.InviteeName, r.InviteeEmail, r.InviteePhone, r.InviteeNotes, r.InviteeTimezone, r.Status, r.ManageToken, r.JobID, r.ApplicationID, r.InterviewSessionID, r.CreatedAt, r.UpdatedAt)
}

func bkFromUpcoming(r postgres.ListCalendlyUpcomingBookingsRow) Booking {
	return mapBookingFields(r.ID, r.EventTypeID, r.OwnerProfileID, r.BookerProfileID, r.StartsAt, r.EndsAt, r.InviteeName, r.InviteeEmail, r.InviteePhone, r.InviteeNotes, r.InviteeTimezone, r.Status, r.ManageToken, r.JobID, r.ApplicationID, r.InterviewSessionID, r.CreatedAt, r.UpdatedAt)
}

// Stats is the owner-scoped booking analytics summary.
type Stats struct {
	Total     int `json:"total"`
	Confirmed int `json:"confirmed"`
	Canceled  int `json:"canceled"`
	Completed int `json:"completed"`
	NoShow    int `json:"noShow"`
	Upcoming  int `json:"upcoming"`
	Last30    int `json:"last30"`
}

// DayCount is one point on the bookings-per-day trend.
type DayCount struct {
	Day   string `json:"day"`
	Count int    `json:"count"`
}

// Analytics bundles the summary and the daily trend for the owner dashboard.
type Analytics struct {
	Stats Stats      `json:"stats"`
	Daily []DayCount `json:"daily"`
}
