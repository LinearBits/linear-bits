package admin

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Gifting a paid plan is an owner decision. A granted admin holding `billing`
// can refund and comp through the customer-ops path, but minting free access
// for an arbitrary address is the tier that hands out access, not the tier that
// operates the account.
func TestCompRoutesAreOwnerOnly(t *testing.T) {
	t.Parallel()
	staff := map[string]string{identitykit.ModuleBilling: identitykit.GrantManage}
	for _, role := range []string{identitykit.RoleAdmin, identitykit.RoleSupport, identitykit.RoleEditor} {
		mux := accessMux(role, role+"@linearbits.com", staff)
		for _, req := range []*http.Request{
			httptest.NewRequest(http.MethodGet, "/api/admin/comps", nil),
			httptest.NewRequest(http.MethodPost, "/api/admin/comps",
				strings.NewReader(`{"email":"friend@example.com","duration":"year"}`)),
			httptest.NewRequest(http.MethodPost,
				"/api/admin/comps/11111111-1111-4111-8111-111111111111/revoke", nil),
		} {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != http.StatusForbidden {
				t.Errorf("%s %s as %s = %d, want 403", req.Method, req.URL.Path, role, rec.Code)
			}
		}
	}
}

func TestCompCreateValidatesTheOffer(t *testing.T) {
	t.Parallel()
	mux := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, tc := range []struct {
		name, body string
		want       int
	}{
		{"no email", `{"duration":"year"}`, http.StatusBadRequest},
		{"junk email", `{"email":"not-an-address","duration":"year"}`, http.StatusBadRequest},
		{"bare at", `{"email":"@example.com","duration":"year"}`, http.StatusBadRequest},
		{"display name", `{"email":"Jane <jane@example.com>","duration":"year"}`, http.StatusBadRequest},
		{"address list", `{"email":"jane@example.com, bob@example.com","duration":"year"}`, http.StatusBadRequest},
		{"no duration", `{"email":"friend@example.com"}`, http.StatusBadRequest},
		{"non-Pro plan", `{"email":"friend@example.com","duration":"year","plan_id":"enterprise"}`, http.StatusBadRequest},
		// The four durations are a closed set: "forever" is not a comp, it is a
		// plan change, and it must not arrive through this door.
		{"unknown duration", `{"email":"friend@example.com","duration":"forever"}`, http.StatusBadRequest},
		{"decade", `{"email":"friend@example.com","duration":"decade"}`, http.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/comps",
				strings.NewReader(tc.body)))
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestCompRedeemRequiresASignedInAccount(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	// No auth wired at all — the route must refuse rather than panic or grant.
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, nil).Register(mux)
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/comps/redeem",
		strings.NewReader(`{"token":"whatever"}`)))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401; body = %s", rec.Code, rec.Body.String())
	}
}

// The preview token travels in a POST body so it never lands in a URL. A body
// token reaches the lookup (503 with no database); a GET-style query string on
// a POST does not count as the token.
func TestCompPreviewReadsTheTokenFromAPostBody(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, nil).Register(mux)
	for _, tc := range []struct {
		name, target, body string
		want               int
	}{
		{"body token", "/api/comps/preview", `{"token":"whatever"}`, http.StatusInternalServerError},
		{"query token ignored on POST", "/api/comps/preview?token=whatever", `{}`, http.StatusBadRequest},
		{"blank body token", "/api/comps/preview", `{"token":"  "}`, http.StatusBadRequest},
		{"junk body", "/api/comps/preview", `not json`, http.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, tc.target, strings.NewReader(tc.body)))
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestCompDurationsExtendRatherThanReplace(t *testing.T) {
	t.Parallel()
	base := time.Date(2026, 3, 1, 12, 0, 0, 0, time.UTC)
	cases := []struct {
		duration string
		want     time.Time
	}{
		{"week", base.AddDate(0, 0, 7)},
		{"two_week", base.AddDate(0, 0, 14)},
		{"month", base.AddDate(0, 1, 0)},
		{"year", base.AddDate(1, 0, 0)},
	}
	for _, tc := range cases {
		got, ok := compPeriodEnd(tc.duration, base)
		if !ok || !got.Equal(tc.want) {
			t.Errorf("compPeriodEnd(%q) = %v (ok=%v), want %v", tc.duration, got, ok, tc.want)
		}
	}
	if _, ok := compPeriodEnd("fortnight", base); ok {
		t.Fatal("an unknown duration must not resolve to a period")
	}
}

func TestCompDurationLabelsReadAsTheGift(t *testing.T) {
	t.Parallel()
	for duration, want := range map[string]string{
		"week": "a free week", "two_week": "two free weeks", "month": "a free month", "year": "a free year",
	} {
		if got := compDurationLabel(duration); got != want {
			t.Errorf("compDurationLabel(%q) = %q, want %q", duration, got, want)
		}
	}
	// Never renders as an empty string in a subject line.
	if got := compDurationLabel("nonsense"); got == "" {
		t.Fatal("an unknown duration must still render something")
	}
}

// A leaked invitation link must not become an address-harvesting oracle: the
// mismatch message has to be recognisable to its owner and useless to anyone
// else.
func TestMaskEmailRevealsEnoughAndNoMore(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct{ in, want string }{
		{"owner@linearbits.com", "ow***@linearbits.com"},
		{"jo@example.com", "j***@example.com"},
		{"a@example.com", "a***@example.com"},
		{"not-an-email", "another address"},
		{"", "another address"},
	} {
		if got := maskEmail(tc.in); got != tc.want {
			t.Errorf("maskEmail(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

// The operation ref is what makes a retried gift one gift: stable for one key
// and one actor, different across either, and absent without a key so a keyless
// request is never mistaken for a retry of another.
func TestCompOperationRef(t *testing.T) {
	t.Parallel()
	request := func(key string) *http.Request {
		r := httptest.NewRequest(http.MethodPost, "/api/admin/comps", nil)
		if key != "" {
			r.Header.Set("Idempotency-Key", key)
		}
		return r
	}
	owner := &identitykit.Profile{ID: "owner-1"}
	ref := compOperationRef(owner, request("dialog-1"))
	if !strings.HasPrefix(ref, "admin-comp:owner-1:") {
		t.Fatalf("ref = %q", ref)
	}
	if strings.Contains(ref, "dialog-1") {
		t.Errorf("ref %q stores the raw key", ref)
	}
	if again := compOperationRef(owner, request("  dialog-1 ")); again != ref {
		t.Errorf("same key gave %q then %q", ref, again)
	}
	if other := compOperationRef(owner, request("dialog-2")); other == ref {
		t.Error("a different key produced the same ref")
	}
	if other := compOperationRef(&identitykit.Profile{ID: "owner-2"}, request("dialog-1")); other == ref {
		t.Error("a different actor produced the same ref")
	}
	if keyless := compOperationRef(owner, request("")); keyless != "" || nullableRef(keyless) != nil {
		t.Errorf("keyless ref = %q, want none", keyless)
	}
}

func TestCompReplayAnswersOnlyTheGiftTheKeyNamed(t *testing.T) {
	t.Parallel()
	until := time.Date(2026, 11, 12, 18, 0, 0, 0, time.FixedZone("UTC-6", -6*60*60))
	prior := &compReplay{
		ID: "gift-1", Email: "Friend@Example.com", PlanID: "pro", Duration: "month",
		Status: "active", Applied: true, GrantedUntil: &until,
	}
	rec := httptest.NewRecorder()
	if !writeCompReplay(rec, prior, "friend@example.com", "pro", "month") || rec.Code != http.StatusOK {
		t.Fatalf("matching retry = %d %s", rec.Code, rec.Body.String())
	}
	for _, want := range []string{`"id":"gift-1"`, `"replayed":true`, `"applied":true`, `"granted_until":"2026-11-13T00:00:00Z"`} {
		if !strings.Contains(rec.Body.String(), want) {
			t.Errorf("replay body %s lacks %s", rec.Body.String(), want)
		}
	}
	rec = httptest.NewRecorder()
	if !writeCompReplay(rec, prior, "friend@example.com", "pro", "year") || rec.Code != http.StatusConflict {
		t.Errorf("key reused for another duration = %d, want 409", rec.Code)
	}
	rec = httptest.NewRecorder()
	if writeCompReplay(rec, nil, "friend@example.com", "pro", "month") {
		t.Error("no prior row must not write a response")
	}
}

func TestCompResendIsOwnerOnlyAndValidatesTheID(t *testing.T) {
	t.Parallel()
	const path = "/api/admin/comps/11111111-1111-4111-8111-111111111111/resend"
	staff := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleBilling: identitykit.GrantManage})
	rec := httptest.NewRecorder()
	staff.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("billing manager resend = %d, want 403", rec.Code)
	}
	owner := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	rec = httptest.NewRecorder()
	owner.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/comps/not-a-uuid/resend", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad id = %d, want 400", rec.Code)
	}
	rec = httptest.NewRecorder()
	owner.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("owner resend without a database = %d, want 503", rec.Code)
	}
}

func TestCompResendRefIsDistinctFromTheCreateRef(t *testing.T) {
	t.Parallel()
	actor := &identitykit.Profile{ID: "owner-1"}
	req := httptest.NewRequest(http.MethodPost, "/", nil)
	if compResendRef(actor, req) != "" {
		t.Fatal("a keyless resend got a ref")
	}
	req.Header.Set("Idempotency-Key", "k1")
	if got, create := compResendRef(actor, req), compOperationRef(actor, req); got == create ||
		got != "resend:"+create {
		t.Fatalf("resend ref = %q, create ref = %q", got, create)
	}
}

func TestCompListFilter(t *testing.T) {
	t.Parallel()
	where, args, err := buildCompListFilter(" ada_ ", "Pending")
	if err != nil {
		t.Fatal(err)
	}
	if where != `c.email ilike $1 escape '\' and c.status = $2` {
		t.Fatalf("where = %q", where)
	}
	if len(args) != 2 || args[0] != `%ada\_%` || args[1] != "pending" {
		t.Fatalf("args = %#v", args)
	}
	if where, args, err := buildCompListFilter("", "all"); err != nil || where != "true" || len(args) != 0 {
		t.Fatalf("unfiltered = %q %#v %v", where, args, err)
	}
	if _, _, err := buildCompListFilter("", "live"); err == nil {
		t.Fatal("status=live was accepted")
	}
}

// The ledger tells admin gifts from referral claims by source, and names the
// referrer for a claim; both keys must be present on every row (null
// referrer for an admin gift) so the console can filter on them.
func TestCompRowAlwaysCarriesSourceAndReferrer(t *testing.T) {
	t.Parallel()
	requiredJSONKeys(t, compRow{}, "source", "referrerProfileId")
}

// Revoking one gift takes off only the part of it still ahead: a stacked gift
// that has not started yet loses its whole window, a running one the rest of
// it, an ended one nothing.
func TestCompGiftUnusedCountsOnlyTheRevokedGiftsRemainingWindow(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC)
	day := 24 * time.Hour
	cases := []struct {
		name       string
		duration   string
		until      time.Time
		redeemedAt time.Time
		want       time.Duration
	}{
		{"stacked week not started", "week", now.Add(14 * day), now, 7 * day},
		{"running week", "week", now.Add(3 * day), now.Add(-4 * day), 3 * day},
		{"ended gift", "month", now.Add(-day), now.AddDate(0, -1, -1), 0},
		{"stacked month", "month", now.AddDate(0, 2, 0), now, now.AddDate(0, 2, 0).Sub(now.AddDate(0, 1, 0))},
		{"window never starts before redemption", "year", now.Add(10 * day), now.Add(-day), 10 * day},
		{"unknown duration starts at redemption", "decade", now.Add(5 * day), now.Add(-2 * day), 5 * day},
	}
	for _, tc := range cases {
		if got := compGiftUnused(tc.duration, nil, tc.until, tc.redeemedAt, now); got != tc.want {
			t.Errorf("%s: unused = %v, want %v", tc.name, got, tc.want)
		}
	}
}

// A month gift redeemed on Jan 31 runs to Mar 3 (AddDate normalises Feb 31).
// Working the start back from Mar 3 lands on Feb 3 and leaves three days of
// access behind; the recorded start removes the whole window.
func TestCompGiftUnusedUsesTheRecordedWindowStart(t *testing.T) {
	t.Parallel()
	redeemed := time.Date(2026, 1, 31, 9, 0, 0, 0, time.UTC)
	from := redeemed
	until, ok := compPeriodEnd("month", from)
	if !ok || !until.Equal(time.Date(2026, 3, 3, 9, 0, 0, 0, time.UTC)) {
		t.Fatalf("month from Jan 31 = %v", until)
	}
	now := redeemed.Add(time.Hour)
	if got, want := compGiftUnused("month", &from, until, redeemed, now), until.Sub(now); got != want {
		t.Fatalf("unused = %v, want %v", got, want)
	}

	// Stacked behind time already granted: the window starts at the old end.
	stackedFrom := time.Date(2027, 1, 31, 9, 0, 0, 0, time.UTC)
	stackedUntil, _ := compPeriodEnd("year", stackedFrom)
	if got, want := compGiftUnused("year", &stackedFrom, stackedUntil, redeemed, now), stackedUntil.Sub(stackedFrom); got != want {
		t.Fatalf("stacked unused = %v, want %v", got, want)
	}
}

func TestFormatCompExpiresIn(t *testing.T) {
	t.Parallel()
	if got := formatCompExpiresIn(1); got != "1 day" {
		t.Fatalf("got %q, want %q", got, "1 day")
	}
	if got := formatCompExpiresIn(14); got != "14 days" {
		t.Fatalf("got %q, want %q", got, "14 days")
	}
}
