package company

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// LeadStore persists contact submissions for durable lead capture.
type LeadStore interface {
	SaveLead(ctx context.Context, msg ContactMessage) error
}

type postgresLeadStore struct {
	db *database.DB
}

// NewLeadStore returns a Postgres-backed store. db must be non-nil.
func NewLeadStore(db *database.DB) LeadStore {
	return &postgresLeadStore{db: db}
}

func (s *postgresLeadStore) SaveLead(ctx context.Context, msg ContactMessage) error {
	topic := sanitizeTopic(msg.Topic)
	_, err := s.db.Pool().Exec(ctx, `
		INSERT INTO platform.company_contact_leads (id, name, email, topic, message)
		VALUES ($1, $2, $3, $4, $5)
	`, msg.ID, msg.Name, msg.Email, topic, msg.Message)
	return err
}

// PurgeOldLeadsBatch removes up to limit company contact leads older than
// cutoff in one ctid-bounded statement and returns the deleted count.
func PurgeOldLeadsBatch(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	pool := db.Pool()
	if pool == nil {
		return 0, nil
	}
	tag, err := pool.Exec(ctx, `
		delete from platform.company_contact_leads
		where ctid in (
			select ctid from platform.company_contact_leads
			where created_at < $1
			limit $2
		)
	`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// PurgeOldLeads removes company contact leads older than cutoff and returns the deleted count.
func PurgeOldLeads(ctx context.Context, db *database.DB, cutoff time.Time) (int64, error) {
	tag, err := db.Pool().Exec(ctx, `
		DELETE FROM platform.company_contact_leads
		WHERE created_at < $1
	`, cutoff)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// EraseContactLeadsByEmail deletes contact-form leads matching the erased
// user's verified email inside the erasure transaction.
func EraseContactLeadsByEmail(ctx context.Context, exec interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}, verifiedEmail string) error {
	_, err := exec.Exec(ctx, `
		DELETE FROM platform.company_contact_leads
		WHERE lower(btrim(email)) = lower(btrim($1))
	`, verifiedEmail)
	return err
}
