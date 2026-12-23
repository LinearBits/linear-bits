package profile

import (
	"errors"
	"fmt"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

func TestPersistedAdminIdentityRequiresCompanyEmail(t *testing.T) {
	t.Setenv("PLATFORM_ADMIN_EMAIL", identitykit.PlatformAdminEmail)
	for _, tc := range []struct {
		name, email, role string
		isAdmin           bool
		wantRole          string
	}{
		{"canonical owner", identitykit.PlatformAdminEmail, identitykit.RoleOwner, true, identitykit.RoleOwner},
		{"other owner", "other@linearbits.com", identitykit.RoleOwner, true, ""},
		{"company admin", "staff@linearbits.com", identitykit.RoleAdmin, false, identitykit.RoleAdmin},
		{"outside admin", "staff@example.com", identitykit.RoleAdmin, false, ""},
		{"legacy outside flag", "staff@example.com", "", true, ""},
		{"missing email", "", identitykit.RoleAdmin, false, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			row := sqlcgen.GetProfileByIDRow{
				ID:        "00000000-0000-4000-8000-000000000001",
				Email:     pgtype.Text{String: tc.email, Valid: tc.email != ""},
				AdminRole: pgtype.Text{String: tc.role, Valid: tc.role != ""},
				IsAdmin:   tc.isAdmin,
			}
			got := profileFromIDRow(row)
			if role := got.ResolvedAdminRole(); role != tc.wantRole {
				t.Fatalf("role=%q, want %q", role, tc.wantRole)
			}
		})
	}
}

func TestConfiguredPlatformAdminEmailRequiresCompanyAddress(t *testing.T) {
	for _, tc := range []struct {
		configured string
		want       string
	}{
		{"", ""},
		{"outside@example.com", ""},
		{"owner@sub.linearbits.com", ""},
		{"owner@linearbits.com", "owner@linearbits.com"},
		{" Owner@LinearBits.com ", "owner@linearbits.com"},
		{"owner+alias@linearbits.com", "owner+alias@linearbits.com"},
		{"bad address@linearbits.com", ""},
	} {
		t.Setenv("PLATFORM_ADMIN_EMAIL", tc.configured)
		if got := identitykit.ConfiguredPlatformAdminEmail(); got != tc.want {
			t.Errorf("ConfiguredPlatformAdminEmail() = %q, want %q", got, tc.want)
		}
	}
}

func TestPersistedOwnerUsesConfiguredEmail(t *testing.T) {
	t.Setenv("PLATFORM_ADMIN_EMAIL", "selected-owner@linearbits.com")
	for _, tc := range []struct {
		email string
		want  string
	}{
		{"selected-owner@linearbits.com", identitykit.RoleOwner},
		{identitykit.PlatformAdminEmail, ""},
	} {
		row := sqlcgen.GetProfileByIDRow{
			ID:        "00000000-0000-4000-8000-000000000001",
			Email:     pgtype.Text{String: tc.email, Valid: true},
			AdminRole: pgtype.Text{String: identitykit.RoleOwner, Valid: true},
			IsAdmin:   true,
		}
		profile := profileFromIDRow(row)
		if got := profile.ResolvedAdminRole(); got != tc.want {
			t.Errorf("role for configured case = %q, want %q", got, tc.want)
		}
	}
}

func TestNewRepository(t *testing.T) {
	repo := NewRepository(nil, testPrivacyPlan(t))
	if repo == nil {
		t.Errorf("expected non-nil repository")
	}
}

func TestSignupConflictMapsUniqueViolationByConstraint(t *testing.T) {
	violation := func(constraint string) error {
		return fmt.Errorf("create profile: %w", &pgconn.PgError{Code: "23505", ConstraintName: constraint})
	}
	cases := []struct {
		name string
		err  error
		want error
	}{
		{"email index", violation("profiles_email_ci_idx"), identitykit.ErrEmailTaken},
		{"username index", violation("profiles_username_ci_idx"), identitykit.ErrUsernameTaken},
		{"room code collision", violation("profiles_personal_room_code_key"), nil},
		{"other postgres error", &pgconn.PgError{Code: "23503", ConstraintName: "profiles_email_ci_idx"}, nil},
		{"plain error", errors.New("email already registered"), nil},
		{"nil", nil, nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := signupConflict(tc.err); got != tc.want {
				t.Fatalf("signupConflict = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestIsSecretsEncryptionUnavailableSeesWrappedError(t *testing.T) {
	if !IsSecretsEncryptionUnavailable(fmt.Errorf("save integration: %w", errSecretsEncryptionUnavailable)) {
		t.Fatal("wrapped secrets-encryption error was not recognized")
	}
	if IsSecretsEncryptionUnavailable(errors.New("other")) {
		t.Fatal("unrelated error recognized as secrets-encryption error")
	}
}
