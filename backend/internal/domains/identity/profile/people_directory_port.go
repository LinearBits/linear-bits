package profile

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/google/uuid"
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
		  from public.profiles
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
		  from public.profiles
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

// DirectoryPersonalTenantID returns a profile's personal_tenant_id string, or "".
func (r *Repository) DirectoryPersonalTenantID(ctx context.Context, profileID string) string {
	var personalTenantID *string
	if err := r.db.Pool().QueryRow(ctx,
		`select personal_tenant_id::text from public.profiles where id = $1::uuid`, profileID,
	).Scan(&personalTenantID); err == nil && personalTenantID != nil {
		return *personalTenantID
	}
	return ""
}

// ProfileEmailStatus returns a profile's email and whether it is verified.
func (r *Repository) ProfileEmailStatus(ctx context.Context, profileID string) (email string, verified, found bool, err error) {
	trimmed := strings.TrimSpace(profileID)
	if _, perr := uuid.Parse(trimmed); perr != nil {
		return "", false, false, nil
	}
	err = r.db.Pool().QueryRow(ctx, `
		select coalesce(email, ''), email_verified_at is not null
		  from public.profiles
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
		  from public.profiles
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
		select id::text, coalesce(email, ''), coalesce(display_name, ''),
		       coalesce(plan_id, ''), coalesce(subscription_status, '')
		  from public.profiles
		 where id = any($1::uuid[])`, valid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var s FeedbackReporterSummary
		if err := rows.Scan(&id, &s.Email, &s.DisplayName, &s.PlanID, &s.SubscriptionStatus); err != nil {
			return nil, err
		}
		out[id] = s
	}
	return out, rows.Err()
}

// ProfileDisplayLabelsByIDs returns coalesce(nullif(display_name,''), email, '') keyed by profile ID.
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
		  from public.profiles p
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
// any admin role or is_admin flag for RBAC filtering by the caller.
func (r *Repository) ListFeedbackAdminCandidates(ctx context.Context, limit int) ([]identitykit.Profile, error) {
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, coalesce(email, ''), coalesce(display_name, ''),
		       coalesce(admin_role, ''), coalesce(admin_modules, '{}'::jsonb), coalesce(is_admin, false)
		  from public.profiles
		 where (coalesce(admin_role, '') <> '' or is_admin = true)
		   and is_anonymous = false
		   and coalesce(account_status, 'active') = 'active'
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
				slog.Error("profile: admin module grants malformed",
					"profile", candidate.ID, "error", err)
				parsed = nil
			}
		}
		candidate.AdminModules = identitykit.NormalizeModuleGrants(parsed)
		out = append(out, candidate)
	}
	return out, rows.Err()
}
