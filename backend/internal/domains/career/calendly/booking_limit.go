package calendly

import (
	"context"
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) interviewBoardLimit(ctx context.Context, ownerID string) (*int, error) {
	if h.engine == nil {
		return nil, nil
	}
	if h.profiles == nil {
		return nil, errors.New("calendly: board owner lookup unavailable")
	}
	p, err := h.profiles.ProfileByID(ctx, ownerID)
	if err != nil {
		return nil, err
	}
	if p == nil {
		return nil, errors.New("calendly: board owner unavailable")
	}
	allowance, _, known, err := h.engine.CountAllowance(ctx, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}, entitlementkit.MeterInterviewBoards, 0)
	if err != nil || !known || allowance.Unlimited {
		return nil, err
	}
	return &allowance.Limit, nil
}

// WithEntitlementEngine wires the booking_links usage limit (migration 300).
// Without an engine scheduling is unlimited, as it was before the meter.
func WithEntitlementEngine(e BookingAllowances) HandlerOption {
	return func(h *Handler) { h.engine = e }
}

// BookingAllowances is the slice of the commerce entitlement engine this handler meters
// against; internal/app passes the engine.
type BookingAllowances interface {
	CountAllowance(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, current int) (a entitlementkit.Allowance, allowed, known bool, err error)
	entitlementkit.UpgradePlanner
}

// ErrBookingLinkLimit means the owner already holds their booking_links
// allowance of active event types.
var ErrBookingLinkLimit = errors.New("calendly: booking link limit reached")

// allowAnotherBookingLink answers whether p may hold one more active event
// type. reactivating is the id of an archived event type being brought back
// (it is not counted against itself); empty for a create. A false ok has
// already written the response. limit is the cap the write must re-check under
// the owner's lock (see bookingLinkCapper); -1 when nothing caps it.
//
// Links over the limit after a downgrade stay live: the cap only refuses new
// ones, so an invitee holding a link never meets a dead page.
func (h *Handler) allowAnotherBookingLink(w http.ResponseWriter, r *http.Request, p *identitykit.Profile, reactivating string) (limit int, allowance entitlementkit.Allowance, ok bool) {
	if h.engine == nil {
		return -1, allowance, true
	}
	ctx := r.Context()
	list, err := h.repo.ListEventTypes(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return 0, allowance, false
	}
	active := 0
	for _, et := range list {
		if et.Status != "active" {
			continue
		}
		if et.ID == reactivating {
			// Already active: the patch changes nothing the cap cares about.
			return -1, allowance, true
		}
		active++
	}
	allowance, allowed, known, err := h.engine.CountAllowance(ctx, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}, entitlementkit.MeterBookingLinks, active)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "booking link allowance unavailable")
		return 0, allowance, false
	}
	if !allowed {
		h.writeBookingLinkLimit(w, allowance)
		return 0, allowance, false
	}
	if !known || allowance.Unlimited {
		return -1, allowance, true
	}
	return allowance.Limit, allowance, true
}

func (h *Handler) writeBookingLinkLimit(w http.ResponseWriter, allowance entitlementkit.Allowance) {
	allowance.Remaining = 0
	httputil.WriteJSON(w, http.StatusPaymentRequired,
		entitlementkit.LimitReachedBody(h.engine, allowance, entitlementkit.FlagScheduling))
}

// bookingLinkCapper runs the booking_links count and the write it admits in
// one transaction under a per-owner lock. The handler's count alone let
// parallel creates (or reactivations) each see room for one more link.
type bookingLinkCapper interface {
	CreateEventTypeWithinLimit(ctx context.Context, ownerID string, in EventTypeInput, limit int) (*EventType, error)
	UpdateEventTypeWithinLimit(ctx context.Context, id, ownerID string, patch EventTypePatch, limit int) (*EventType, bool, error)
}

var _ bookingLinkCapper = (*Repository)(nil)

func (h *Handler) createEventType(ctx context.Context, ownerID string, in EventTypeInput, limit int) (*EventType, error) {
	if capper, ok := h.repo.(bookingLinkCapper); ok && limit >= 0 {
		return capper.CreateEventTypeWithinLimit(ctx, ownerID, in, limit)
	}
	return h.repo.CreateEventType(ctx, ownerID, in)
}

func (h *Handler) updateEventType(ctx context.Context, id, ownerID string, patch EventTypePatch, limit int) (*EventType, bool, error) {
	if capper, ok := h.repo.(bookingLinkCapper); ok && limit >= 0 {
		return capper.UpdateEventTypeWithinLimit(ctx, id, ownerID, patch, limit)
	}
	return h.repo.UpdateEventType(ctx, id, ownerID, patch)
}

// CreateEventTypeWithinLimit creates an event type unless the owner already
// holds limit active ones (ErrBookingLinkLimit).
func (r *Repository) CreateEventTypeWithinLimit(ctx context.Context, ownerID string, in EventTypeInput, limit int) (*EventType, error) {
	var et *EventType
	err := r.withBookingLinkSlot(ctx, ownerID, "", limit, func(tx postgres.DBTX) error {
		var err error
		et, err = createEventType(ctx, tx, ownerID, in)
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
	err := r.withBookingLinkSlot(ctx, ownerID, id, limit, func(tx postgres.DBTX) error {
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
func (r *Repository) withBookingLinkSlot(ctx context.Context, ownerID, activating string, limit int, write func(tx postgres.DBTX) error) error {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	activatingUUID, _ := database.ResourceUUID(activating)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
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
from crm_ops.calendly_event_types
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
