package company

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// LeadStore persists contact submissions for durable lead capture.
type LeadStore interface {
	SaveLead(ctx context.Context, msg ContactMessage) error
}

type postgresLeadStore struct {
	db *database.DB
}

// NewLeadStore returns a Postgres-backed store, or nil when db is nil.
func NewLeadStore(db *database.DB) LeadStore {
	if db == nil {
		return nil
	}
	return &postgresLeadStore{db: db}
}

func (s *postgresLeadStore) SaveLead(ctx context.Context, msg ContactMessage) error {
	topic := sanitizeTopic(msg.Topic)
	_, err := s.db.Pool().Exec(ctx, `
		INSERT INTO company_contact_leads (id, name, email, topic, message)
		VALUES ($1, $2, $3, $4, $5)
	`, msg.ID, msg.Name, msg.Email, topic, msg.Message)
	return err
}
