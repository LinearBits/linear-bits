package calendly

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

var _ bookingLinkCapper = (*Repository)(nil)

// CreateEventTypeWithinLimit creates an event type unless the owner already
// holds limit active ones (ErrBookingLinkLimit).
func (r *Repository) CreateEventTypeWithinLimit(ctx context.Context, ownerID string, in EventTypeInput, limit int) (*EventType, error) {
	var et *EventType
	err := r.withBookingLinkSlot(ctx, ownerID, "", limit, func(tx sqlcgen.DBTX) error {
		var err error
		et, err = r.createEventType(ctx, tx, ownerID, in)
		return err
	})
	return et, err
}

// UpdateEventTypeWithinLimit applies a patch that activates event type id
// unless the owner already holds limit other active ones (ErrBookingLinkLimit).
func (r *Repository) UpdateEventTypeWithinLimit(ctx context.Context, id, ownerID string, patch EventTypePatch, limit int) (*EventType, bool, error) {
	var (
		et    *EventType
		found bool
	)
	err := r.withBookingLinkSlot(ctx, ownerID, id, limit, func(tx sqlcgen.DBTX) error {
		var err error
		et, found, err = updateEventType(ctx, tx, id, ownerID, patch)
		return err
	})
	return et, found, err
}

// withBookingLinkSlot runs write in one transaction holding the owner's
// booking-link lock, after checking that one more active link fits limit.
// activating names an event type that is not counted against itself (and
// changes nothing the cap cares about if it is already active).
func (r *Repository) withBookingLinkSlot(ctx context.Context, ownerID, activating string, limit int, write func(tx sqlcgen.DBTX) error) error {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	activatingUUID, _ := database.ResourceUUID(activating)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx,
		"select pg_advisory_xact_lock(hashtextextended('calendly_booking_links:' || $1::uuid::text, 0))",
		ownerUUID); err != nil {
		return err
	}
	var (
		active        int
		alreadyActive bool
	)
	if err := tx.QueryRow(ctx, `
select count(*)::int, coalesce(bool_or(id = $2::uuid), false)
from collab.calendly_event_types
where owner_profile_id = $1::uuid and status = 'active'`, ownerUUID, activatingUUID).Scan(&active, &alreadyActive); err != nil {
		return err
	}
	if !alreadyActive && active >= limit {
		return ErrBookingLinkLimit
	}
	if err := write(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
