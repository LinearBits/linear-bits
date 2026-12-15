package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

type missingReferralCodeRow struct{}

func (missingReferralCodeRow) Scan(...any) error { return pgx.ErrNoRows }

type recordingReferralCodeQuery struct{ statements []string }

func (q *recordingReferralCodeQuery) QueryRow(_ context.Context, sql string, _ ...any) pgx.Row {
	q.statements = append(q.statements, sql)
	return missingReferralCodeRow{}
}

func TestReadOnlyReferralCodeLookupDoesNotMint(t *testing.T) {
	t.Parallel()
	q := &recordingReferralCodeQuery{}
	code, err := referralCodeFor(context.Background(), q, "52000000-0000-4000-8000-000000000291", false)
	if err != nil || code != "" {
		t.Fatalf("read-only lookup = %q, %v; want empty code without error", code, err)
	}
	if len(q.statements) != 1 || !strings.HasPrefix(strings.TrimSpace(q.statements[0]), "select") {
		t.Fatalf("read-only lookup issued %d queries, want one select", len(q.statements))
	}
}

func TestReferralCodesAreReadableAndNormalised(t *testing.T) {
	t.Parallel()
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		code, err := newReferralCode()
		if err != nil {
			t.Fatal(err)
		}
		if _, ok := normalizeReferralCode(code); !ok {
			t.Fatalf("minted code %q does not match the shape the claim route accepts", code)
		}
		if strings.ContainsAny(code, "01IO") {
			t.Fatalf("minted code %q uses a character the alphabet leaves out for reading aloud", code)
		}
		seen[code] = true
	}
	if len(seen) < 190 {
		t.Fatalf("200 draws produced only %d distinct codes", len(seen))
	}

	for raw, want := range map[string]string{
		"  abcd2345 ": "ABCD2345",
		"ABCD2345":    "ABCD2345",
	} {
		if got, ok := normalizeReferralCode(raw); !ok || got != want {
			t.Errorf("normalizeReferralCode(%q) = %q, %v; want %q, true", raw, got, ok, want)
		}
	}
	for _, raw := range []string{"", "ABC", "ABCD-2345", "abcd23456", "ABCD234É", "'; drop"} {
		if got, ok := normalizeReferralCode(raw); ok {
			t.Errorf("normalizeReferralCode(%q) accepted %q", raw, got)
		}
	}
}

// The reward cap is the only thing between a referral loop and a week-minting
// machine. Pin the numbers so a change is a deliberate edit of this test.
func TestReferralRewardCapIsTenPerNinetyDays(t *testing.T) {
	t.Parallel()
	if referralRewardCap != 10 || referralRewardWindow != 90*24*time.Hour {
		t.Fatalf("cap = %d per %s", referralRewardCap, referralRewardWindow)
	}
	if referralDuration != "week" || referralPlanID != "pro" {
		t.Fatalf("reward = %s of %s, want a week of pro", referralDuration, referralPlanID)
	}
	if _, ok := compDurations[referralDuration]; !ok {
		t.Fatalf("referral duration %q is not a comp duration", referralDuration)
	}
}

// A plus tag (and, on Gmail, a dot) is the same inbox: an alias account
// claiming its owner's code would pay the owner a week per alias.
func TestReferralMailboxFoldsAliasesOfOneInbox(t *testing.T) {
	t.Parallel()
	for _, pair := range [][2]string{
		{"Ada+2@Example.com", "ada@example.com"},
		{"a.da+x@gmail.com", "ada@gmail.com"},
		{"ada@googlemail.com", "ada@gmail.com"},
	} {
		if got, want := referralMailbox(pair[0]), referralMailbox(pair[1]); got == "" || got != want {
			t.Errorf("referralMailbox(%q) = %q, want %q", pair[0], got, want)
		}
	}
	for _, pair := range [][2]string{
		{"a.da@example.com", "ada@example.com"},
		{"ada@example.com", "ada@example.org"},
	} {
		if referralMailbox(pair[0]) == referralMailbox(pair[1]) {
			t.Errorf("%q and %q are different inboxes", pair[0], pair[1])
		}
	}
	for _, bad := range []string{"", "ada", "@example.com", "+tag@example.com", "ada@"} {
		if got := referralMailbox(bad); got != "" {
			t.Errorf("referralMailbox(%q) = %q, want empty", bad, got)
		}
	}
}

func TestReferralRoutesRequireASignedInAccount(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, nil).Register(mux)
	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodGet, "/api/referrals/me", nil),
		httptest.NewRequest(http.MethodPost, "/api/referrals/claim", strings.NewReader(`{"code":"ABCD2345"}`)),
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s without auth = %d, want 401; body=%s", req.Method, req.URL.Path, rec.Code, rec.Body.String())
		}
	}
}

// Shape is checked before the database is consulted: junk never reaches a
// query, and a deploy without a database still answers with its real reason.
func TestReferralClaimValidatesTheCodeBeforeTheDatabase(t *testing.T) {
	t.Parallel()
	mux := accessMux("", "member@example.com")
	for _, tc := range []struct {
		name, body string
		want       int
	}{
		{"invalid json", `{`, http.StatusBadRequest},
		{"no code", `{}`, http.StatusBadRequest},
		{"short code", `{"code":"ABC"}`, http.StatusBadRequest},
		{"punctuation", `{"code":"ABCD-234"}`, http.StatusBadRequest},
		{"well-formed, no database", `{"code":"abcd2345"}`, http.StatusServiceUnavailable},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/referrals/claim",
				strings.NewReader(tc.body)))
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/referrals/me", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("GET /api/referrals/me without a database = %d, want 503", rec.Code)
	}
}

func TestReferralRewardWorkerStandsDownWithoutAPool(t *testing.T) {
	t.Parallel()
	if w := NewReferralRewardWorker(nil, nil); w != nil {
		t.Fatal("a worker with no pool must be nil so the service never starts it")
	}
	var w *ReferralRewardWorker
	w.SetOnReward(func(string) { t.Fatal("nil worker must not invoke callback") })
	w.notifyRewardCommitted("referrer-1")
	w.Run(t.Context()) // must return at once, not dereference
	if _, err := w.RewardDue(t.Context()); err == nil {
		t.Fatal("RewardDue on a nil worker must report that rewards are unavailable")
	}
	var rewarded []string
	live := &ReferralRewardWorker{}
	live.SetOnReward(func(profileID string) { rewarded = append(rewarded, profileID) })
	live.notifyRewardCommitted("  referrer-42  ")
	live.notifyRewardCommitted("   ")
	if len(rewarded) != 1 || rewarded[0] != "referrer-42" {
		t.Fatalf("rewarded callbacks = %v, want [referrer-42]", rewarded)
	}
	_ = identitykit.Profile{}
}

func TestRevokedReferralsAndDeletedCommentsAreExcludedFromWindowAndTopEntitiesSQL(t *testing.T) {
	t.Parallel()
	referralsSrc, err := os.ReadFile("referrals.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(referralsSrc), "c.referrer_rewarded_at >= $2 and c.revoked_at is null") {
		t.Fatal("handleReferralMe must exclude revoked claims from rewardedInWindow")
	}

	rewardsSrc, err := os.ReadFile("referral_rewards.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(rewardsSrc), "and r.referrer_rewarded_at >= $1\n      and r.revoked_at is null") ||
		!strings.Contains(string(rewardsSrc), "referrer_rewarded_at >= $2 and revoked_at is null") {
		t.Fatal("duePage and rewardOne must exclude revoked claims from rolling reward cap window")
	}

	communitySrc, err := os.ReadFile("community_repository.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(communitySrc), "where deleted_at is null and created_at >= now() - interval '30 days' group by 1, 2") {
		t.Fatal("handleCommunityOverview topEntities CTE must exclude soft-deleted comments")
	}
}
