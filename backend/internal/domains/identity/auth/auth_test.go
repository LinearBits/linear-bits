package auth

import (
	"context"
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestValidEmail(t *testing.T) {
	tests := []struct {
		email string
		ok    bool
	}{
		{"you@example.com", true},
		{"  YOU@Example.COM  ", true},
		{"bad", false},
		{"@example.com", false},
		{"you@", false},
		{"you@example", false},
		{"", false},
	}
	for _, tc := range tests {
		if got := ValidEmail(tc.email); got != tc.ok {
			t.Fatalf("ValidEmail(%q) = %v, want %v", tc.email, got, tc.ok)
		}
	}
}

func TestApplyInboxProvisioningSkipsGuestsAndDoesNotPropagateErrors(t *testing.T) {
	h := &Handler{}
	called := ""
	WithApplyInboxProvisioner(func(_ context.Context, profileID string) error {
		called = profileID
		return errors.New("temporary database error")
	})(h)

	h.provisionApplyInbox(context.Background(), &identitykit.Profile{ID: "signed-in"})
	if called != "signed-in" {
		t.Fatalf("provisioned profile = %q", called)
	}

	called = ""
	h.provisionApplyInbox(context.Background(), &identitykit.Profile{ID: "guest", IsAnonymous: true})
	if called != "" {
		t.Fatalf("anonymous profile was provisioned: %q", called)
	}
}
