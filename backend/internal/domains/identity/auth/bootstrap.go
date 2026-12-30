package auth

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strings"

	"golang.org/x/crypto/bcrypt"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	platformAdminPasswordMinLen = 8

	seededTestUserCount  = 20
	seededTestUserDomain = "linearbits.com"
	//nolint:gosec // G101: environment variable name, not a credential.
	seededTestUserPasswordEnv    = "SEED_TEST_USER_PASSWORD"
	seededTestUserPasswordMinLen = 8
)

// test1@linearbits.com .. test20@linearbits.com. test0 / test21 / test01 are not reserved.
var seededTestEmailPattern = regexp.MustCompile(`^test([1-9]|1[0-9]|20)@linearbits\.com$`)

// AdminBootstrapStore is the slice of the profile store boot uses to claim
// the platform admin account.
type AdminBootstrapStore interface {
	ProfileByEmail(ctx context.Context, email string) (*identitykit.Profile, string, error)
	CreateEmailUser(ctx context.Context, email, passwordHash, displayName string) (*identitykit.GuestSession, error)
	MarkEmailVerifiedByEmail(ctx context.Context, email string) error
	ProfileWithAuthFields(ctx context.Context, id string) (*identitykit.Profile, identitykit.AuthFields, error)
	PromoteAdmin(ctx context.Context, email string) (bool, error)
}

// SeededTestUserStore is the slice of the profile store boot uses to keep the
// reserved QA accounts.
type SeededTestUserStore interface {
	ProfileByEmail(ctx context.Context, email string) (*identitykit.Profile, string, error)
	CreatePasswordUser(ctx context.Context, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error)
	UpdatePasswordHashByID(ctx context.Context, profileID, passwordHash string) error
	MarkTestByEmail(ctx context.Context, email string) (bool, error)
	MarkEmailVerifiedByEmail(ctx context.Context, email string) error
}

// BootstrapPlatformAdmin ensures the configured platform admin exists when
// PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD are both set.
//
// Password is applied only when creating a new account (G009) — existing
// admins are not re-hashed from env on every boot. Email-only promotion
// without a password is refused (G008).
func BootstrapPlatformAdmin(ctx context.Context, profiles AdminBootstrapStore) {
	if profiles == nil {
		return
	}

	admin := config.LoadPlatformAdmin()
	email := admin.Email
	if email == "" {
		return
	}
	if !ValidEmail(email) {
		slog.WarnContext(ctx, "app: admin bootstrap warning: invalid PLATFORM_ADMIN_EMAIL")
		return
	}
	if email != identitykit.ConfiguredPlatformAdminEmail() {
		slog.WarnContext(ctx, "app: admin bootstrap skipped: PLATFORM_ADMIN_EMAIL must match the configured admin domain")
		return
	}

	password := admin.Password
	if password == "" {
		slog.WarnContext(ctx, "app: admin bootstrap skipped: PLATFORM_ADMIN_PASSWORD is required with PLATFORM_ADMIN_EMAIL")
		return
	}

	if len(password) < platformAdminPasswordMinLen {
		slog.WarnContext(ctx, "app: admin bootstrap warning: PLATFORM_ADMIN_PASSWORD must be at least 8 characters")
		return
	}

	displayName := admin.DisplayName
	if displayName == "" {
		displayName = strings.Split(email, "@")[0]
	}

	p, _, err := profiles.ProfileByEmail(ctx, email)
	if err != nil {
		slog.WarnContext(ctx, "app: admin bootstrap warning", "error", err)
		return
	}

	if p == nil {
		hash, err := bcrypt.GenerateFromPassword([]byte(password), bcryptCost)
		if err != nil {
			slog.WarnContext(ctx, "app: admin bootstrap warning: could not hash password", "error", err)
			return
		}
		if _, err := profiles.CreateEmailUser(ctx, email, string(hash), displayName); err != nil {
			slog.WarnContext(ctx, "app: admin bootstrap warning: could not create admin account", "error", err)
			return
		}
		// Without this the activation gate refuses every admin write on a
		// deployment that sends mail, and the bootstrap admin is the account
		// meant to configure that deployment.
		if err := profiles.MarkEmailVerifiedByEmail(ctx, email); err != nil {
			slog.WarnContext(ctx, "app: admin bootstrap warning: could not mark admin email verified", "error", err)
		}
		slog.InfoContext(ctx, "app: platform admin account created for", "email", email)
	} else if !p.IsAdmin {
		// Anyone can sign up with an address before the operator sets it here.
		// Promoting an existing account is only safe once that account has
		// proved it owns the address; otherwise the squatter becomes admin.
		_, fields, err := profiles.ProfileWithAuthFields(ctx, p.ID)
		if err != nil {
			slog.WarnContext(ctx, "app: admin bootstrap warning", "error", err)
			return
		}
		if fields.EmailVerifiedAt == nil {
			slog.WarnContext(ctx, "app: admin bootstrap skipped: existing account for PLATFORM_ADMIN_EMAIL has not verified its email", "email", email)
			return
		}
	}

	ok, err := profiles.PromoteAdmin(ctx, email)
	if err != nil {
		slog.WarnContext(ctx, "app: admin bootstrap warning", "error", err)
		return
	}
	if !ok {
		slog.WarnContext(ctx, "app: admin bootstrap warning", "error", fmt.Sprintf("admin flag not set for %s", email))
		return
	}
	slog.InfoContext(ctx, "app: admin granted for", "email", email)
}

// SeededTestUserEmails returns the reserved QA logins created on every boot.
func SeededTestUserEmails() []string {
	out := make([]string, 0, seededTestUserCount)
	for i := 1; i <= seededTestUserCount; i++ {
		out = append(out, fmt.Sprintf("test%d@%s", i, seededTestUserDomain))
	}
	return out
}

// IsSeededTestEmail reports whether signup must not claim a reserved QA address.
func IsSeededTestEmail(email string) bool {
	return seededTestEmailPattern.MatchString(strings.ToLower(strings.TrimSpace(email)))
}

// SeededTestUsersForbidden reports an explicit production runtime. Railway
// preview/development still has RAILWAY_ENVIRONMENT_ID, so that alone is not
// enough — only APP_ENV/GO_ENV/ENVIRONMENT/RAILWAY_ENVIRONMENT_NAME = prod.
func SeededTestUsersForbidden() bool {
	return config.IsNamedProduction()
}

// BootstrapSeededTestUsers creates test1@linearbits.com .. test20@linearbits.com
// when SEED_TEST_USER_PASSWORD is set. Production boots refuse this env.
func BootstrapSeededTestUsers(ctx context.Context, profiles SeededTestUserStore) {
	if profiles == nil {
		return
	}

	password := config.LoadPlatformAdmin().SeedTestUserPassword
	if SeededTestUsersForbidden() {
		if password != "" {
			slog.ErrorContext(ctx, "app: SEED_TEST_USER_PASSWORD is forbidden in production; refusing to seed QA accounts")
		}
		return
	}
	if password == "" {
		slog.WarnContext(ctx, "app: seeded test users skipped: SEED_TEST_USER_PASSWORD is required")
		return
	}
	if len(password) < seededTestUserPasswordMinLen {
		slog.WarnContext(ctx, "app: seeded test users skipped: SEED_TEST_USER_PASSWORD must be at least 8 characters")
		return
	}
	if len(password) > 72 {
		slog.WarnContext(ctx, "app: seeded test users skipped: SEED_TEST_USER_PASSWORD must be at most 72 bytes")
		return
	}

	var passwordHash string
	hashOnce := func() (string, error) {
		if passwordHash != "" {
			return passwordHash, nil
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(password), bcryptCost)
		if err != nil {
			return "", err
		}
		passwordHash = string(hash)
		return passwordHash, nil
	}

	created := 0
	existing := make([]seededTestExistingUser, 0, seededTestUserCount)
	for i := 1; i <= seededTestUserCount; i++ {
		email := fmt.Sprintf("test%d@%s", i, seededTestUserDomain)
		username := fmt.Sprintf("test%d", i)
		displayName := fmt.Sprintf("Test %d", i)
		didCreate, found := ensureSeededTestUser(ctx, profiles, email, username, displayName, hashOnce)
		if didCreate {
			created++
			continue
		}
		if found != nil {
			existing = append(existing, *found)
		}
	}

	updated := syncSeededTestUserPasswords(ctx, profiles, existing, password, hashOnce)
	slog.InfoContext(ctx, "app: seeded test users ready",
		"count", seededTestUserCount, "created", created, "passwordUpdated", updated)
}

type seededTestExistingUser struct {
	id   string
	hash string
}

func ensureSeededTestUser(
	ctx context.Context,
	profiles SeededTestUserStore,
	email, username, displayName string,
	hashOnce func() (string, error),
) (created bool, existing *seededTestExistingUser) {
	p, existingHash, err := profiles.ProfileByEmail(ctx, email)
	if err != nil {
		slog.WarnContext(ctx, "app: seeded test user lookup failed", "email", email, "error", err)
		return false, nil
	}

	if p == nil {
		hash, err := hashOnce()
		if err != nil {
			slog.WarnContext(ctx, "app: seeded test users skipped: could not hash password", "error", err)
			return false, nil
		}
		if err := createSeededTestUser(ctx, profiles, email, username, displayName, hash); err != nil {
			if !errors.Is(err, identitykit.ErrEmailTaken) {
				slog.WarnContext(ctx, "app: seeded test user create failed", "email", email, "error", err)
				return false, nil
			}
			p, existingHash, err = profiles.ProfileByEmail(ctx, email)
			if err != nil || p == nil {
				slog.WarnContext(ctx, "app: seeded test user create failed", "email", email, "error", err)
				return false, nil
			}
		} else {
			activateSeededTestUser(ctx, profiles, email)
			return true, nil
		}
	}

	activateSeededTestUser(ctx, profiles, email)
	return false, &seededTestExistingUser{id: p.ID, hash: existingHash}
}

func activateSeededTestUser(ctx context.Context, profiles SeededTestUserStore, email string) {
	marked, err := profiles.MarkTestByEmail(ctx, email)
	if err != nil || !marked {
		slog.WarnContext(ctx, "app: seeded test user mark failed", "email", email, "error", err)
		return
	}
	if err := profiles.MarkEmailVerifiedByEmail(ctx, email); err != nil {
		slog.WarnContext(ctx, "app: seeded test user activation failed", "email", email, "error", err)
	}
}

func syncSeededTestUserPasswords(
	ctx context.Context,
	profiles SeededTestUserStore,
	existing []seededTestExistingUser,
	password string,
	hashOnce func() (string, error),
) int {
	pending := make([]seededTestExistingUser, 0, len(existing))
	for _, user := range existing {
		if seededTestPasswordNeedsSync(user.hash, password) {
			pending = append(pending, user)
		}
	}
	if len(pending) == 0 {
		return 0
	}
	hash, err := hashOnce()
	if err != nil {
		slog.WarnContext(ctx, "app: seeded test users skipped: could not hash password", "error", err)
		return 0
	}
	updated := 0
	for _, user := range pending {
		if err := profiles.UpdatePasswordHashByID(ctx, user.id, hash); err != nil {
			slog.WarnContext(ctx, "app: seeded test user password sync failed", "id", user.id, "error", err)
			continue
		}
		updated++
	}
	return updated
}

func createSeededTestUser(ctx context.Context, profiles SeededTestUserStore, email, username, displayName, passwordHash string) error {
	if _, err := profiles.CreatePasswordUser(ctx, email, username, passwordHash, displayName); err != nil {
		if errors.Is(err, identitykit.ErrUsernameTaken) {
			_, err = profiles.CreatePasswordUser(ctx, email, "", passwordHash, displayName)
		}
		return err
	}
	return nil
}

func seededTestPasswordNeedsSync(existingHash, password string) bool {
	return existingHash == "" || bcrypt.CompareHashAndPassword([]byte(existingHash), []byte(password)) != nil
}
