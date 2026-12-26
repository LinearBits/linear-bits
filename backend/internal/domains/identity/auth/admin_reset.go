package auth

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// Refusals from IssueAdminPasswordReset, aliased from platform/identitykit.
var (
	ErrAdminResetNotFound        = identitykit.ErrAdminResetNotFound
	ErrAdminResetSuspended       = identitykit.ErrAdminResetSuspended
	ErrAdminResetAnonymized      = identitykit.ErrAdminResetAnonymized
	ErrAdminResetNoEmail         = identitykit.ErrAdminResetNoEmail
	ErrAdminResetNoPassword      = identitykit.ErrAdminResetNoPassword
	ErrAdminResetMailUnavailable = identitykit.ErrAdminResetMailUnavailable
	ErrAdminResetUnavailable     = identitykit.ErrAdminResetUnavailable
	ErrAdminResetTooRecent       = identitykit.ErrAdminResetTooRecent
	ErrAdminResetHourlyCap       = identitykit.ErrAdminResetHourlyCap
)

const (
	// AdminResetCooldown is the minimum gap between two reset links for one
	// account, whichever flow sent the previous one.
	AdminResetCooldown = time.Minute
	// AdminResetsPerHour caps console-sent links per account, across replicas.
	AdminResetsPerHour = 5
	// adminResetUAPrefix marks console-issued token rows so the hourly cap
	// counts only those; the public flow stores the learner's own user agent.
	adminResetUAPrefix = "admin-console"
)

// passwordResetLockKey mirrors profile.authAdvisoryLockKey("password-reset",
// id) — the key ReplacePasswordResetToken locks — so the console's issue and
// the public forgot-password replace exclude each other on one account.
func passwordResetLockKey(profileID string) string {
	var key strings.Builder
	for _, part := range []string{"password-reset", profileID} {
		key.WriteString(strconv.Itoa(len(part)))
		key.WriteByte(':')
		key.WriteString(part)
	}
	return key.String()
}

// IssueAdminPasswordReset mints a reset link for one account and emails it to
// the address on file, the same token, TTL and template the public
// forgot-password flow uses. Unlike that flow it sends synchronously and
// reports why it did not send: the caller is an operator, not an anonymous
// probe. userAgent is stored on the token row as the public flow does.
func (s *Handler) IssueAdminPasswordReset(ctx context.Context, profileID, userAgent string) error {
	if s == nil || s.profiles == nil {
		return ErrAdminResetMailUnavailable
	}
	p, err := s.profiles.ProfileByID(ctx, profileID)
	if err != nil {
		return err
	}
	if p == nil {
		return ErrAdminResetNotFound
	}
	if p.IsAnonymous {
		return ErrAdminResetAnonymized
	}
	if p.IsSuspended() {
		return ErrAdminResetSuspended
	}
	email := strings.TrimSpace(strings.ToLower(p.Email))
	if !ValidEmail(email) {
		return ErrAdminResetNoEmail
	}
	// The hash comes from the email lookup, which is the only read that
	// returns it; a different row behind that address is not this account.
	byEmail, hash, err := s.profiles.ProfileByEmail(ctx, email)
	if err != nil {
		return err
	}
	if byEmail == nil || byEmail.ID != p.ID || hash == "" {
		return ErrAdminResetNoPassword
	}
	if s.mail == nil || !s.mail.Available() {
		return ErrAdminResetMailUnavailable
	}
	base := strings.TrimRight(s.mail.AppBaseURL(), "/")
	if base == "" {
		return ErrAdminResetMailUnavailable
	}
	if s.sqlDB == nil {
		return ErrAdminResetUnavailable
	}
	raw, err := database.NewSessionToken()
	if err != nil {
		return err
	}
	if err := replaceAdminResetToken(ctx, s.sqlDB, p.ID, hashPasswordResetToken(raw),
		clipAdminResetUA(userAgent), time.Now().UTC().Add(passwordResetTTL)); err != nil {
		return err
	}
	if err := s.mail.SendPasswordReset(ctx, email, mail.PasswordResetData{
		ResetURL:  base + "/reset-password?token=" + raw,
		UserName:  strings.TrimSpace(p.DisplayName),
		ExpiresIn: passwordResetExpiresLabel,
	}); err != nil {
		// A link nobody received must not stay redeemable.
		if invErr := s.profiles.InvalidatePasswordResetTokens(context.WithoutCancel(ctx), p.ID); invErr != nil {
			return errors.Join(err, invErr)
		}
		return err
	}
	return nil
}

// RevokeAdminPasswordReset kills every outstanding reset link for an account.
// The console calls it when it cannot record the reset it just sent, so an
// unaudited link is never left live.
func (s *Handler) RevokeAdminPasswordReset(ctx context.Context, profileID string) error {
	if s == nil || s.profiles == nil {
		return nil
	}
	return s.profiles.InvalidatePasswordResetTokens(ctx, profileID)
}

func clipAdminResetUA(userAgent string) string {
	ua := adminResetUAPrefix
	if rest := strings.TrimSpace(strings.ToValidUTF8(userAgent, "")); rest != "" {
		ua += " " + rest
	}
	if len(ua) > 256 {
		ua = strings.ToValidUTF8(ua[:256], "")
	}
	return ua
}

// replaceAdminResetToken is ReplacePasswordResetToken with the rate checks
// inside the same advisory lock, so two operators (or a double click on two
// replicas) cannot both pass a "nothing sent in the last minute" read. The
// public path keeps using the repository method unchanged.
func replaceAdminResetToken(ctx context.Context, db *sql.DB, profileID, tokenHash, userAgent string, expiresAt time.Time) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	id := database.PgUUIDString(uid)
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback() //nolint:errcheck
	if _, err := tx.ExecContext(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, passwordResetLockKey(id)); err != nil {
		return err
	}
	var recent bool
	var adminLastHour int
	if err := tx.QueryRowContext(ctx, `
select
  exists(select 1 from identity.password_reset_tokens
         where profile_id = $1::uuid and created_at > now() - make_interval(secs => $2)),
  (select count(*) from identity.password_reset_tokens
   where profile_id = $1::uuid and created_at > now() - interval '1 hour'
     and user_agent like $3)`,
		id, AdminResetCooldown.Seconds(), adminResetUAPrefix+"%").Scan(&recent, &adminLastHour); err != nil {
		return err
	}
	if recent {
		return ErrAdminResetTooRecent
	}
	if adminLastHour >= AdminResetsPerHour {
		return ErrAdminResetHourlyCap
	}
	if _, err := tx.ExecContext(ctx, `
update identity.password_reset_tokens set used_at = coalesce(used_at, now())
where profile_id = $1::uuid and used_at is null`, id); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `
insert into identity.password_reset_tokens (profile_id, token_hash, expires_at, user_agent)
values ($1::uuid, $2, $3, $4)`, id, tokenHash, expiresAt, userAgent); err != nil {
		return err
	}
	return tx.Commit()
}
