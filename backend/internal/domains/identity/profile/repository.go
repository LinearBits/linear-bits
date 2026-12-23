package profile

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// signupConflict maps a unique violation on the email or username index
// (profiles_email_ci_idx, profiles_username_ci_idx) to its sentinel. Any other
// error, including a personal room code collision, yields nil.
func signupConflict(err error) error {
	var pgErr *pgconn.PgError
	if !database.IsUniqueViolation(err) || !errors.As(err, &pgErr) {
		return nil
	}
	switch {
	case strings.Contains(pgErr.ConstraintName, "email"):
		return identitykit.ErrEmailTaken
	case strings.Contains(pgErr.ConstraintName, "username"):
		return identitykit.ErrUsernameTaken
	}
	return nil
}

// PlatformAISettingsRepository reads and writes the singleton platform AI
// settings row owned by admin/admin.
type PlatformAISettingsRepository interface {
	GetPlatformAISettings(ctx context.Context) (aikit.PlatformAISettings, error)
	UpdatePlatformAISettings(ctx context.Context, settings aikit.PlatformAISettings) error
}

// PreScrubEmailHook clears domain-owned rows matched only by the account's
// pre-erasure verified email address, inside the erasure transaction.
type PreScrubEmailHook func(ctx context.Context, db Execer, verifiedEmail string) error

type Repository struct {
	db                 *database.DB
	q                  *sqlcgen.Queries
	plan               *privacy.Registry
	legacyJobsPrivacy  *LegacyJobsPrivacy
	platformAISettings PlatformAISettingsRepository
	preScrubEmailHooks []PreScrubEmailHook
	ownershipPorts
}

// RepositoryOption configures optional Repository dependencies at construction time.
type RepositoryOption func(*Repository)

// WithPlatformAISettingsStore wires the admin-owned platform AI settings store.
func WithPlatformAISettingsStore(store PlatformAISettingsRepository) RepositoryOption {
	return func(r *Repository) { r.platformAISettings = store }
}

// WithPreScrubEmailHook appends a pre-erasure hook that receives the account's
// verified email address before public.profiles clears it.
func WithPreScrubEmailHook(hook PreScrubEmailHook) RepositoryOption {
	return func(r *Repository) {
		if hook != nil {
			r.preScrubEmailHooks = append(r.preScrubEmailHooks, hook)
		}
	}
}

// NewRepository reads and writes accounts through db. plan is the
// account-data plan erasure and the export run; without one, both refuse.
func NewRepository(db *database.DB, plan *privacy.Registry, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool()), plan: plan}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

var errSecretsEncryptionUnavailable = &secretsEncryptionError{}

type secretsEncryptionError struct{}

func (e *secretsEncryptionError) Error() string {
	return "secret encryption not configured"
}

func IsSecretsEncryptionUnavailable(err error) bool {
	var target *secretsEncryptionError
	return errors.As(err, &target)
}

func (r *Repository) CreateGuest(ctx context.Context) (*identitykit.GuestSession, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	const maxAttempts = 8
	for attempt := 0; attempt < maxAttempts; attempt++ {
		code, err := database.NewPersonalRoomCode()
		if err != nil {
			return nil, err
		}
		row, err := r.q.CreateGuestProfile(ctx, sqlcgen.CreateGuestProfileParams{
			SessionToken:     pgtype.Text{String: token, Valid: true},
			PersonalRoomCode: pgtype.Text{String: code, Valid: true},
		})
		if err == nil {
			p := profileFromCreateGuestRow(row)
			return &identitykit.GuestSession{ProfileID: p.ID, SessionToken: token, Profile: p}, nil
		}
		if database.IsUniqueViolation(err) {
			continue
		}
		return nil, err
	}
	return nil, fmt.Errorf("could not allocate personal room code")
}

func (r *Repository) CreateEmailUser(ctx context.Context, email, passwordHash, displayName string) (*identitykit.GuestSession, error) {
	return r.CreatePasswordUser(ctx, email, "", passwordHash, displayName)
}

func (r *Repository) CreatePasswordUser(ctx context.Context, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	email = strings.TrimSpace(strings.ToLower(email))
	username = strings.TrimSpace(strings.ToLower(username))
	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		displayName = strings.Split(email, "@")[0]
	}
	const maxAttempts = 8
	for attempt := 0; attempt < maxAttempts; attempt++ {
		code, err := database.NewPersonalRoomCode()
		if err != nil {
			return nil, err
		}
		row, err := r.q.CreateEmailProfile(ctx, sqlcgen.CreateEmailProfileParams{
			SessionToken:     pgtype.Text{String: token, Valid: true},
			PersonalRoomCode: pgtype.Text{String: code, Valid: true},
			Email:            pgtype.Text{String: email, Valid: true},
			Username:         pgtype.Text{String: username, Valid: username != ""},
			PasswordHash:     pgtype.Text{String: passwordHash, Valid: true},
			DisplayName:      displayName,
		})
		if err == nil {
			p := profileFromCreateEmailRow(row)
			return &identitykit.GuestSession{ProfileID: p.ID, SessionToken: token, Profile: p}, nil
		}
		if conflict := signupConflict(err); conflict != nil {
			return nil, conflict
		}
		if database.IsUniqueViolation(err) {
			continue
		}
		return nil, err
	}
	return nil, fmt.Errorf("could not allocate personal room code")
}

// UpgradeGuestToPasswordUser turns the caller's own anonymous profile into an
// email/password account in place. Returns ErrGuestNotUpgradable when the id is
// missing or no longer anonymous so callers fall back to creating a profile.
func (r *Repository) UpgradeGuestToPasswordUser(ctx context.Context, guestProfileID, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error) {
	uid, err := database.ParseUUID(strings.TrimSpace(guestProfileID))
	if err != nil {
		return nil, identitykit.ErrGuestNotUpgradable
	}
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	email = strings.TrimSpace(strings.ToLower(email))
	username = strings.TrimSpace(strings.ToLower(username))
	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		displayName = strings.Split(email, "@")[0]
	}
	row, err := r.q.UpgradeGuestToEmailProfile(ctx, sqlcgen.UpgradeGuestToEmailProfileParams{
		SessionToken: pgtype.Text{String: token, Valid: true},
		Email:        pgtype.Text{String: email, Valid: true},
		Username:     pgtype.Text{String: username, Valid: username != ""},
		PasswordHash: pgtype.Text{String: passwordHash, Valid: true},
		DisplayName:  displayName,
		ID:           uid,
	})
	if err != nil {
		if database.IsNoRows(err) {
			return nil, identitykit.ErrGuestNotUpgradable
		}
		if conflict := signupConflict(err); conflict != nil {
			return nil, conflict
		}
		return nil, err
	}
	p := profileFromUpgradeGuestRow(row)
	return &identitykit.GuestSession{ProfileID: p.ID, SessionToken: token, Profile: p}, nil
}

func profileFromUpgradeGuestRow(row sqlcgen.UpgradeGuestToEmailProfileRow) identitykit.Profile {
	return profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
}

func profileFromIDRow(row sqlcgen.GetProfileByIDRow) identitykit.Profile {
	p := profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
	p.IsTest = row.IsTest
	return p
}

func profileFromUpdateRow(row sqlcgen.UpdateProfileRow) identitykit.Profile {
	return profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
}

func profileFromRotateRow(row sqlcgen.RotateSessionTokenRow) identitykit.Profile {
	return profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
}

func profileFromListRow(row sqlcgen.ListProfilesByIDsRow) identitykit.Profile {
	return profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
}

func profileFromCommon(
	id, displayName, avatarSeed string,
	personalRoomCode, email, username pgtype.Text,
	isAdmin, isAnonymous bool,
	adminRole pgtype.Text,
	xp int32,
	level pgtype.Int4,
	planID, subscriptionStatus string,
	currentPeriodEnd, companyAccessUntil pgtype.Timestamptz,
	accountStatus string,
	suspendedAt pgtype.Timestamptz,
	suspensionReason pgtype.Text,
	suspendedByProfileID string,
	createdAt, updatedAt pgtype.Timestamptz,
) identitykit.Profile {
	p := identitykit.Profile{
		ID:                   id,
		DisplayName:          displayName,
		AvatarSeed:           avatarSeed,
		IsAdmin:              isAdmin,
		IsAnonymous:          isAnonymous,
		XP:                   int(xp),
		PlanID:               normalizePlanID(planID),
		SubscriptionStatus:   normalizeSubscriptionStatus(subscriptionStatus),
		AccountStatus:        normalizeAccountStatus(accountStatus),
		SuspendedByProfileID: suspendedByProfileID,
	}
	if adminRole.Valid {
		p.AdminRole = adminRole.String
	}
	if personalRoomCode.Valid {
		p.PersonalRoomCode = personalRoomCode.String
	}
	if email.Valid {
		p.Email = email.String
	}
	adminDomains := identitykit.PlatformAdminEmailDomains()
	if !identitykit.AdminEmailAllowed(p.Email, adminDomains) ||
		(p.AdminRole == identitykit.RoleOwner && !strings.EqualFold(p.Email, identitykit.ConfiguredPlatformAdminEmail())) {
		p.AdminRole = ""
		p.IsAdmin = false
	} else if p.ResolvedAdminRole() != "" {
		p.AdminEmailDomain = adminDomains[0]
	}
	if username.Valid {
		p.Username = username.String
	}
	if level.Valid {
		p.Level = int(level.Int32)
	}
	if currentPeriodEnd.Valid {
		t := currentPeriodEnd.Time
		p.CurrentPeriodEnd = &t
	}
	if companyAccessUntil.Valid {
		applyCompanySeat(&p, companyAccessUntil.Time, time.Now().UTC())
	}
	if suspendedAt.Valid {
		t := suspendedAt.Time
		p.SuspendedAt = &t
	}
	if suspensionReason.Valid {
		p.SuspensionReason = suspensionReason.String
	}
	if createdAt.Valid {
		p.CreatedAt = createdAt.Time
	}
	if updatedAt.Valid {
		p.UpdatedAt = updatedAt.Time
	}
	return p
}

// applyCompanySeat gives p the Pro access of a live company seat. Every profile
// read goes through it, so a seat reaches each feature the way a plan does.
func applyCompanySeat(p *identitykit.Profile, until, now time.Time) {
	if !planaccess.SeatLive(&until, now) {
		return
	}
	p.CompanyAccessUntil = &until
	p.PlanID, p.SubscriptionStatus, p.CurrentPeriodEnd = planaccess.WithCompanySeat(
		p.PlanID, p.SubscriptionStatus, p.CurrentPeriodEnd, &until, now)
}

func normalizeAccountStatus(status string) string {
	if strings.EqualFold(strings.TrimSpace(status), "suspended") {
		return "suspended"
	}
	return "active"
}

func normalizePlanID(planID string) string {
	switch strings.TrimSpace(strings.ToLower(planID)) {
	case "starter":
		return "starter"
	case "pro":
		return "pro"
	default:
		return "free"
	}
}

func normalizeSubscriptionStatus(status string) string {
	s := strings.TrimSpace(strings.ToLower(status))
	if s == "" {
		return "none"
	}
	return s
}

func (r *Repository) ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	row, err := r.q.GetProfileByID(ctx, uid)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p := profileFromIDRow(row)
	return &p, nil
}

// ProfileWithAuthFields is ProfileByID plus the session epoch, admin module
// grants and email verification, in one round trip. A missing row is a nil
// profile and zero AuthFields, matching ProfileByID + SessionEpoch.
func (r *Repository) ProfileWithAuthFields(ctx context.Context, id string) (*identitykit.Profile, identitykit.AuthFields, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, identitykit.AuthFields{}, err
	}
	row, err := r.q.GetProfileWithAuthFieldsByID(ctx, uid)
	if database.IsNoRows(err) {
		return nil, identitykit.AuthFields{}, nil
	}
	if err != nil {
		return nil, identitykit.AuthFields{}, err
	}
	p := profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
	p.IsTest = row.IsTest
	fields := identitykit.AuthFields{SessionEpoch: int(row.SessionEpoch), AdminModules: row.AdminModules, TermsVersion: row.TermsVersion}
	if row.EmailVerifiedAt.Valid {
		t := row.EmailVerifiedAt.Time
		fields.EmailVerifiedAt = &t
	}
	return &p, fields, nil
}

// SessionEpoch returns a profile's session epoch. A session is valid only while
// the epoch it was issued at still matches; bumping the epoch revokes them all.
func (r *Repository) SessionEpoch(ctx context.Context, id string) (int, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return 0, err
	}
	var epoch int
	err = r.db.Pool().QueryRow(ctx,
		`select coalesce(session_epoch, 0) from public.profiles where id = $1`, uid,
	).Scan(&epoch)
	if database.IsNoRows(err) {
		return 0, nil
	}
	return epoch, err
}

func (r *Repository) ProfilesByIDs(ctx context.Context, ids []string) ([]identitykit.Profile, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	uuids, err := database.ParseUUIDs(ids)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListProfilesByIDs(ctx, uuids)
	if err != nil {
		return nil, err
	}
	out := make([]identitykit.Profile, len(rows))
	for i, row := range rows {
		out[i] = profileFromListRow(row)
	}
	return out, nil
}

func (r *Repository) UpdateProfile(ctx context.Context, id string, displayName, avatarSeed *string) (*identitykit.Profile, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	row, err := r.q.UpdateProfile(ctx, sqlcgen.UpdateProfileParams{
		ID:          uid,
		DisplayName: database.OptionalText(displayName),
		AvatarSeed:  database.OptionalText(avatarSeed),
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p := profileFromUpdateRow(row)
	return &p, nil
}

func (r *Repository) ProfileByEmail(ctx context.Context, email string) (*identitykit.Profile, string, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	row, err := r.q.GetProfileByEmail(ctx, email)
	if database.IsNoRows(err) {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", err
	}
	p := profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
	passwordHash := ""
	if row.PasswordHash.Valid {
		passwordHash = row.PasswordHash.String
	}
	return &p, passwordHash, nil
}

func (r *Repository) ProfileByIdentifier(ctx context.Context, identifier string) (*identitykit.Profile, string, error) {
	identifier = strings.TrimSpace(strings.ToLower(identifier))
	row, err := r.q.GetProfileByIdentifier(ctx, identifier)
	if database.IsNoRows(err) {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", err
	}
	p := profileFromCommon(
		row.ID, row.DisplayName, row.AvatarSeed, row.PersonalRoomCode, row.Email, row.Username,
		row.IsAdmin, row.IsAnonymous, row.AdminRole, row.Xp, row.Level,
		row.PlanID, row.SubscriptionStatus, row.CurrentPeriodEnd, row.CompanyAccessUntil,
		row.AccountStatus, row.SuspendedAt, row.SuspensionReason, row.SuspendedByProfileID,
		row.CreatedAt, row.UpdatedAt,
	)
	passwordHash := ""
	if row.PasswordHash.Valid {
		passwordHash = row.PasswordHash.String
	}
	return &p, passwordHash, nil
}

func (r *Repository) RotateSessionToken(ctx context.Context, profileID string) (string, *identitykit.Profile, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return "", nil, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", nil, err
	}
	row, err := r.q.RotateSessionToken(ctx, sqlcgen.RotateSessionTokenParams{
		ID:           uid,
		SessionToken: pgtype.Text{String: token, Valid: true},
	})
	if database.IsNoRows(err) {
		return "", nil, nil
	}
	if err != nil {
		return "", nil, err
	}
	p := profileFromRotateRow(row)
	return token, &p, nil
}

func (r *Repository) PromoteAdmin(ctx context.Context, email string) (bool, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	if email == "" || email != identitykit.ConfiguredPlatformAdminEmail() {
		return false, nil
	}
	n, err := r.q.SetAdminByEmail(ctx, email)
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

func (r *Repository) MarkTestByEmail(ctx context.Context, email string) (bool, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	if email == "" {
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `
		update public.profiles
		set is_test = true, updated_at = now()
		where lower(email) = lower($1)`, email)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// MarkEmailVerifiedByEmail records the address as confirmed for operator-owned
// bootstrap accounts (platform admin and reserved non-production QA users).
func (r *Repository) MarkEmailVerifiedByEmail(ctx context.Context, email string) error {
	_, err := r.db.Pool().Exec(ctx, `
		update public.profiles
		set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
		where lower(email) = lower($1)`, strings.TrimSpace(email))
	return err
}

func (r *Repository) UpdatePasswordHashByID(ctx context.Context, profileID, passwordHash string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	n, err := r.q.UpdatePasswordHashByID(ctx, sqlcgen.UpdatePasswordHashByIDParams{
		ID:           uid,
		PasswordHash: pgtype.Text{String: passwordHash, Valid: true},
	})
	if err != nil {
		return err
	}
	if n == 0 {
		return fmt.Errorf("profile not found for %s", profileID)
	}
	return nil
}
