package credential

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgtype"
)

var (
	ErrAdminCredentialNotFound     = errors.New("credential not found")
	ErrAdminCredentialNotRevocable = errors.New("credential not revocable")
)

type AdminCredentialFilter struct {
	Query     string
	Status    string
	ProfileID string
	Offset    int
	Limit     int
}

type AdminCredential struct {
	ID               string     `json:"id"`
	ProfileID        string     `json:"profile_id"`
	HolderEmail      string     `json:"holder_email"`
	HolderName       string     `json:"holder_name"`
	SubjectKind      string     `json:"subject_kind"`
	SubjectID        string     `json:"subject_id"`
	ContentVersion   string     `json:"content_version"`
	Status           string     `json:"status"`
	PublicSlug       string     `json:"public_slug"`
	SigningKeyID     string     `json:"signing_key_id"`
	IssuedAt         time.Time  `json:"issued_at"`
	RevokedAt        *time.Time `json:"revoked_at,omitempty"`
	RevocationReason string     `json:"revocation_reason,omitempty"`
}

// adminLikeEscaper makes an operator's search text literal inside LIKE, so
// "50%_off" or "_" match those characters rather than any.
var adminLikeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

func adminCredentialSearchPattern(raw string) string {
	return "%" + adminLikeEscaper.Replace(strings.ToLower(strings.TrimSpace(raw))) + "%"
}

func (r *Repository) AdminListCredentials(ctx context.Context, filter AdminCredentialFilter) ([]AdminCredential, int, error) {
	if r == nil || r.db == nil {
		return nil, 0, errors.New("database unavailable")
	}
	limit := filter.Limit
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}
	query := adminCredentialSearchPattern(filter.Query)
	var profileID pgtype.UUID
	if filter.ProfileID != "" {
		uid, err := database.ParseUUID(filter.ProfileID)
		if err != nil {
			return nil, 0, err
		}
		profileID = uid
	}
	const where = `
where ($1 = '%%' or lower(concat_ws(' ', c.id::text, c.public_slug, p.email, p.display_name, c.subject_kind, ce.subject_id)) like $1 escape '\')
  and ($2 = '' or c.status = $2)
  and ($3::uuid is null or c.profile_id = $3)`
	var total int
	if err := r.db.Pool().QueryRow(ctx, `
select count(*)
from public.credentials c
join public.credential_evidence ce on ce.id = c.evidence_id
join public.profiles p on p.id = c.profile_id
`+where, query, filter.Status, profileID).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select c.id::text, c.profile_id::text, coalesce(p.email, ''), coalesce(p.display_name, ''),
       c.subject_kind, ce.subject_id, ce.content_version, c.status, c.public_slug,
       c.signing_key_id, c.issued_at, c.revoked_at, coalesce(c.revocation_reason, '')
from public.credentials c
join public.credential_evidence ce on ce.id = c.evidence_id
join public.profiles p on p.id = c.profile_id
`+where+`
order by c.issued_at desc, c.id desc
offset $4 limit $5`, query, filter.Status, profileID, offset, limit)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]AdminCredential, 0, limit)
	for rows.Next() {
		row, err := scanAdminCredential(rows.Scan)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, row)
	}
	return out, total, rows.Err()
}

func (r *Repository) AdminRevokeCredential(
	ctx context.Context,
	id, reason string,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
) (*AdminCredential, error) {
	if r == nil || r.db == nil {
		return nil, errors.New("database unavailable")
	}
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	const selectRow = `
select c.id::text, c.profile_id::text, coalesce(p.email, ''), coalesce(p.display_name, ''),
       c.subject_kind, ce.subject_id, ce.content_version, c.status, c.public_slug,
       c.signing_key_id, c.issued_at, c.revoked_at, coalesce(c.revocation_reason, '')
from public.credentials c
join public.credential_evidence ce on ce.id = c.evidence_id
join public.profiles p on p.id = c.profile_id
where c.id = $1
for update of c`
	before, err := scanAdminCredential(tx.QueryRow(ctx, selectRow, uid).Scan)
	if database.IsNoRows(err) {
		return nil, ErrAdminCredentialNotFound
	}
	if err != nil {
		return nil, err
	}
	if before.Status != StatusIssued {
		return nil, ErrAdminCredentialNotRevocable
	}
	if _, err := tx.Exec(ctx, `
update public.credentials
set status = 'revoked', revoked_at = now(), revocation_reason = $2
where id = $1`, uid, reason); err != nil {
		return nil, err
	}
	after, err := scanAdminCredential(tx.QueryRow(ctx, selectRow, uid).Scan)
	if err != nil {
		return nil, err
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(after)
	summary := fmt.Sprintf("Revoked %s credential %s for %s: %s", after.SubjectKind, after.ID, after.HolderEmail, reason)
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "credential_revoke", "credentials", id, summary, beforeJSON, afterJSON); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &after, nil
}

type scanCredentialFunc func(...any) error

func scanAdminCredential(scan scanCredentialFunc) (AdminCredential, error) {
	var row AdminCredential
	var issuedAt, revokedAt pgtype.Timestamptz
	err := scan(
		&row.ID, &row.ProfileID, &row.HolderEmail, &row.HolderName,
		&row.SubjectKind, &row.SubjectID, &row.ContentVersion, &row.Status,
		&row.PublicSlug, &row.SigningKeyID, &issuedAt, &revokedAt, &row.RevocationReason,
	)
	if err != nil {
		return AdminCredential{}, err
	}
	row.IssuedAt = database.PgTimestamptzTime(issuedAt)
	if revokedAt.Valid {
		t := revokedAt.Time
		row.RevokedAt = &t
	}
	return row, nil
}
