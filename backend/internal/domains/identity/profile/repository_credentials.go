package profile

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/crypto"
)

func profileFromCreateGuestRow(row sqlcgen.CreateGuestProfileRow) identitykit.Profile {
	return profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
}

func profileFromCreateEmailRow(row sqlcgen.CreateEmailProfileRow) identitykit.Profile {
	return profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
}

// GetProfileSettings returns the raw settings JSON blob for a profile.
// Returns an empty object if no settings are stored.

func (r *Repository) GetProfileSettings(ctx context.Context, profileID string) (json.RawMessage, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var raw []byte
	err = r.db.Pool().QueryRow(ctx,
		`select coalesce(settings, '{}'::jsonb) from public.profiles where id = $1`,
		uid,
	).Scan(&raw)
	if database.IsNoRows(err) {
		return json.RawMessage("{}"), nil
	}
	if err != nil {
		return nil, fmt.Errorf("get profile settings: %w", err)
	}
	if len(raw) == 0 {
		return json.RawMessage("{}"), nil
	}
	return json.RawMessage(raw), nil
}

// SaveProfileSettings replaces the settings blob for a profile.
// settings must be a valid JSON object.

func (r *Repository) SaveProfileSettings(ctx context.Context, profileID string, settings json.RawMessage) error {
	if len(settings) == 0 {
		settings = json.RawMessage("{}")
	}
	// Validate it is a JSON object
	var obj map[string]any
	if err := json.Unmarshal(settings, &obj); err != nil {
		return fmt.Errorf("settings must be a JSON object: %w", err)
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx,
		`update public.profiles set settings = $1::jsonb, updated_at = now() where id = $2`,
		[]byte(settings),
		uid,
	)
	if err != nil {
		return fmt.Errorf("set profile settings: %w", err)
	}
	return nil
}

// MergeProfileSettings reads the settings blob under a row lock, hands it to
// merge, and stores the result in the same transaction, so concurrent partial
// PUTs serialize instead of overwriting each other's keys.
func (r *Repository) MergeProfileSettings(ctx context.Context, profileID string, merge func(existing json.RawMessage) (json.RawMessage, error)) (json.RawMessage, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("merge profile settings: %w", err)
	}
	defer tx.Rollback(ctx)
	var raw []byte
	err = tx.QueryRow(ctx,
		`select coalesce(settings, '{}'::jsonb) from public.profiles where id = $1 for update`,
		uid,
	).Scan(&raw)
	if err != nil && !database.IsNoRows(err) {
		return nil, fmt.Errorf("get profile settings: %w", err)
	}
	if len(raw) == 0 {
		raw = []byte("{}")
	}
	out, err := merge(json.RawMessage(raw))
	if err != nil {
		return nil, err
	}
	var obj map[string]any
	if err := json.Unmarshal(out, &obj); err != nil {
		return nil, fmt.Errorf("settings must be a JSON object: %w", err)
	}
	if _, err := tx.Exec(ctx,
		`update public.profiles set settings = $1::jsonb, updated_at = now() where id = $2`,
		[]byte(out),
		uid,
	); err != nil {
		return nil, fmt.Errorf("set profile settings: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("merge profile settings: %w", err)
	}
	return out, nil
}

var _ settingsMerger = (*Repository)(nil)

// OpenAIKeyStatus returns whether a key is configured and a display hint.

func (r *Repository) OpenAIKeyStatus(ctx context.Context, profileID string) (OpenAIKeyIntegrationStatus, error) {
	key, ok, err := r.GetOpenAIKeyForProfile(ctx, profileID)
	if err != nil {
		return OpenAIKeyIntegrationStatus{}, err
	}
	if !ok || key == "" {
		return OpenAIKeyIntegrationStatus{Configured: false}, nil
	}
	return OpenAIKeyIntegrationStatus{
		Configured: true,
		Hint:       crypto.OpenAIKeyHint(key),
	}, nil
}

func (r *Repository) GetOpenAIKeyForProfile(ctx context.Context, profileID string) (string, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", false, err
	}
	row, err := r.q.GetProfileOpenAIKeyEnc(ctx, uid)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	if len(row) == 0 {
		return "", false, nil
	}
	plain, err := crypto.DecryptSecretScoped(row, aiCredentialScope(database.PgUUIDString(uid), "openai"))
	if err != nil {
		return "", false, err
	}
	return plain, true, nil
}
