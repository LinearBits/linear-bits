package app

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// schedulingTools are the member's bookings and open booking times.
func (h platformMCP) schedulingTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var tools []mcp.Tool
	add := func(scope, name, title, description string, hints mcp.Hints, input mcp.Schema, run func(context.Context, map[string]any) (any, error)) {
		tools = append(tools, mcp.Tool{
			Scope: scope, Name: name, Title: title, Description: description,
			InputSchema: input, Annotations: hints, Run: run,
		})
	}
	if h.calendly != nil && on(featureflags.Interview) {
		add(workspaceRead, "list_bookings", "List interview bookings",
			"List your scheduled coaching and interview bookings.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"limit": mcp.Integer(1, 25)}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.calendly.ListBookings(ctx, p.ID)
				if err != nil {
					return nil, err
				}
				lim := mcpLimit(args)
				if len(rows) > lim {
					rows = rows[:lim]
				}
				bookings := make([]mcpBooking, 0, len(rows))
				for _, b := range rows {
					bookings = append(bookings, newMCPBooking(b))
				}
				return map[string]any{"bookings": bookings}, nil
			})
	}

	if h.openTimes != nil && on(featureflags.Interview) {
		add(workspaceRead, "get_availability", "Find my open booking times",
			"Use this when someone asks when you are free or wants times to offer for a meeting. Returns the open start times on one of your booking links, after your weekly hours, existing bookings and connected Google Calendar, plus the link to share. Does not book anything. With several booking links and no eventTypeId, it lists them to choose from.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{
				"eventTypeId": mcp.Text("Booking link ID from an earlier get_availability call. Not needed with a single link.", 36),
				"from":        mcp.Text("First date, YYYY-MM-DD. Defaults to today.", 10),
				"to":          mcp.Text("Last date, YYYY-MM-DD, at most 31 days including the first. Defaults to 7 days.", 10),
				"timezone":    mcp.Text("IANA time zone for dates and times, such as America/New_York. Defaults to the booking link's zone.", 64),
			}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				open, err := h.openTimes.OpenTimes(ctx, p.ID, calendly.OpenTimesQuery{
					EventTypeID: mcpStringArg(args, "eventTypeId"),
					From:        mcpStringArg(args, "from"),
					To:          mcpStringArg(args, "to"),
					Timezone:    mcpStringArg(args, "timezone"),
				})
				switch {
				case errors.Is(err, calendly.ErrNoBookableEventType):
					return nil, mcp.UserError("You have no live booking link. Create or turn one on at " + h.absURL("/interviews/scheduling") + ".")
				case errors.Is(err, calendly.ErrEventTypeNotFound):
					return nil, mcp.UserError("That booking link is not live. Call get_availability without eventTypeId to list the live ones.")
				case errors.Is(err, calendly.ErrOpenTimesDate):
					return nil, mcp.UserError("Use YYYY-MM-DD dates.")
				case errors.Is(err, calendly.ErrOpenTimesRange):
					return nil, mcp.UserError("The last date must be on or after the first and at most 31 days in total.")
				case errors.Is(err, calendly.ErrOpenTimesTimezone):
					return nil, mcp.UserError("Use an IANA time zone, such as America/New_York.")
				case err != nil:
					return nil, err
				}
				if open.EventType == nil {
					links := make([]mcpBookingLink, 0, len(open.Choices))
					for _, et := range open.Choices {
						links = append(links, h.bookingLink(et))
					}
					return struct {
						ChooseFrom []mcpBookingLink `json:"chooseFrom"`
					}{links}, nil
				}
				return mcpOpenTimes{
					BookingLink: h.bookingLink(*open.EventType),
					Timezone:    open.Timezone,
					From:        open.From,
					To:          open.To,
					Days:        open.Days,
					NextFrom:    open.NextFrom,
				}, nil
			})
	}

	return tools
}

// mcpBooking lists what an assistant may see of a booking. It leaves out the
// manage token, which cancels or reschedules the booking without a sign-in.
type mcpBooking struct {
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

func newMCPBooking(b calendly.Booking) mcpBooking {
	return mcpBooking{
		ID: b.ID, EventTypeID: b.EventTypeID, OwnerProfileID: b.OwnerProfileID, BookerProfileID: b.BookerProfileID,
		StartsAt: b.StartsAt, EndsAt: b.EndsAt,
		InviteeName: b.InviteeName, InviteeEmail: b.InviteeEmail, InviteePhone: b.InviteePhone,
		InviteeNotes: b.InviteeNotes, InviteeTimezone: b.InviteeTimezone,
		Status: b.Status, JobID: b.JobID, ApplicationID: b.ApplicationID, InterviewSessionID: b.InterviewSessionID,
		CreatedAt: b.CreatedAt, UpdatedAt: b.UpdatedAt,
	}
}

type mcpBookingLink struct {
	EventTypeID      string `json:"eventTypeId"`
	Title            string `json:"title"`
	DurationMinutes  int    `json:"durationMinutes"`
	MinNoticeMinutes int    `json:"minNoticeMinutes"`
	MaxAdvanceDays   int    `json:"maxAdvanceDays"`
	URL              string `json:"url"`
}

type mcpOpenTimes struct {
	BookingLink mcpBookingLink     `json:"bookingLink"`
	Timezone    string             `json:"timezone"`
	From        string             `json:"from"`
	To          string             `json:"to"`
	Days        []calendly.OpenDay `json:"days"`
	NextFrom    string             `json:"nextFrom,omitempty"`
}

func (h platformMCP) bookingLink(et calendly.EventType) mcpBookingLink {
	return mcpBookingLink{
		EventTypeID:      et.ID,
		Title:            et.Title,
		DurationMinutes:  et.DurationMinutes,
		MinNoticeMinutes: et.MinNoticeMin,
		MaxAdvanceDays:   et.MaxAdvanceDays,
		URL:              h.absURL("/book/" + et.PublicToken),
	}
}
