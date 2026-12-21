package notifications

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// Store abstracts persistence for handler unit testing.
type Store interface {
	List(ctx context.Context, profileID string, filter ListFilter) (ListResult, error)
	CountUnread(ctx context.Context, profileID, sourceModule, scope string) (int, error)
	Create(ctx context.Context, in CreateInput) (*Notification, bool, error)
	MarkRead(ctx context.Context, profileID, notificationID string) (bool, int, error)
	MarkAllRead(ctx context.Context, profileID, sourceModule string) (int, int, error)
	ListPreferences(ctx context.Context, profileID string) ([]Preference, error)
	UpsertPreferences(ctx context.Context, profileID string, prefs []Preference) ([]Preference, error)
}

// Repository persists unified notifications in kernel.notifications and
// kernel.notification_preferences.
type Repository struct {
	db *database.DB
}

func NewRepository(db *database.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) pool() (*database.DB, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errors.New("database unavailable")
	}
	return r.db, nil
}

// CountUnread is the unread count List reports, without the page or its total,
// for the badge every page load asks for. Like List it runs on the RLS bypass
// pool, so profile_id is what keeps it to the caller's own rows.
func (r *Repository) CountUnread(ctx context.Context, profileID, sourceModule, scope string) (int, error) {
	db, err := r.pool()
	if err != nil {
		return 0, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, fmt.Errorf("invalid profile id: %w", err)
	}
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	var unread int
	if err := pool.QueryRow(ctx, `
		SELECT count(*)
		  FROM kernel.notifications
		 WHERE profile_id = $1
		   AND deleted_at IS NULL
		   AND NOT archived
		   AND NOT is_read
		   AND ($2 = '' OR source_module = $2)
		   AND ($3 = ''
		     OR ($3 = 'erp' AND source_module IN ('erp', 'billing', 'support', 'system'))
		     OR ($3 = 'jobs' AND source_module IN ('jobs', 'system'))
		     OR ($3 = 'learn' AND source_module NOT IN ('erp', 'jobs')))`,
		uid, strings.ToLower(strings.TrimSpace(sourceModule)), strings.ToLower(strings.TrimSpace(scope)),
	).Scan(&unread); err != nil {
		return 0, fmt.Errorf("count unread notifications: %w", err)
	}
	return unread, nil
}

// List returns the user's cross-tenant unified notifications ordered newest first.
// Runs on the RLS bypass pool strictly filtered by profile_id so a user sees
// notifications emitted from System, Personal, and Organization tenants in one inbox.
func (r *Repository) List(ctx context.Context, profileID string, filter ListFilter) (ListResult, error) {
	db, err := r.pool()
	if err != nil {
		return ListResult{}, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return ListResult{}, fmt.Errorf("invalid profile id: %w", err)
	}
	limit := filter.Limit
	if limit <= 0 {
		limit = 30
	}
	if limit > 100 {
		limit = 100
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}
	source := strings.ToLower(strings.TrimSpace(filter.SourceModule))
	scope := strings.ToLower(strings.TrimSpace(filter.Scope))

	res := ListResult{Notifications: []Notification{}}
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return ListResult{}, err
	}
	batch := &pgx.Batch{}
	batch.Queue(`
			SELECT count(*) FILTER (
			         WHERE NOT is_read
			           AND ($2 = '' OR source_module = $2)
			           AND ($4 = ''
			             OR ($4 = 'erp' AND source_module IN ('erp', 'billing', 'support', 'system'))
			             OR ($4 = 'jobs' AND source_module IN ('jobs', 'system'))
			             OR ($4 = 'learn' AND source_module NOT IN ('erp', 'jobs')))
			       ),
			       count(*) FILTER (
			         WHERE ($2 = '' OR source_module = $2)
			           AND ($4 = ''
			             OR ($4 = 'erp' AND source_module IN ('erp', 'billing', 'support', 'system'))
			             OR ($4 = 'jobs' AND source_module IN ('jobs', 'system'))
			             OR ($4 = 'learn' AND source_module NOT IN ('erp', 'jobs')))
			           AND (NOT $3 OR NOT is_read)
			       )
			  FROM kernel.notifications
			 WHERE profile_id = $1
			   AND deleted_at IS NULL
			   AND NOT archived`,
		uid, source, filter.UnreadOnly, scope,
	).QueryRow(func(row pgx.Row) error {
		if err := row.Scan(&res.UnreadCount, &res.Total); err != nil {
			return fmt.Errorf("count notifications: %w", err)
		}
		return nil
	})
	batch.Queue(`
			SELECT id,
			       tenant_id::text,
			       COALESCE(company_id, ''),
			       profile_id::text,
			       source_module,
			       event_type,
			       COALESCE(title, ''),
			       COALESCE(message, ''),
			       COALESCE(type, 'info'),
			       COALESCE(priority, 'normal'),
			       is_read,
			       read_at,
			       COALESCE(action_url, ''),
			       COALESCE(entity_type, ''),
			       COALESCE(entity_id, ''),
			       COALESCE(entity_name, ''),
			       metadata,
			       created_at
			  FROM kernel.notifications
			 WHERE profile_id = $1
			   AND deleted_at IS NULL
			   AND NOT archived
			   AND ($2 = '' OR source_module = $2)
			   AND ($6 = ''
			     OR ($6 = 'erp' AND source_module IN ('erp', 'billing', 'support', 'system'))
			     OR ($6 = 'jobs' AND source_module IN ('jobs', 'system'))
			     OR ($6 = 'learn' AND source_module NOT IN ('erp', 'jobs')))
			   AND (NOT $3 OR NOT is_read)
			 ORDER BY created_at DESC, id DESC
			 OFFSET $4 LIMIT $5`,
		uid, source, filter.UnreadOnly, offset, limit, scope,
	).Query(func(rows pgx.Rows) error {
		for rows.Next() {
			var n Notification
			var metaRaw []byte
			if err := rows.Scan(
				&n.ID, &n.TenantID, &n.CompanyID, &n.ProfileID,
				&n.SourceModule, &n.EventType, &n.Title, &n.Message,
				&n.Type, &n.Priority, &n.IsRead, &n.ReadAt,
				&n.ActionURL, &n.EntityType, &n.EntityID, &n.EntityName,
				&metaRaw, &n.CreatedAt,
			); err != nil {
				return fmt.Errorf("scan notification: %w", err)
			}
			if len(metaRaw) > 0 {
				var m map[string]any
				if err := json.Unmarshal(metaRaw, &m); err == nil && len(m) > 0 {
					n.Metadata = m
				}
			}
			res.Notifications = append(res.Notifications, n)
		}
		if err := rows.Err(); err != nil {
			return fmt.Errorf("list notifications: %w", err)
		}
		return nil
	})
	if err := pool.SendBatch(ctx, batch).Close(); err != nil {
		return ListResult{}, err
	}
	return res, nil
}

// Create inserts a notification idempotently (deduping on (profile_id, dedupe_key)
// when DedupeKey is provided). Returns (notification, created, err).
func (r *Repository) Create(ctx context.Context, in CreateInput) (*Notification, bool, error) {
	db, err := r.pool()
	if err != nil {
		return nil, false, err
	}
	uid, err := database.ParseUUID(in.ProfileID)
	if err != nil {
		return nil, false, fmt.Errorf("invalid profile id: %w", err)
	}
	tenantID := strings.TrimSpace(in.TenantID)
	if tenantID == "" {
		tenantID = database.SystemTenantID
	}
	companyID := strings.TrimSpace(in.CompanyID)
	if companyID == "" && tenantID == database.SystemTenantID {
		companyID = database.SystemCompanyID
	}
	source := strings.ToLower(strings.TrimSpace(in.SourceModule))
	if !IsValidSourceModule(source) {
		source = "system"
	}
	typ := strings.TrimSpace(in.Type)
	if typ == "" {
		typ = "info"
	}
	priority := strings.TrimSpace(in.Priority)
	if priority == "" {
		priority = "normal"
	}
	var dedupe any
	if dk := strings.TrimSpace(in.DedupeKey); dk != "" {
		dedupe = dk
	}
	var companyArg any
	if companyID != "" {
		companyArg = companyID
	}
	metaBytes := []byte("{}")
	if len(in.Metadata) > 0 {
		b, err := json.Marshal(in.Metadata)
		if err != nil {
			return nil, false, fmt.Errorf("marshal notification metadata: %w", err)
		}
		metaBytes = b
	}

	var out Notification
	created := false
	err = database.WithBypassRLSTx(ctx, db, func(tx pgx.Tx) error {
		var metaOut []byte
		err := tx.QueryRow(ctx, `
			INSERT INTO kernel.notifications (
				tenant_id, company_id, profile_id, source_module, event_type, dedupe_key,
				title, message, type, priority, status, is_read,
				action_url, entity_type, entity_id, entity_name, metadata
			)
			VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'unread', false, $11, $12, $13, $14, $15::jsonb)
			ON CONFLICT (profile_id, dedupe_key) WHERE profile_id IS NOT NULL AND dedupe_key IS NOT NULL DO NOTHING
			RETURNING id, tenant_id::text, COALESCE(company_id, ''), profile_id::text,
			          source_module, event_type, COALESCE(title, ''), COALESCE(message, ''),
			          COALESCE(type, 'info'), COALESCE(priority, 'normal'), is_read, read_at,
			          COALESCE(action_url, ''), COALESCE(entity_type, ''), COALESCE(entity_id, ''),
			          COALESCE(entity_name, ''), metadata, created_at`,
			tenantID, companyArg, uid, source, strings.TrimSpace(in.EventType), dedupe,
			strings.TrimSpace(in.Title), strings.TrimSpace(in.Message), typ, priority,
			strings.TrimSpace(in.ActionURL), strings.TrimSpace(in.EntityType),
			strings.TrimSpace(in.EntityID), strings.TrimSpace(in.EntityName), metaBytes,
		).Scan(
			&out.ID, &out.TenantID, &out.CompanyID, &out.ProfileID,
			&out.SourceModule, &out.EventType, &out.Title, &out.Message,
			&out.Type, &out.Priority, &out.IsRead, &out.ReadAt,
			&out.ActionURL, &out.EntityType, &out.EntityID, &out.EntityName,
			&metaOut, &out.CreatedAt,
		)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if len(metaOut) > 0 {
			var m map[string]any
			if err := json.Unmarshal(metaOut, &m); err == nil && len(m) > 0 {
				out.Metadata = m
			}
		}
		created = true
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	if !created {
		return nil, false, nil
	}
	return &out, true, nil
}

// MarkRead marks one notification belonging to profileID as read and returns
// whether it existed and the remaining unread count.
func (r *Repository) MarkRead(ctx context.Context, profileID, notificationID string) (bool, int, error) {
	db, err := r.pool()
	if err != nil {
		return false, 0, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, 0, err
	}
	nid := strings.TrimSpace(notificationID)
	if nid == "" {
		return false, 0, nil
	}
	var found bool
	var unread int
	err = database.WithBypassRLSTx(ctx, db, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `
			UPDATE kernel.notifications
			   SET is_read = true,
			       status = 'read',
			       read_at = COALESCE(read_at, now()),
			       updated_at = now()
			 WHERE id = $1
			   AND profile_id = $2
			   AND deleted_at IS NULL
			   AND NOT archived`, nid, uid)
		if err != nil {
			return err
		}
		found = tag.RowsAffected() > 0
		return tx.QueryRow(ctx, `
			SELECT count(*)
			  FROM kernel.notifications
			 WHERE profile_id = $1
			   AND deleted_at IS NULL
			   AND NOT archived
			   AND NOT is_read`, uid).Scan(&unread)
	})
	return found, unread, err
}

// MarkAllRead marks all unread notifications for profileID (optionally filtered
// by sourceModule) as read.
func (r *Repository) MarkAllRead(ctx context.Context, profileID, sourceModule string) (int, int, error) {
	db, err := r.pool()
	if err != nil {
		return 0, 0, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, 0, err
	}
	source := strings.ToLower(strings.TrimSpace(sourceModule))
	var updated, unread int
	err = database.WithBypassRLSTx(ctx, db, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `
			UPDATE kernel.notifications
			   SET is_read = true,
			       status = 'read',
			       read_at = COALESCE(read_at, now()),
			       updated_at = now()
			 WHERE profile_id = $1
			   AND deleted_at IS NULL
			   AND NOT archived
			   AND NOT is_read
			   AND ($2 = '' OR source_module = $2)`, uid, source)
		if err != nil {
			return err
		}
		updated = int(tag.RowsAffected())
		return tx.QueryRow(ctx, `
			SELECT count(*)
			  FROM kernel.notifications
			 WHERE profile_id = $1
			   AND deleted_at IS NULL
			   AND NOT archived
			   AND NOT is_read`, uid).Scan(&unread)
	})
	return updated, unread, err
}

// ListPreferences returns all saved notification preference rules for profileID.
func (r *Repository) ListPreferences(ctx context.Context, profileID string) ([]Preference, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	out := make([]Preference, 0)
	err = database.WithBypassRLSTx(ctx, db, func(tx pgx.Tx) error {
		rows, err := tx.Query(ctx, `
			SELECT id::text, workspace, event, channel, cadence, enabled, timezone, updated_at
			  FROM kernel.notification_preferences
			 WHERE profile_id = $1
			   AND organization_id IS NULL
			 ORDER BY workspace, event, channel`, uid)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var p Preference
			if err := rows.Scan(&p.ID, &p.Workspace, &p.Event, &p.Channel, &p.Cadence, &p.Enabled, &p.Timezone, &p.UpdatedAt); err != nil {
				return err
			}
			out = append(out, p)
		}
		return rows.Err()
	})
	return out, err
}

// UpsertPreference inserts or updates a profile-scoped notification preference rule.
func (r *Repository) UpsertPreference(ctx context.Context, profileID string, pref Preference) (Preference, error) {
	prefs, err := r.UpsertPreferences(ctx, profileID, []Preference{pref})
	if err != nil {
		return Preference{}, err
	}
	return prefs[0], nil
}

// UpsertPreferences saves all profile-scoped rules in one transaction.
func (r *Repository) UpsertPreferences(ctx context.Context, profileID string, prefs []Preference) ([]Preference, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}

	out := make([]Preference, 0, len(prefs))
	err = database.WithBypassRLSTx(ctx, db, func(tx pgx.Tx) error {
		if len(prefs) == 0 {
			return nil
		}
		batch := &pgx.Batch{}
		const upsertSQL = `
			INSERT INTO kernel.notification_preferences (
				tenant_id, profile_id, organization_id, workspace, event, channel, cadence, enabled, timezone
			)
			VALUES ($1::uuid, $2, NULL, $3, $4, $5, $6, $7, $8)
			ON CONFLICT (profile_id, COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), workspace, event, channel)
			DO UPDATE SET
				cadence    = EXCLUDED.cadence,
				enabled    = EXCLUDED.enabled,
				timezone   = EXCLUDED.timezone,
				updated_at = now()
			RETURNING id::text, workspace, event, channel, cadence, enabled, timezone, updated_at`
		for _, pref := range prefs {
			pref = normalizePreference(pref)
			batch.Queue(upsertSQL,
				database.SystemTenantID, uid, pref.Workspace, pref.Event,
				pref.Channel, pref.Cadence, pref.Enabled, pref.Timezone,
			)
		}
		results := tx.SendBatch(ctx, batch)
		defer func() { _ = results.Close() }()
		for range prefs {
			var stored Preference
			if err := results.QueryRow().Scan(
				&stored.ID, &stored.Workspace, &stored.Event, &stored.Channel,
				&stored.Cadence, &stored.Enabled, &stored.Timezone, &stored.UpdatedAt,
			); err != nil {
				return err
			}
			out = append(out, stored)
		}
		return results.Close()
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}
