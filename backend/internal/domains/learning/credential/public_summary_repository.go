package credential

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// IssuedPublicSummary is a narrow projection of an active issued credential
// joined with its evidence row for public portfolio views.
type IssuedPublicSummary struct {
	ID             string
	SubjectKind    string
	SubjectID      string
	ContentVersion string
	Evidence       []byte
	PublicSlug     string
	IssuedAt       time.Time
}

// ListIssuedPublicSummaries returns up to limit active, non-revoked issued
// credentials for profileID ordered newest first.
func (r *Repository) ListIssuedPublicSummaries(ctx context.Context, profileID string, limit int) ([]IssuedPublicSummary, error) {
	oid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	rows, err := r.db.Pool().Query(ctx, `
		select c.id::text,
		       c.subject_kind,
		       e.subject_id,
		       e.content_version,
		       e.evidence,
		       c.public_slug,
		       c.issued_at
		from public.credentials c
		join public.credential_evidence e on e.id = c.evidence_id
		where c.profile_id = $1
		  and c.status = 'issued'
		  and c.revoked_at is null
		order by c.issued_at desc
		limit $2`,
		oid, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]IssuedPublicSummary, 0)
	for rows.Next() {
		var item IssuedPublicSummary
		if err := rows.Scan(
			&item.ID,
			&item.SubjectKind,
			&item.SubjectID,
			&item.ContentVersion,
			&item.Evidence,
			&item.PublicSlug,
			&item.IssuedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}
