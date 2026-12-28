package notifications

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

// Subscribe attaches unified inbox consumers to the in-process domain event bus
// so major events across Learn, Bookings, Support, and ERP automatically create
// idempotent in-app notifications in platform.notifications.
func (h *Handler) Subscribe(bus *domainevents.Bus) {
	if h == nil || h.store == nil || bus == nil {
		return
	}

	domainevents.Subscribe(bus, domainevents.CourseCompleted, "unified_notifications.course_completed",
		func(ctx context.Context, e domainevents.Event[domainevents.CourseCompletedPayload]) {
			if strings.TrimSpace(e.ProfileID) == "" || strings.TrimSpace(e.Payload.CourseID) == "" {
				return
			}
			_, _, err := h.store.Create(ctx, CreateInput{
				ProfileID:    e.ProfileID,
				SourceModule: "learn",
				EventType:    "course.completed",
				DedupeKey:    "course.completed:" + e.Payload.CourseID,
				Title:        "Course completed",
				Message:      fmt.Sprintf("You completed course %s. Your progress has been recorded across your profile.", e.Payload.CourseID),
				Type:         "success",
				Priority:     "normal",
				ActionURL:    "/learn/course/" + e.Payload.CourseID,
				EntityType:   "course",
				EntityID:     e.Payload.CourseID,
			})
			if err != nil {
				slog.WarnContext(ctx, "notifications: course_completed insert failed", "course_id", e.Payload.CourseID, "error", err)
			}
		})

	domainevents.Subscribe(bus, domainevents.CredentialIssued, "unified_notifications.credential_issued",
		func(ctx context.Context, e domainevents.Event[domainevents.CredentialIssuedPayload]) {
			if strings.TrimSpace(e.ProfileID) == "" || strings.TrimSpace(e.Payload.CredentialID) == "" {
				return
			}
			title := "Verifiable credential issued"
			msg := fmt.Sprintf("Your %s credential (%s) is ready and synced to linked workspaces.", e.Payload.SubjectKind, e.Payload.SubjectID)
			evType := "credential.issued"
			nType := "success"
			if e.Payload.Revoked {
				title = "Credential revoked"
				msg = fmt.Sprintf("Credential %s has been revoked.", e.Payload.CredentialID)
				evType = "credential.revoked"
				nType = "warning"
			}
			actionURL := "/credentials"
			if e.Payload.PublicSlug != "" && !e.Payload.Revoked {
				actionURL = "/c/" + e.Payload.PublicSlug
			}
			_, _, err := h.store.Create(ctx, CreateInput{
				ProfileID:    e.ProfileID,
				SourceModule: "learn",
				EventType:    evType,
				DedupeKey:    evType + ":" + e.Payload.CredentialID,
				Title:        title,
				Message:      msg,
				Type:         nType,
				Priority:     "normal",
				ActionURL:    actionURL,
				EntityType:   "credential",
				EntityID:     e.Payload.CredentialID,
			})
			if err != nil {
				slog.WarnContext(ctx, "notifications: credential_issued insert failed", "credential_id", e.Payload.CredentialID, "error", err)
			}
		})

	domainevents.Subscribe(bus, domainevents.BookingChanged, "unified_notifications.booking_changed",
		func(ctx context.Context, e domainevents.Event[domainevents.BookingChangedPayload]) {
			if strings.TrimSpace(e.ProfileID) == "" || strings.TrimSpace(e.Payload.BookingID) == "" {
				return
			}
			action := e.Payload.Action
			title := "Booking confirmed"
			nType := "info"
			switch action {
			case "canceled":
				title = "Booking canceled"
				nType = "warning"
			case "rescheduled":
				title = "Booking rescheduled"
			}
			actionURL := "/scheduling"
			if e.Payload.InterviewSessionID != "" {
				actionURL = "/interview/" + e.Payload.InterviewSessionID
			}
			_, _, err := h.store.Create(ctx, CreateInput{
				ProfileID:    e.ProfileID,
				SourceModule: "bookings",
				EventType:    "booking." + action,
				DedupeKey:    fmt.Sprintf("booking.%s:%s:%s", action, e.Payload.BookingID, e.Payload.ChangeID),
				Title:        title,
				Message:      fmt.Sprintf("Your scheduled session (%s) was %s.", e.Payload.BookingID, action),
				Type:         nType,
				Priority:     "normal",
				ActionURL:    actionURL,
				EntityType:   "booking",
				EntityID:     e.Payload.BookingID,
			})
			if err != nil {
				slog.WarnContext(ctx, "notifications: booking_changed insert failed", "booking_id", e.Payload.BookingID, "error", err)
			}
		})

	domainevents.Subscribe(bus, domainevents.TicketReplied, "unified_notifications.ticket_replied",
		func(ctx context.Context, e domainevents.Event[domainevents.TicketRepliedPayload]) {
			if strings.TrimSpace(e.ProfileID) == "" || strings.TrimSpace(e.Payload.TicketID) == "" {
				return
			}
			_, _, err := h.store.Create(ctx, CreateInput{
				ProfileID:    e.ProfileID,
				SourceModule: "support",
				EventType:    "ticket.replied",
				DedupeKey:    "ticket.replied:" + e.Payload.CommentID,
				Title:        "New reply on your support ticket",
				Message:      "A support operator responded to your ticket.",
				Type:         "info",
				Priority:     "normal",
				ActionURL:    "/feedback",
				EntityType:   "ticket",
				EntityID:     e.Payload.TicketID,
			})
			if err != nil {
				slog.WarnContext(ctx, "notifications: ticket_replied insert failed", "ticket_id", e.Payload.TicketID, "error", err)
			}
		})
}
