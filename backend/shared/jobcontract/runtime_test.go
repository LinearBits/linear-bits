package jobcontract

import (
	"errors"
	"testing"
	"time"
)

func TestProviderRegistrationAndSwap(t *testing.T) {
	restore := SwapProviderForTest(nil)
	defer restore()

	if HasProvider() {
		t.Fatal("expected HasProvider=false when cleared")
	}
	if _, err := Open(Deps{}, Config{}); !errors.Is(err, ErrNotCompiled) {
		t.Fatalf("Open() err = %v, want ErrNotCompiled", err)
	}

	called := false
	RegisterProvider(func(deps Deps, cfg Config) Runtime {
		called = true
		return nil
	})
	if !HasProvider() {
		t.Fatal("expected HasProvider=true after RegisterProvider")
	}
	if _, err := Open(Deps{}, Config{}); err != nil {
		t.Fatalf("Open() err = %v", err)
	}
	if !called {
		t.Fatal("expected registered opener to be called")
	}
}

func TestProfileCapabilities(t *testing.T) {
	owner := &Profile{ID: "1", AdminRole: RoleOwner}
	if !owner.IsAdminTier() || !owner.HasStaffEntitlements() || !owner.CanManageJobSources() {
		t.Fatal("owner should hold admin tier, staff entitlements, and job source management")
	}
	admin := &Profile{ID: "2", AdminRole: RoleAdmin, AdminModules: map[string]string{ModuleConfig: GrantManage}}
	if !admin.IsAdminTier() || !admin.CanManageJobSources() {
		t.Fatal("admin with config:manage should manage job sources")
	}
	viewOnlyAdmin := &Profile{ID: "3", AdminRole: RoleAdmin, AdminModules: map[string]string{ModuleConfig: GrantView}}
	if viewOnlyAdmin.CanManageJobSources() {
		t.Fatal("view-only config admin must not manage job sources")
	}
	member := &Profile{ID: "4", AccountStatus: "suspended"}
	if member.IsAdminTier() || !member.IsSuspended() {
		t.Fatal("suspended member flags mismatch")
	}
}

func TestEffectivePlanIDAtAndScopes(t *testing.T) {
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	past := now.Add(-time.Hour)
	future := now.Add(time.Hour)

	if got := EffectivePlanIDAt("pro", "active", nil, now); got != "pro" {
		t.Fatalf("active pro = %q", got)
	}
	if got := EffectivePlanIDAt("pro", "comp", &past, now); got != "free" {
		t.Fatalf("expired comp = %q", got)
	}
	if got := EffectivePlanIDAt("pro", "past_due", &future, now); got != "pro" {
		t.Fatalf("in-grace past_due = %q", got)
	}
	if got := AIApplySitePasswordScope("p1"); got != "jobs/ai-apply/p1/default-password" {
		t.Fatalf("password scope = %q", got)
	}
	if got := AIApplySiteAccountScope("p1", "workday:acme"); got != "jobs/ai-apply/p1/site/workday:acme" {
		t.Fatalf("site scope = %q", got)
	}
}
