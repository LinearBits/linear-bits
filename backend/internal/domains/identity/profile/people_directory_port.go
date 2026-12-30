package profile

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// DirectoryProfileRow holds the profile columns exposed in the staff People directory.
type DirectoryProfileRow struct {
	ProfileID     string
	DisplayName   string
	Email         string
	EmailVerified bool
	AccountStatus string
	CreatedAt     time.Time
}

// FeedbackReporterSummary holds profile columns shown on feedback items.
type FeedbackReporterSummary struct {
	Email              string
	DisplayName        string
	PlanID             string
	SubscriptionStatus string
}

// ProfileContact holds email and display name for ERP revenue attribution.
type ProfileContact struct {
	Email       string
	DisplayName string
}

// ListDirectoryProfiles pages non-anonymous profiles matching q newest first.
func (r *Repository) ListDirectoryProfiles(
	ctx context.Context,
	q string,
	afterAt *time.Time,
	afterID *string,
	limit int,
) ([]DirectoryProfileRow, bool, error) {
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, coalesce(display_name, ''), coalesce(email, ''),
		       email_verified_at is not null, coalesce(account_status, 'active'), created_at
		  from identity.users
		 where not is_anonymous
		   and ($1 = ''
		        or id::text = $1
		        or email ilike '%' || $1 || '%'
		        or display_name ilike '%' || $1 || '%')
		   and ($2::timestamptz is null or (created_at, id) < ($2::timestamptz, $3::uuid))
		 order by created_at desc, id desc
		 limit $4`, q, afterAt, afterID, limit+1)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()
	out := make([]DirectoryProfileRow, 0, limit)
	for rows.Next() {
		var p DirectoryProfileRow
		if err := rows.Scan(&p.ProfileID, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AccountStatus, &p.CreatedAt); err != nil {
			return nil, false, err
		}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, false, err
	}
	more := len(out) > limit
	if more {
		out = out[:limit]
	}
	return out, more, nil
}

// DirectoryProfileByID returns one non-anonymous profile for the People directory.
func (r *Repository) DirectoryProfileByID(ctx context.Context, profileID string) (DirectoryProfileRow, bool, error) {
	var p DirectoryProfileRow
	err := r.db.Pool().QueryRow(ctx, `
		select id::text, coalesce(display_name, ''), coalesce(email, ''),
		       email_verified_at is not null, coalesce(account_status, 'active'), created_at
		  from identity.users
		 where id = $1::uuid and not is_anonymous`, profileID,
	).Scan(&p.ProfileID, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AccountStatus, &p.CreatedAt)
	if database.IsNoRows(err) {
		return p, false, nil
	}
	if err != nil {
		return p, false, err
	}
	return p, true, nil
}

// ProfileEmailStatus returns a profile's email and whether it is verified.
func (r *Repository) ProfileEmailStatus(ctx context.Context, profileID string) (email string, verified, found bool, err error) {
	trimmed := strings.TrimSpace(profileID)
	if _, perr := uuid.Parse(trimmed); perr != nil {
		//nolint:nilerr // malformed profile UUID is not found
		return "", false, false, nil
	}
	err = r.db.Pool().QueryRow(ctx, `
		select coalesce(email, ''), email_verified_at is not null
		  from identity.users
		 where id = $1::uuid`, trimmed).Scan(&email, &verified)
	if database.IsNoRows(err) {
		return "", false, false, nil
	}
	if err != nil {
		return "", false, false, err
	}
	return email, verified, true, nil
}

// ProfileContactsByIDs returns email and display_name keyed by profile ID.
func (r *Repository) ProfileContactsByIDs(ctx context.Context, ids []string) (map[string]ProfileContact, error) {
	out := make(map[string]ProfileContact, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	valid := make([]string, 0, len(ids))
	for _, id := range ids {
		if _, err := uuid.Parse(id); err == nil {
			valid = append(valid, id)
		}
	}
	if len(valid) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, coalesce(email, ''), coalesce(display_name, '')
		  from identity.users
		 where id = any($1::uuid[])`, valid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var c ProfileContact
		if err := rows.Scan(&id, &c.Email, &c.DisplayName); err != nil {
			return nil, err
		}
		out[id] = c
	}
	return out, rows.Err()
}

// FeedbackReporterSummariesByIDs returns reporter contact and billing fields keyed by profile ID.
func (r *Repository) FeedbackReporterSummariesByIDs(ctx context.Context, ids []string) (map[string]FeedbackReporterSummary, error) {
	out := make(map[string]FeedbackReporterSummary, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	valid := make([]string, 0, len(ids))
	for _, id := range ids {
		if _, err := uuid.Parse(id); err == nil {
			valid = append(valid, id)
		}
	}
	if len(valid) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, coalesce(email, ''), coalesce(display_name, '')
		  from identity.users
		 where id = any($1::uuid[])`, valid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var s FeedbackReporterSummary
		s.PlanID = "free"
		s.SubscriptionStatus = "none"
		if err := rows.Scan(&id, &s.Email, &s.DisplayName); err != nil {
			return nil, err
		}
		out[id] = s
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if r != nil && r.hydrators.LoadBilling != nil {
		views, err := r.hydrators.LoadBilling(ctx, valid)
		if err != nil {
			return nil, err
		}
		for id, s := range out {
			if v, ok := views[id]; ok {
				s.PlanID = normalizePlanID(v.PlanID)
				s.SubscriptionStatus = normalizeSubscriptionStatus(v.SubscriptionStatus)
				out[id] = s
			}
		}
	}
	return out, nil
}

// ProfileDisplayLabelsByIDs returns coalesce(nullif(display_name,”), email, ”) keyed by profile ID.
func (r *Repository) ProfileDisplayLabelsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	valid := make([]string, 0, len(ids))
	for _, id := range ids {
		if _, err := uuid.Parse(id); err == nil {
			valid = append(valid, id)
		}
	}
	if len(valid) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		select p.id::text, coalesce(nullif(p.display_name, ''), p.email, '')
		  from identity.users p
		 where p.id = any($1::uuid[])`, valid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, label string
		if err := rows.Scan(&id, &label); err != nil {
			return nil, err
		}
		out[id] = label
	}
	return out, rows.Err()
}

// ListFeedbackAdminCandidates returns active, non-anonymous profiles holding
// any staff role for RBAC filtering by the caller.
func (r *Repository) ListFeedbackAdminCandidates(ctx context.Context, limit int) ([]identitykit.Profile, error) {
	rows, err := r.db.Pool().Query(ctx, `
		select u.id::text, coalesce(u.email, ''), coalesce(u.display_name, ''),
		       ur.role, coalesce(ur.granted_modules, '{}'::jsonb), coalesce(ur.role in ('owner', 'admin'), false)
		  from identity.users u
		  join identity.user_roles ur on ur.user_id = u.id
		 where ur.role in ('owner', 'admin', 'support', 'editor')
		   and u.is_anonymous = false
		   and coalesce(u.account_status, 'active') = 'active'
		 limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]identitykit.Profile, 0, 8)
	for rows.Next() {
		var (
			candidate identitykit.Profile
			raw       []byte
		)
		if err := rows.Scan(
			&candidate.ID, &candidate.Email, &candidate.DisplayName,
			&candidate.AdminRole, &raw, &candidate.IsAdmin,
		); err != nil {
			return nil, err
		}
		var parsed map[string]string
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &parsed); err != nil {
				slog.ErrorContext(ctx, "profile: admin module grants malformed",
					"profile", candidate.ID, "error", err)
				parsed = nil
			}
		}
		candidate.AdminModules = identitykit.NormalizeModuleGrants(parsed)
		out = append(out, candidate)
	}
	return out, rows.Err()
}
