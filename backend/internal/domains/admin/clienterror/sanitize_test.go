package clienterror

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func TestNormalizeClampsEveryField(t *testing.T) {
	now := time.Date(2026, 8, 5, 12, 0, 0, 0, time.UTC)
	tags := map[string]string{}
	extra := map[string]string{}
	for i := 0; i < 40; i++ {
		key := string(rune('a'+i%26)) + strings.Repeat("k", i)
		tags[key] = strings.Repeat("t", 400)
		extra[key] = strings.Repeat("e", 4000)
	}

	got, err := normalize(ReportInput{
		Name:    strings.Repeat("N", 500),
		Message: strings.Repeat("m", 5000),
		Stack:   strings.Repeat("s", 9000),
		Where:   strings.Repeat("w", 400),
		URL:     strings.Repeat("u", 2000),
		Release: strings.Repeat("r", 400),
		App:     "LEARN",
		Tags:    tags,
		Extra:   extra,
	}, now)
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}

	if len([]rune(got.Name)) != maxNameLen {
		t.Fatalf("name len=%d want %d", len([]rune(got.Name)), maxNameLen)
	}
	if len([]rune(got.Message)) != maxMessageLen {
		t.Fatalf("message len=%d want %d", len([]rune(got.Message)), maxMessageLen)
	}
	if len([]rune(got.Stack)) != maxStackLen {
		t.Fatalf("stack len=%d want %d", len([]rune(got.Stack)), maxStackLen)
	}
	if len(got.Tags) != maxTagKeys || len(got.Extra) != maxExtraKeys {
		t.Fatalf("tags=%d extra=%d want %d/%d", len(got.Tags), len(got.Extra), maxTagKeys, maxExtraKeys)
	}
	assertBagsFitTheColumnChecks(t, got)
	for _, v := range got.Tags {
		if len([]rune(v)) > maxTagValLen {
			t.Fatalf("tag value len=%d want <= %d", len([]rune(v)), maxTagValLen)
		}
	}
	for _, v := range got.Extra {
		if len([]rune(v)) > maxExtraLen {
			t.Fatalf("extra value len=%d want <= %d", len([]rune(v)), maxExtraLen)
		}
	}
	if got.App != "learn" {
		t.Fatalf("app=%q want lowercased default", got.App)
	}
}

func TestNormalizeStripsControlCharactersButKeepsStackNewlines(t *testing.T) {
	got, err := normalize(ReportInput{
		Name:    "Type\x00Error",
		Message: "boom\x07",
		Stack:   "at a\nat b",
	}, time.Now().UTC())
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if strings.ContainsAny(got.Name+got.Message, "\x00\x07") {
		t.Fatalf("control characters survived: %q %q", got.Name, got.Message)
	}
	if !strings.Contains(got.Stack, "\n") {
		t.Fatalf("stack newlines were stripped: %q", got.Stack)
	}
}

func TestNormalizeScrubsCredentialsTheClientMayHaveSent(t *testing.T) {
	got, err := normalize(ReportInput{
		Name:    "Error",
		Message: "load failed for ada@example.com at https://linearbits.com/api/calendly/manage/MANAGE_SECRET?sig=SIG_SECRET",
		Stack: "Error: boom\n" +
			"    at f (https://linearbits.com/assets/app.js?token=QUERY_SECRET:1:2)\n" +
			"f@https://linearbits.com/assets/app.js:3:4",
		URL:   "https://user:PASS_SECRET@linearbits.com/manage/PAGE_SECRET?invite=INVITE_SECRET#FRAG_SECRET",
		Extra: map[string]string{"route": "/book/BOOK_SECRET/slots?x=1"},
	}, time.Now().UTC())
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if got.URL != "https://linearbits.com/manage/:token" {
		t.Fatalf("url=%q", got.URL)
	}
	if got.Extra["route"] != "/book/:token/slots" {
		t.Fatalf("extra route=%q", got.Extra["route"])
	}
	if !strings.Contains(got.Message, "[email]") ||
		!strings.Contains(got.Message, "https://linearbits.com/api/calendly/manage/:token") {
		t.Fatalf("message=%q", got.Message)
	}
	if !strings.Contains(got.Stack, "f@https://linearbits.com/assets/app.js:3:4") {
		t.Fatalf("firefox frame was mangled: %q", got.Stack)
	}
	stored := strings.Join([]string{got.Name, got.Message, got.Stack, got.URL, got.Extra["route"]}, "\n")
	for _, secret := range []string{"SECRET", "ada@example.com"} {
		if strings.Contains(stored, secret) {
			t.Fatalf("%q survived: %q", secret, stored)
		}
	}
}

func TestNormalizeRejectsReportWithNoIdentity(t *testing.T) {
	if _, err := normalize(ReportInput{Name: "  ", Message: ""}, time.Now().UTC()); err == nil {
		t.Fatal("want an error for a report with neither name nor message")
	}
}

func TestFingerprintGroupsRepeatsAndSplitsCallSites(t *testing.T) {
	a := fingerprint("TypeError", "boom", "TypeError: boom\n    at Panel (/x.js:1:1)")
	b := fingerprint("TypeError", "boom", "TypeError: boom\n    at Panel (/x.js:1:1)")
	c := fingerprint("TypeError", "boom", "TypeError: boom\n    at Sidebar (/y.js:2:2)")

	if a != b {
		t.Fatal("identical crashes must share a fingerprint")
	}
	if a == c {
		t.Fatal("different top frames must not share a fingerprint")
	}
	if len(a) != 32 {
		t.Fatalf("fingerprint len=%d want 32 (the column cap is 64)", len(a))
	}
}

func TestOccurredAtDropsImplausibleClientClocks(t *testing.T) {
	now := time.Date(2026, 8, 5, 12, 0, 0, 0, time.UTC)

	if got := occurredAt(0, now); got != nil {
		t.Fatalf("got %v want nil for a missing stamp", got)
	}
	if got := occurredAt(now.Add(-72*time.Hour).UnixMilli(), now); got != nil {
		t.Fatalf("got %v want nil for a clock days behind", got)
	}
	if got := occurredAt(now.Add(72*time.Hour).UnixMilli(), now); got != nil {
		t.Fatalf("got %v want nil for a clock days ahead", got)
	}
	if got := occurredAt(now.Add(-time.Minute).UnixMilli(), now); got == nil {
		t.Fatal("a plausible stamp must be kept")
	}
}

func TestClampMapIsDeterministic(t *testing.T) {
	in := map[string]string{}
	for i := 0; i < 30; i++ {
		in[strings.Repeat("k", i+1)] = "v"
	}
	first := clampMap(in, maxTagKeys, maxTagValLen, maxTagBytes)
	for i := 0; i < 20; i++ {
		next := clampMap(in, maxTagKeys, maxTagValLen, maxTagBytes)
		if len(next) != len(first) {
			t.Fatalf("size drifted: %d vs %d", len(next), len(first))
		}
		for k := range first {
			if _, ok := next[k]; !ok {
				t.Fatalf("key %q dropped on a later pass — selection is not deterministic", k)
			}
		}
	}
}

// assertBagsFitTheColumnChecks measures the bags the way 132's octet_length
// checks do. A bag that overflows fails the INSERT, and a failed insert is a
// crash report we never see — the exact outcome this endpoint exists to avoid.
func assertBagsFitTheColumnChecks(t *testing.T, got Report) {
	t.Helper()
	for _, bag := range []struct {
		name  string
		value map[string]string
		limit int
	}{
		{"tags", got.Tags, 2048},
		{"extra", got.Extra, 8192},
	} {
		encoded, err := json.Marshal(bag.value)
		if err != nil {
			t.Fatalf("marshal %s: %v", bag.name, err)
		}
		// Postgres renders jsonb with ": " and ", " separators Go omits.
		size := len(encoded) + 2*len(bag.value)
		if size > bag.limit {
			t.Fatalf("%s encodes to %d bytes, over the %d-byte column check",
				bag.name, size, bag.limit)
		}
	}
}

func TestNormalizeKeepsMultibyteBagsInsideTheColumnChecks(t *testing.T) {
	// Rune clamping alone passes this test's ASCII sibling and still overflows
	// the jsonb checks: 80 runes of CJK is 240 bytes, and twelve of those is well
	// past the 2 KiB tags ceiling.
	tags := map[string]string{}
	extra := map[string]string{}
	for i := 0; i < 30; i++ {
		key := "\u30ad\u30fc" + strings.Repeat("\u3042", i+1)
		tags[key] = strings.Repeat("\u6f22", 400)
		extra[key] = strings.Repeat("\u6f22", 4000)
	}

	got, err := normalize(ReportInput{Name: "TypeError", Message: "boom", Tags: tags, Extra: extra},
		time.Now().UTC())
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	assertBagsFitTheColumnChecks(t, got)
	if len(got.Tags) == 0 || len(got.Extra) == 0 {
		t.Fatal("the budget dropped every key; some of the bag must survive")
	}
}

// /book/manage/<token> is the booking-manage link the mailer sends. Masking
// "manage" (it follows "book") used to hide the keyword from the next check,
// so the token after it was stored verbatim.
func TestScrubURLMasksTokenAfterAdjacentKeywords(t *testing.T) {
	got, err := normalize(ReportInput{
		Name:    "Error",
		URL:     "https://linearbits.com/book/manage/MANAGE_SECRET",
		Message: "failed at /book/manage/MSG_SECRET",
	}, time.Now().UTC())
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if strings.Contains(got.URL, "SECRET") || strings.Contains(got.Message, "SECRET") {
		t.Fatalf("token survived: url=%q message=%q", got.URL, got.Message)
	}
	if got.URL != "https://linearbits.com/book/:token/:token" {
		t.Fatalf("url=%q", got.URL)
	}
}
