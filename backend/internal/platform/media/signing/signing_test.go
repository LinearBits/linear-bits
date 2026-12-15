package signing

import "testing"

func TestVerifyPrivateURIKeyRollover(t *testing.T) {
	const (
		activeSecret   = "active-secret"
		previousSecret = "previous-secret"
		wrongSecret    = "wrong-secret"
		uri            = "private://document.pdf"
		now            = int64(1_700_000_000)
		cutoff         = now + 60
	)

	tests := []struct {
		name             string
		signingSecret    string
		previousSecret   string
		previousNotAfter int64
		expiresAt        int64
		want             bool
	}{
		{name: "active before cutoff", signingSecret: activeSecret, previousSecret: previousSecret, previousNotAfter: cutoff, expiresAt: now + 3600, want: true},
		{name: "active after cutoff", signingSecret: activeSecret, previousSecret: previousSecret, previousNotAfter: now - 1, expiresAt: now + 3600, want: true},
		{name: "previous before cutoff", signingSecret: previousSecret, previousSecret: previousSecret, previousNotAfter: cutoff, expiresAt: now + 3600, want: true},
		{name: "previous at cutoff", signingSecret: previousSecret, previousSecret: previousSecret, previousNotAfter: now, expiresAt: now + 3600, want: true},
		{name: "previous after cutoff", signingSecret: previousSecret, previousSecret: previousSecret, previousNotAfter: now - 1, expiresAt: now + 3600},
		{name: "expired", signingSecret: activeSecret, previousSecret: previousSecret, previousNotAfter: cutoff, expiresAt: now - 1},
		{name: "wrong key", signingSecret: wrongSecret, previousSecret: previousSecret, previousNotAfter: cutoff, expiresAt: now + 3600},
		{name: "previous key removed", signingSecret: previousSecret, previousSecret: "", previousNotAfter: 0, expiresAt: now + 3600},
		{name: "at the max ttl", signingSecret: activeSecret, previousNotAfter: cutoff, expiresAt: now + 7*24*3600, want: true},
		{name: "beyond the max ttl", signingSecret: activeSecret, previousNotAfter: cutoff, expiresAt: now + 7*24*3600 + 1},
		{name: "ten-year link", signingSecret: activeSecret, previousNotAfter: cutoff, expiresAt: now + 10*365*24*3600},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			sig, err := SignPrivateURI(tc.signingSecret, uri, tc.expiresAt)
			if err != nil {
				t.Fatal(err)
			}
			valid, err := VerifyPrivateURI(activeSecret, tc.previousSecret, tc.previousNotAfter, uri, tc.expiresAt, now, sig)
			if err != nil {
				t.Fatal(err)
			}
			if valid != tc.want {
				t.Fatalf("valid = %t, want %t", valid, tc.want)
			}
		})
	}
}
