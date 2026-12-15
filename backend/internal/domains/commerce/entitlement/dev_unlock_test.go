package entitlement

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestDevUnlockActiveRequiresFlagAndDevEnv(t *testing.T) {
	t.Setenv("BILLING_DEV_UNLOCK", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	if entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock off when flag unset")
	}

	t.Setenv("BILLING_DEV_UNLOCK", "1")
	if entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock off when APP_ENV is unset (staging-safe)")
	}

	t.Setenv("APP_ENV", "development")
	if !entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock on for explicit development")
	}

	t.Setenv("APP_ENV", "production")
	if entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock disabled in production")
	}

	t.Setenv("APP_ENV", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "env_abc")
	if entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock disabled on Railway")
	}

	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("APP_ENV", "prod")
	if entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock disabled for the common APP_ENV=prod alias")
	}

	t.Setenv("APP_ENV", "local")
	if !entitlementkit.DevUnlockActive() {
		t.Fatal("expected unlock on for APP_ENV=local")
	}
}

func TestBypassIncludesDevUnlock(t *testing.T) {
	t.Setenv("BILLING_DEV_UNLOCK", "1")
	t.Setenv("APP_ENV", "development")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	if !entitlementkit.Bypass(entitlementkit.ResolveOptions{}) {
		t.Fatal("expected Bypass true when DevUnlockActive")
	}
	t.Setenv("BILLING_DEV_UNLOCK", "")
	if entitlementkit.Bypass(entitlementkit.ResolveOptions{}) {
		t.Fatal("expected Bypass false when unlock off")
	}
	if !entitlementkit.Bypass(entitlementkit.ResolveOptions{IsAdmin: true}) {
		t.Fatal("expected Bypass true for admin")
	}
}
