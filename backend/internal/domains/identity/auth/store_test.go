package auth

import (
	"strings"
	"testing"
)

func TestAuthAdvisoryLockKeyIsTextSafeAndUnambiguous(t *testing.T) {
	left := authAdvisoryLockKey("ab", "c")
	right := authAdvisoryLockKey("a", "bc")
	if left == right {
		t.Fatalf("advisory lock keys collided: %q", left)
	}
	for _, r := range left + right {
		if r == 0 {
			t.Fatal("advisory lock key contains a PostgreSQL-invalid NUL")
		}
	}
}

func TestNormalizeExternalIdentityRejectsUnverifiedOrAmbiguousSubjects(t *testing.T) {
	for _, identity := range []ExternalIdentity{
		{Provider: "google", Subject: "google-sub", Email: "user@example.com"},
		{Provider: "google", Subject: "google-sub", Email: strings.Repeat("a", 255), EmailVerified: true},
		{Provider: "google", Subject: " google-sub", Email: "user@gmail.com", EmailVerified: true},
		{Provider: "phone", Subject: "+15125550100", PhoneE164: "+15125550100"},
		{Provider: "phone", Subject: "+15125550101", PhoneE164: "+15125550100", PhoneVerified: true},
		{Provider: "phone", Subject: "15125550100", PhoneE164: "15125550100", PhoneVerified: true},
	} {
		if normalized, err := normalizeExternalIdentity(identity); err == nil {
			t.Fatalf("accepted invalid identity %#v as %#v", identity, normalized)
		}
	}

	valid := ExternalIdentity{
		Provider: " PHONE ", Subject: "+15125550100", PhoneE164: "+15125550100", PhoneVerified: true,
	}
	if normalized, err := normalizeExternalIdentity(valid); err != nil || normalized.Provider != "phone" {
		t.Fatalf("normalizeExternalIdentity() = %#v, %v", normalized, err)
	}

	github := ExternalIdentity{
		Provider: "github", Subject: "12345", Email: "dev@example.com", EmailVerified: true,
	}
	if normalized, err := normalizeExternalIdentity(github); err != nil || normalized.Provider != "github" {
		t.Fatalf("normalizeExternalIdentity(github) = %#v, %v", normalized, err)
	}
	if _, err := normalizeExternalIdentity(ExternalIdentity{
		Provider: "github", Subject: "12345", Email: "dev@example.com",
	}); err == nil {
		t.Fatal("accepted unverified GitHub email")
	}
}
