package auth

import (
	"context"
	"database/sql"
)

// SiteLayout returns the stored site layout for consumers of live configuration.
func (s *Handler) SiteLayout(ctx context.Context) ([]byte, error) {
	if s == nil || s.sqlDB == nil {
		return nil, sql.ErrNoRows
	}
	var raw []byte
	err := s.sqlDB.QueryRowContext(ctx, `select value from platform.site_config where key = 'siteLayout'`).Scan(&raw)
	return raw, err
}
