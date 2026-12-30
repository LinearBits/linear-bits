package credential

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ERPCredentialRow holds verifiable credential and evidence fields for erpbridge
// HR certification mirroring. TitleFromCourse is true when EvidenceTitle was
// empty and callers should fall back to the course catalog title for SubjectID.
type ERPCredentialRow struct {
	CredentialID  string
	ProfileID     string
	SubjectKind   string
	SubjectID     string
	EvidenceTitle string
	PublicSlug    string
	Status        string
	IssuedAt      time.Time
	RevokedAt     *time.Time
}

// ERPCredentialByID returns one Learn credential with its evidence metadata.
func (r *Repository) ERPCredentialByID(ctx context.Context, credentialID string) (*ERPCredentialRow, error) {
	trimmed := strings.TrimSpace(credentialID)
	if _, err := uuid.Parse(trimmed); err != nil {
		//nolint:nilerr // malformed credential UUID is not found
		return nil, nil
	}
	var row ERPCredentialRow
	err := r.db.Pool().QueryRow(ctx, `
		SELECT c.id::text,
		       c.profile_id::text,
		       c.subject_kind,
		       e.subject_id,
		       COALESCE(NULLIF(e.evidence->>'title', ''), NULLIF(e.evidence->>'name', ''), ''),
		       c.public_slug,
		       CASE WHEN c.status = 'revoked' OR c.revoked_at IS NOT NULL THEN 'revoked' ELSE 'active' END,
		       c.issued_at,
		       c.revoked_at
		  FROM learn.credentials c
		  JOIN learn.credential_evidence e ON e.id = c.evidence_id
		 WHERE c.id = $1::uuid`, trimmed).Scan(
		&row.CredentialID,
		&row.ProfileID,
		&row.SubjectKind,
		&row.SubjectID,
		&row.EvidenceTitle,
		&row.PublicSlug,
		&row.Status,
		&row.IssuedAt,
		&row.RevokedAt,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// ERPCredentialsForProfilesPage pages Learn credentials held by profileIDs
// ordered by (issued_at ASC, id ASC). When limit <= 0, no cap is applied.
func (r *Repository) ERPCredentialsForProfilesPage(
	ctx context.Context,
	profileIDs []string,
	afterIssuedAt time.Time,
	afterID string,
	limit int,
) ([]ERPCredentialRow, error) {
	if len(profileIDs) == 0 {
		return nil, nil
	}
	query := `
		SELECT c.id::text,
		       c.profile_id::text,
		       c.subject_kind,
		       e.subject_id,
		       COALESCE(NULLIF(e.evidence->>'title', ''), NULLIF(e.evidence->>'name', ''), ''),
		       c.public_slug,
		       CASE WHEN c.status = 'revoked' OR c.revoked_at IS NOT NULL THEN 'revoked' ELSE 'active' END,
		       c.issued_at,
		       c.revoked_at
		  FROM learn.credentials c
		  JOIN learn.credential_evidence e ON e.id = c.evidence_id
		 WHERE c.profile_id = ANY($1::uuid[])`
	args := []any{profileIDs}
	if afterID != "" {
		query += ` AND (c.issued_at, c.id) > ($2::timestamptz, $3::uuid)`
		args = append(args, afterIssuedAt, afterID)
	}
	query += ` ORDER BY c.issued_at ASC, c.id ASC`
	if limit > 0 {
		args = append(args, limit)
		query += fmt.Sprintf(` LIMIT $%d`, len(args))
	}
	rows, err := r.db.Pool().Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (ERPCredentialRow, error) {
		var c ERPCredentialRow
		err := row.Scan(&c.CredentialID, &c.ProfileID, &c.SubjectKind, &c.SubjectID, &c.EvidenceTitle, &c.PublicSlug, &c.Status, &c.IssuedAt, &c.RevokedAt)
		return c, err
	})
}
