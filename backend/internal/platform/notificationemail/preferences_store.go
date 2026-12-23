package notificationemail

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// StoredPreference is one row of kernel.notification_preferences owned by
// platform/notificationemail.
type StoredPreference struct {
	ID        string
	Workspace string
	Event     string
	Channel   string
	Cadence   string
	Enabled   bool
	Timezone  string
	UpdatedAt time.Time
}

// ListProfilePreferences returns all profile-scoped preference rules for uid.
func ListProfilePreferences(ctx context.Context, db DBTX, uid pgtype.UUID) ([]StoredPreference, error) {
	rows, err := db.Query(ctx, `
		SELECT id::text, workspace, event, channel, cadence, enabled, timezone, updated_at
		  FROM kernel.notification_preferences
		 WHERE profile_id = $1
		   AND organization_id IS NULL
		 ORDER BY workspace, event, channel`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]StoredPreference, 0)
	for rows.Next() {
		var p StoredPreference
		if err := rows.Scan(&p.ID, &p.Workspace, &p.Event, &p.Channel, &p.Cadence, &p.Enabled, &p.Timezone, &p.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// UpsertProfilePreferences saves all profile-scoped rules in one batch.
func UpsertProfilePreferences(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, prefs []StoredPreference) ([]StoredPreference, error) {
	if len(prefs) == 0 {
		return []StoredPreference{}, nil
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
		batch.Queue(upsertSQL,
			database.SystemTenantID, uid, pref.Workspace, pref.Event,
			pref.Channel, pref.Cadence, pref.Enabled, pref.Timezone,
		)
	}
	results := tx.SendBatch(ctx, batch)
	defer func() { _ = results.Close() }()
	out := make([]StoredPreference, 0, len(prefs))
	for range prefs {
		var stored StoredPreference
		if err := results.QueryRow().Scan(
			&stored.ID, &stored.Workspace, &stored.Event, &stored.Channel,
			&stored.Cadence, &stored.Enabled, &stored.Timezone, &stored.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, stored)
	}
	if err := results.Close(); err != nil {
		return nil, err
	}
	return out, nil
}
