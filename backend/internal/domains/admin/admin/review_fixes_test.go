package admin

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
)

// A User-Agent or request id is client-chosen bytes. Cut mid-rune, or invalid
// to begin with, it made Postgres refuse the audit row — and with it the admin
// write sharing that transaction.
func TestClipUTF8IsValidAndBounded(t *testing.T) {
	t.Parallel()
	cases := map[string]struct {
		in  string
		max int
	}{
		"multibyte at the cut": {strings.Repeat("a", 511) + "é" + "tail", 512},
		"all multibyte":        {strings.Repeat("日", 300), 128},
		"invalid bytes":        {"Mozilla\xff\xfe/5.0", 512},
		"short ascii":          {"curl/8.0", 512},
	}
	for name, tc := range cases {
		got := audit.ClipUTF8(tc.in, tc.max)
		if !utf8.ValidString(got) {
			t.Errorf("%s: result is not valid UTF-8: %q", name, got)
		}
		if len(got) > tc.max {
			t.Errorf("%s: len=%d, want <= %d", name, len(got), tc.max)
		}
	}
	if got := audit.ClipUTF8("curl/8.0", 512); got != "curl/8.0" {
		t.Fatalf("short value changed: %q", got)
	}
	// The export audit's search term goes through the same clip.
	if got := clipExportValue(strings.Repeat("ж", 150)); !utf8.ValidString(got) || len(got) > exportAuditMaxValueLen {
		t.Fatalf("export value clip = %q (len %d)", got, len(got))
	}
}

// A malformed id or filter is the caller's mistake: 400, not a logged 500.
func TestIsInvalidInputValue(t *testing.T) {
	t.Parallel()
	for _, code := range []string{"22P02", "22007", "22008", "22003"} {
		err := fmt.Errorf("wrapped: %w", &pgconn.PgError{Code: code})
		if !isInvalidInputValue(err) {
			t.Errorf("code %s not treated as invalid input", code)
		}
	}
	if isInvalidInputValue(&pgconn.PgError{Code: "57014"}) {
		t.Error("statement timeout treated as invalid input")
	}
	if isInvalidInputValue(errors.New("connection reset")) {
		t.Error("non-postgres error treated as invalid input")
	}
}
