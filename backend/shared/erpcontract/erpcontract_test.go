package erpcontract

import (
	"context"
	"errors"
	"net/http"
	"testing"
)

func TestProviderRegistryDefaultsToNotCompiledAndSwapsCleanly(t *testing.T) {
	restore := SwapProviderForTest(nil)
	defer restore()

	if HasProvider() {
		t.Fatalf("HasProvider() = true after clearing, want false")
	}
	if _, err := Open(context.Background(), Options{}); !errors.Is(err, ErrNotCompiled) {
		t.Fatalf("Open() error = %v, want ErrNotCompiled", err)
	}

	called := false
	RegisterProvider(func(_ context.Context, opts Options) (Runtime, error) {
		called = true
		if opts.AppEnv != "test" {
			t.Fatalf("opts.AppEnv = %q, want test", opts.AppEnv)
		}
		return nil, nil
	})
	if !HasProvider() {
		t.Fatalf("HasProvider() = false after RegisterProvider, want true")
	}
	if _, err := Open(context.Background(), Options{AppEnv: "test"}); err != nil {
		t.Fatalf("Open() unexpected error = %v", err)
	}
	if !called {
		t.Fatalf("registered provider opener was not called")
	}
}

func TestPadIdentityAccessError(t *testing.T) {
	cases := []struct {
		name       string
		id         *PadIdentity
		wantStatus int
	}{
		{name: "nil", id: nil, wantStatus: http.StatusUnauthorized},
		{name: "anonymous", id: &PadIdentity{IsAnonymous: true}, wantStatus: http.StatusUnauthorized},
		{name: "suspended", id: &PadIdentity{Email: "a@b.com", EmailVerified: true, IsSuspended: true}, wantStatus: http.StatusForbidden},
		{name: "impersonating", id: &PadIdentity{Email: "a@b.com", EmailVerified: true, IsImpersonating: true}, wantStatus: http.StatusForbidden},
		{name: "blank email", id: &PadIdentity{Email: "   ", EmailVerified: true}, wantStatus: http.StatusForbidden},
		{name: "unverified member", id: &PadIdentity{Email: "a@b.com", EmailVerified: false}, wantStatus: http.StatusForbidden},
		{name: "unverified platform owner allowed", id: &PadIdentity{Email: "a@b.com", IsPlatformOwner: true}, wantStatus: 0},
		{name: "verified member allowed", id: &PadIdentity{Email: "a@b.com", EmailVerified: true}, wantStatus: 0},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := tc.id.AccessError()
			if tc.wantStatus == 0 {
				if err != nil {
					t.Fatalf("AccessError() = %v, want nil", err)
				}
				return
			}
			if err == nil || err.Status != tc.wantStatus {
				t.Fatalf("AccessError() = %v, want status %d", err, tc.wantStatus)
			}
		})
	}
}

func TestHelpers(t *testing.T) {
	if got := LearnCourseCode(" algorithms "); got != "LEARN:algorithms" {
		t.Fatalf("LearnCourseCode = %q, want LEARN:algorithms", got)
	}
	if got := RefundExternalRef(" ch_123 "); got != "refund:ch_123" {
		t.Fatalf("RefundExternalRef = %q, want refund:ch_123", got)
	}
	if !AdministersRole(" Company_Admin ") || AdministersRole("member") {
		t.Fatalf("AdministersRole unexpected result")
	}
	if (&ClientError{Status: 400, Message: "bad input"}).Error() != "bad input" {
		t.Fatalf("ClientError.Error() mismatch")
	}
}
