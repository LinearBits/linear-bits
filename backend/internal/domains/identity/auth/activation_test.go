package auth

import (
	"context"
	"database/sql"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

func TestEmailVerifiedTreatsAddresslessAccountsAsSatisfied(t *testing.T) {
	t.Parallel()
	verified := time.Now()
	cases := []struct {
		name string
		p    *identitykit.Profile
		want bool
	}{
		{"nil", nil, false},
		{"unverified with an address", &identitykit.Profile{Email: "a@b.com"}, false},
		{"verified", &identitykit.Profile{Email: "a@b.com", EmailVerifiedAt: &verified}, true},
		// Phone and wallet sign-ins have no address to confirm. Reporting them
		// unverified would block them behind a gate they can never satisfy.
		{"no address at all", &identitykit.Profile{}, true},
		{"zero timestamp is not a verification", &identitykit.Profile{
			Email: "a@b.com", EmailVerifiedAt: &time.Time{},
		}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := EmailVerified(tc.p); got != tc.want {
				t.Fatalf("EmailVerified = %v, want %v", got, tc.want)
			}
		})
	}
}

// A handler with no database cannot know the site-config flag; it must not
// invent a gate. Once a DB handle exists, a lookup error fails closed (or
// keeps the last known enabled value) so activation cannot be switched off
// by a config blip.
func TestActivationGateFailsOpenWithoutDatabase(t *testing.T) {
	t.Parallel()
	var handler *Handler
	if handler.activationRequired(context.Background()) {
		t.Fatal("a nil handler must not require activation")
	}
	h := &Handler{}
	if h.activationRequired(context.Background()) {
		t.Fatal("a handler with no database must not require activation")
	}
	unverified := &identitykit.Profile{Email: "a@b.com"}
	if h.ActivationBlocked(context.Background(), unverified) {
		t.Fatal("the gate must not block when it has no database")
	}
}

func TestActivationGateKeepsLastKnownOnLookupError(t *testing.T) {
	t.Parallel()
	db, err := sql.Open("pgx", "postgres://unused")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	h := &Handler{
		sqlDB: db, activationGateOn: true, activationGateKnown: true,
		activationGateAt: time.Now().Add(-time.Minute),
	}
	if !h.activationRequired(context.Background()) {
		t.Fatal("an enabled gate must stay on when the config lookup errors")
	}
}

func TestActivationGateFailsClosedOnFirstLookupError(t *testing.T) {
	t.Parallel()
	db, err := sql.Open("pgx", "postgres://unused")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	h := &Handler{sqlDB: db}
	if !h.activationRequired(context.Background()) {
		t.Fatal("a first lookup error must fail closed")
	}
	unverified := &identitykit.Profile{Email: "a@b.com"}
	if !h.ActivationBlocked(context.Background(), unverified) {
		t.Fatal("unverified accounts must be blocked when the gate cannot be read")
	}
}

func TestActivationGateIgnoresGuestsAndVerifiedAccounts(t *testing.T) {
	t.Parallel()
	verified := time.Now()
	// sql.Open does not dial, so this is a handle without a server: enough to
	// get past the fail-open guard and reach the primed cache, which is what
	// this test is about.
	db, err := sql.Open("pgx", "postgres://unused")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	h := &Handler{sqlDB: db, activationGateOn: true, activationGateAt: time.Now().Add(time.Minute)}
	for _, tc := range []struct {
		name string
		p    *identitykit.Profile
	}{
		{"guest", &identitykit.Profile{IsAnonymous: true, Email: "a@b.com"}},
		{"verified", &identitykit.Profile{Email: "a@b.com", EmailVerifiedAt: &verified}},
		{"no address", &identitykit.Profile{}},
		{"nil", nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if h.ActivationBlocked(context.Background(), tc.p) {
				t.Fatal("must not be blocked by the activation gate")
			}
		})
	}
	// ...and the one case it exists for.
	if !h.ActivationBlocked(context.Background(), &identitykit.Profile{Email: "a@b.com"}) {
		t.Fatal("an unverified account must be blocked when the gate is on")
	}
}

func TestActivationGateStaysOpenWhenMailCannotBeDelivered(t *testing.T) {
	t.Parallel()
	db, err := sql.Open("pgx", "postgres://unused")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	h := &Handler{
		sqlDB:            db,
		mail:             mail.NewService(nil, mail.Config{From: "hello@example.com"}),
		activationGateOn: true,
		activationGateAt: time.Now().Add(time.Minute),
	}
	if h.ActivationBlocked(context.Background(), &identitykit.Profile{Email: "a@b.com"}) {
		t.Fatal("no activation link can be sent, so nobody may be locked behind one")
	}
}

// Redeeming a link and asking for a new one were one 5-an-hour limiter, keyed
// by address for redeem. Sign-up admits 30 an hour from one address, so with
// the activation gate on, the sixth classmate to click a valid link got a 429
// and could not use the product for the rest of the hour.
func TestActivationRedeemBudgetCoversASignupCohort(t *testing.T) {
	handler := &Handler{}
	perReplicaSignups := PerReplicaLimit(passwordSignupsPerHour)
	for i := 0; i < perReplicaSignups; i++ {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/activate", strings.NewReader(`{"token":"t-`+strconv.Itoa(i)+`"}`))
		request.RemoteAddr = "203.0.113.50:4000"
		response := httptest.NewRecorder()
		handler.handleActivateAccount(response, request)
		if response.Code == http.StatusTooManyRequests {
			t.Fatalf("redeem %d from one address was rate limited; per-replica sign-up budget is %d an hour", i+1, perReplicaSignups)
		}
	}
	_, resend := handler.ensureActivationLimiters()
	for i := 0; i < 5; i++ {
		if !resend.allow("profile-1") {
			t.Fatalf("resend %d refused; the per-account resend budget is 5 an hour", i+1)
		}
	}
	if resend.allow("profile-1") {
		t.Fatal("a sixth resend in an hour was allowed")
	}
}
