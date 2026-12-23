package calendly

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

var (
	errProfilePortUnavailable         = errors.New("calendly: profile port is not configured")
	errPhoneVerifierUnavailable       = errors.New("calendly: phone verifier is not configured")
	errBookingSessionEnderUnavailable = errors.New("calendly: booking session ender is not configured")
)

// ProfilePort provides single-owner public.profiles lookups for calendly.
// Every method accepts database.DBTX so reads execute inside the caller's tx.
type ProfilePort interface {
	ProfileExists(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error)
	ProfileContactsByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]billingkit.ProfileContact, error)
	SearchProfileIDs(ctx context.Context, q database.DBTX, escapedQuery string) ([]string, error)
	PersonalTenantScope(ctx context.Context, q database.DBTX, uid pgtype.UUID) (tenantID pgtype.UUID, companyID string, err error)
}

// PhoneVerifier reports whether profileID verified phoneE164 via OTP auth.
type PhoneVerifier func(ctx context.Context, q database.DBTX, profileID, phoneE164 string) (bool, error)

// EndedSessionRef identifies an interview session ended by a booking cancel.
type EndedSessionRef struct {
	ID       string
	RoomCode string
}

// BookingSessionEnder ends interview sessions linked to bookingID inside q.
type BookingSessionEnder func(ctx context.Context, q database.DBTX, bookingID, linkedSessionID string) ([]EndedSessionRef, error)

// WithProfilePort wires the identity/profile port for public.profiles access.
func WithProfilePort(p ProfilePort) RepositoryOption {
	return func(r *Repository) { r.profiles = p }
}

// WithPhoneVerifier wires the identity/auth phone verification check.
func WithPhoneVerifier(fn PhoneVerifier) RepositoryOption {
	return func(r *Repository) { r.phoneVerifier = fn }
}

// WithBookingSessionEnder wires interview's atomic session-ending port.
func WithBookingSessionEnder(fn BookingSessionEnder) RepositoryOption {
	return func(r *Repository) { r.bookingSessionEnder = fn }
}

func (r *Repository) profileExists(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error) {
	if r == nil || r.profiles == nil {
		return false, errProfilePortUnavailable
	}
	return r.profiles.ProfileExists(ctx, q, uid)
}

func (r *Repository) tenantScope(ctx context.Context, q database.DBTX, uid pgtype.UUID) (pgtype.UUID, string, error) {
	if r == nil || r.profiles == nil {
		return pgtype.UUID{}, "", errProfilePortUnavailable
	}
	return r.profiles.PersonalTenantScope(ctx, q, uid)
}

func (r *Repository) tenantID(ctx context.Context, q database.DBTX, uid pgtype.UUID) (pgtype.UUID, error) {
	tenantID, _, err := r.tenantScope(ctx, q, uid)
	return tenantID, err
}

func (r *Repository) searchProfileIDs(ctx context.Context, q database.DBTX, escapedQuery string) ([]string, error) {
	if r == nil || r.profiles == nil {
		return nil, errProfilePortUnavailable
	}
	return r.profiles.SearchProfileIDs(ctx, q, escapedQuery)
}

func (r *Repository) hydrateAdminBookings(ctx context.Context, q database.DBTX, items []AdminBooking) error {
	if len(items) == 0 {
		return nil
	}
	if r == nil || r.profiles == nil {
		return errProfilePortUnavailable
	}
	ids := make([]string, 0, len(items))
	seen := make(map[string]bool, len(items))
	for _, b := range items {
		if b.OwnerProfileID != "" && !seen[b.OwnerProfileID] {
			seen[b.OwnerProfileID] = true
			ids = append(ids, b.OwnerProfileID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	contacts, err := r.profiles.ProfileContactsByIDs(ctx, q, ids)
	if err != nil {
		return err
	}
	for i := range items {
		if c, ok := contacts[items[i].OwnerProfileID]; ok {
			items[i].OwnerName = c.DisplayName
			items[i].OwnerEmail = c.Email
		}
	}
	return nil
}

func (r *Repository) hydrateAdminEventTypes(ctx context.Context, q database.DBTX, items []AdminEventType) error {
	if len(items) == 0 {
		return nil
	}
	if r == nil || r.profiles == nil {
		return errProfilePortUnavailable
	}
	ids := make([]string, 0, len(items))
	seen := make(map[string]bool, len(items))
	for _, et := range items {
		if et.OwnerProfileID != "" && !seen[et.OwnerProfileID] {
			seen[et.OwnerProfileID] = true
			ids = append(ids, et.OwnerProfileID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	contacts, err := r.profiles.ProfileContactsByIDs(ctx, q, ids)
	if err != nil {
		return err
	}
	for i := range items {
		if c, ok := contacts[items[i].OwnerProfileID]; ok {
			items[i].OwnerName = c.DisplayName
			items[i].OwnerEmail = c.Email
		}
	}
	return nil
}

// ListConfirmedBookingSessionIDs returns interview session IDs bound to
// confirmed appointments whose appointment_end >= minEnd.
func ListConfirmedBookingSessionIDs(ctx context.Context, q database.DBTX, minEnd time.Time) ([]string, error) {
	rows, err := q.Query(ctx, `
select distinct interview_session_id::text
from crm_ops.appointments
where status = 'confirmed'
  and appointment_end >= $1
  and interview_session_id is not null`, minEnd)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}
