package calendly

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly/sqlcgen"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ErrSlotTaken means the requested time overlaps an existing confirmed booking.
var ErrSlotTaken = errors.New("calendly: slot no longer available")

// ErrBoardLimitReached mirrors interview.ErrBoardLimitReached so calendly stays
// decoupled from the interview domain package.
var ErrBoardLimitReached = errors.New("calendly: interview board limit reached")

// BoardProvisioner reserves a live interview board inside the booking transaction.
type BoardProvisioner func(ctx context.Context, tx pgx.Tx, bookingID, ownerID, title string, limit int) (string, error)

// InterviewEndedHook notifies the realtime layer after a booking cancellation ends an interview session.
type InterviewEndedHook func(ctx context.Context, sessionID, roomCode string)

// Repository is the Postgres-backed data layer for the calendly domain.
type Repository struct {
	db                  *database.DB
	q                   *sqlcgen.Queries
	boardProvisioner    BoardProvisioner
	interviewEndedHook  InterviewEndedHook
	profiles            ProfilePort
	phoneVerifier       PhoneVerifier
	bookingSessionEnder BookingSessionEnder
}

// RepositoryOption configures optional dependencies on a calendly repository.
type RepositoryOption func(*Repository)

// WithInterviewEndedHook wires post-commit realtime revocation when booking cancellation ends a session.
func WithInterviewEndedHook(fn InterviewEndedHook) RepositoryOption {
	return func(r *Repository) {
		if fn != nil {
			r.interviewEndedHook = fn
		}
	}
}

// Repository satisfies the handler's Store contract.
var _ Store = (*Repository)(nil)

// NewRepository constructs a calendly repository.
func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool())}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// WithBoardProvisioner wires atomic booking-board provisioning from app composition.
func WithBoardProvisioner(fn BoardProvisioner) RepositoryOption {
	return func(r *Repository) {
		r.boardProvisioner = fn
	}
}

type endedInterviewRef struct {
	id       string
	roomCode string
}

func (r *Repository) notifyEndedInterviews(ctx context.Context, ended []endedInterviewRef) {
	if r == nil || r.interviewEndedHook == nil || len(ended) == 0 {
		return
	}
	for _, ref := range ended {
		r.interviewEndedHook(ctx, ref.id, ref.roomCode)
	}
}

// ---------------------------------------------------------------------------
// pgtype write helpers
// ---------------------------------------------------------------------------

func nText(s *string) pgtype.Text {
	if s == nil {
		return pgtype.Text{}
	}
	return pgtype.Text{String: *s, Valid: true}
}

func nInt(i *int) pgtype.Int4 {
	if i == nil {
		return pgtype.Int4{}
	}
	return pgtype.Int4{Int32: int32(*i), Valid: true}
}

func nBool(b *bool) pgtype.Bool {
	if b == nil {
		return pgtype.Bool{}
	}
	return pgtype.Bool{Bool: *b, Valid: true}
}

// optUUID parses an optional UUID string; blank/invalid yields an unset value.
func optUUID(s string) pgtype.UUID {
	if strings.TrimSpace(s) == "" {
		return pgtype.UUID{}
	}
	uid, err := database.ParseUUID(s)
	if err != nil {
		return pgtype.UUID{}
	}
	return uid
}

func tsUTC(t time.Time) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: t.UTC(), Valid: true}
}

func dateVal(s string) (pgtype.Date, error) {
	t, err := time.Parse("2006-01-02", s)
	if err != nil {
		return pgtype.Date{}, err
	}
	return pgtype.Date{Time: t, Valid: true}, nil
}

// ---------------------------------------------------------------------------
// Event types
// ---------------------------------------------------------------------------

func (r *Repository) ListEventTypes(ctx context.Context, ownerID string) ([]EventType, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListCalendlyEventTypes(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]EventType, len(rows))
	for i, row := range rows {
		out[i] = etFromList(row)
	}
	return out, nil
}

func (r *Repository) GetEventType(ctx context.Context, id, ownerID string) (*EventType, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	row, err := r.q.GetCalendlyEventType(ctx, sqlcgen.GetCalendlyEventTypeParams{ID: bid, OwnerID: oid})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	et := etFromGet(row)
	return &et, nil
}

func (r *Repository) GetEventTypeByID(ctx context.Context, id string) (*EventType, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	row, err := r.q.GetCalendlyEventTypeByID(ctx, bid)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	et := etFromGetByID(row)
	return &et, nil
}

func (r *Repository) GetEventTypeByToken(ctx context.Context, token string) (*EventType, error) {
	row, err := r.q.GetCalendlyEventTypeByToken(ctx, token)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	et := etFromGetByToken(row)
	return &et, nil
}

func (r *Repository) CreateEventType(ctx context.Context, ownerID string, in EventTypeInput) (*EventType, error) {
	var et *EventType
	err := pgx.BeginFunc(ctx, r.db.Pool(), func(tx pgx.Tx) error {
		var err error
		et, err = r.createEventType(ctx, tx, ownerID, in)
		return err
	})
	return et, err
}

func (r *Repository) createEventType(ctx context.Context, tx sqlcgen.DBTX, ownerID string, in EventTypeInput) (*EventType, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tenantID, err := r.tenantID(ctx, tx, uid)
	if err != nil {
		return nil, err
	}
	row, err := sqlcgen.New(tx).CreateCalendlyEventType(ctx, sqlcgen.CreateCalendlyEventTypeParams{
		TenantID:        tenantID,
		OwnerID:         uid,
		PublicToken:     token,
		Title:           in.Title,
		Description:     in.Description,
		DurationMinutes: int32(in.DurationMinutes),
		BufferBeforeMin: int32(in.BufferBeforeMin),
		BufferAfterMin:  int32(in.BufferAfterMin),
		MinNoticeMin:    int32(in.MinNoticeMin),
		MaxAdvanceDays:  int32(in.MaxAdvanceDays),
		Timezone:        in.Timezone,
		Location:        in.Location,
		Color:           in.Color,
		Kind:            in.Kind,
		JobID:           optUUID(in.JobID),
		ApplicationID:   optUUID(in.ApplicationID),
		JobTitle:        in.JobTitle,
		JobCompany:      in.JobCompany,
	})
	if err != nil {
		return nil, err
	}
	et := etFromCreate(row)
	return &et, queueAvailabilitySync(ctx, tx, ownerID)
}

func (r *Repository) UpdateEventType(ctx context.Context, id, ownerID string, p EventTypePatch) (*EventType, bool, error) {
	var (
		et    *EventType
		found bool
	)
	err := pgx.BeginFunc(ctx, r.db.Pool(), func(tx pgx.Tx) error {
		var err error
		et, found, err = updateEventType(ctx, tx, id, ownerID, p)
		return err
	})
	return et, found, err
}

func updateEventType(ctx context.Context, tx sqlcgen.DBTX, id, ownerID string, p EventTypePatch) (*EventType, bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	row, err := sqlcgen.New(tx).UpdateCalendlyEventType(ctx, sqlcgen.UpdateCalendlyEventTypeParams{
		Title:           nText(p.Title),
		Description:     nText(p.Description),
		DurationMinutes: nInt(p.DurationMinutes),
		BufferBeforeMin: nInt(p.BufferBeforeMin),
		BufferAfterMin:  nInt(p.BufferAfterMin),
		MinNoticeMin:    nInt(p.MinNoticeMin),
		MaxAdvanceDays:  nInt(p.MaxAdvanceDays),
		Timezone:        nText(p.Timezone),
		Location:        nText(p.Location),
		Color:           nText(p.Color),
		Kind:            nText(p.Kind),
		LinkEnabled:     nBool(p.LinkEnabled),
		Status:          nText(p.Status),
		ID:              bid,
		OwnerID:         oid,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	et := etFromUpdate(row)
	return &et, true, queueEventTypeCalendarSync(ctx, tx, ownerID, et.ID, et.UpdatedAt, p)
}

// DeleteEventType soft-archives the event type so existing bookings and their
// invitee capabilities remain intact.
func (r *Repository) DeleteEventType(ctx context.Context, id, ownerID string) (bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	var n int64
	err = pgx.BeginFunc(ctx, r.db.Pool(), func(tx pgx.Tx) error {
		var err error
		if n, err = r.q.WithTx(tx).DeleteCalendlyEventType(ctx, sqlcgen.DeleteCalendlyEventTypeParams{ID: bid, OwnerID: oid}); err != nil || n == 0 {
			return err
		}
		return queueAvailabilitySync(ctx, tx, ownerID)
	})
	return n > 0, err
}

func (r *Repository) RotateEventTypeToken(ctx context.Context, id, ownerID string) (*EventType, bool, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, false, err
	}
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	row, err := r.q.RotateCalendlyEventTypeToken(ctx, sqlcgen.RotateCalendlyEventTypeTokenParams{PublicToken: token, ID: bid, OwnerID: oid})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	et := etFromRotate(row)
	return &et, true, nil
}

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

func (r *Repository) RulesForOwner(ctx context.Context, ownerID string) ([]AvailabilityRule, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListCalendlyRules(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]AvailabilityRule, len(rows))
	for i, row := range rows {
		out[i] = AvailabilityRule{ID: row.ID, DayOfWeek: int(row.DayOfWeek), StartMinute: int(row.StartMinute), EndMinute: int(row.EndMinute)}
	}
	return out, nil
}

func (r *Repository) OverridesForOwner(ctx context.Context, ownerID string) ([]Override, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListCalendlyOverridesForOwner(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]Override, len(rows))
	for i, row := range rows {
		out[i] = Override{ID: row.ID, OnDate: database.PgDateString(row.OnDate), Available: row.Available, StartMinute: optInt(row.StartMinute), EndMinute: optInt(row.EndMinute)}
	}
	return out, nil
}

func (r *Repository) GetAvailability(ctx context.Context, ownerID string) (*Availability, error) {
	rules, err := r.RulesForOwner(ctx, ownerID)
	if err != nil {
		return nil, err
	}
	overrides, err := r.OverridesForOwner(ctx, ownerID)
	if err != nil {
		return nil, err
	}
	return &Availability{Rules: rules, Overrides: overrides}, nil
}

// ReplaceRules swaps the owner's weekly rules under the owner advisory lock
// the admin path takes, so concurrent saves serialize instead of unioning their
// inserts. A non-nil expected refuses the write with errAvailabilityChanged
// when the stored rules are no longer the ones the caller loaded.
func (r *Repository) ReplaceRules(ctx context.Context, ownerID string, rules []RuleInput, expected *[]RuleInput) error {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1::uuid::text, 0))", ownerID); err != nil {
		return err
	}
	if expected != nil {
		before, err := availabilityWithTx(ctx, tx, ownerID)
		if err != nil {
			return err
		}
		if !sameRuleSet(before.Rules, *expected) {
			return errAvailabilityChanged
		}
	}
	qtx := r.q.WithTx(tx)
	if err := qtx.DeleteCalendlyRulesForOwner(ctx, uid); err != nil {
		return err
	}
	if len(rules) > 0 {
		tenantID, err := r.tenantID(ctx, tx, uid)
		if err != nil {
			return err
		}
		days := make([]int32, len(rules))
		starts := make([]int32, len(rules))
		ends := make([]int32, len(rules))
		for i, ru := range rules {
			days[i] = int32(ru.DayOfWeek)
			starts[i] = int32(ru.StartMinute)
			ends[i] = int32(ru.EndMinute)
		}
		if err := qtx.InsertCalendlyRules(ctx, sqlcgen.InsertCalendlyRulesParams{
			TenantID: tenantID,
			OwnerID:  uid,
			Days:     days,
			Starts:   starts,
			Ends:     ends,
		}); err != nil {
			return err
		}
	}
	if err := queueAvailabilitySync(ctx, tx, ownerID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *Repository) UpsertOverride(ctx context.Context, ownerID string, o OverrideInput) (*Override, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	dv, err := dateVal(o.OnDate)
	if err != nil {
		return nil, err
	}
	var row sqlcgen.UpsertCalendlyOverrideRow
	if err := pgx.BeginFunc(ctx, r.db.Pool(), func(tx pgx.Tx) error {
		tenantID, err := r.tenantID(ctx, tx, uid)
		if err != nil {
			return err
		}
		row, err = r.q.WithTx(tx).UpsertCalendlyOverride(ctx, sqlcgen.UpsertCalendlyOverrideParams{
			TenantID:    tenantID,
			OwnerID:     uid,
			OnDate:      dv,
			Available:   o.Available,
			StartMinute: nInt(o.StartMinute),
			EndMinute:   nInt(o.EndMinute),
		})
		if err != nil {
			return err
		}
		return queueAvailabilitySync(ctx, tx, ownerID)
	}); err != nil {
		return nil, err
	}
	ov := Override{ID: row.ID, OnDate: database.PgDateString(row.OnDate), Available: row.Available, StartMinute: optInt(row.StartMinute), EndMinute: optInt(row.EndMinute)}
	return &ov, nil
}

func (r *Repository) DeleteOverride(ctx context.Context, id, ownerID string) (bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	var n int64
	err = pgx.BeginFunc(ctx, r.db.Pool(), func(tx pgx.Tx) error {
		var err error
		if n, err = r.q.WithTx(tx).DeleteCalendlyOverride(ctx, sqlcgen.DeleteCalendlyOverrideParams{ID: bid, OwnerID: oid}); err != nil || n == 0 {
			return err
		}
		return queueAvailabilitySync(ctx, tx, ownerID)
	})
	return n > 0, err
}
