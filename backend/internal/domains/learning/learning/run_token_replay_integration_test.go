//go:build integration

package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A paid run nonce buys ONE execution. The sandbox proxy remembers a spent
// nonce only until the token that spent it expires, so the API must never hand
// out a token for a paid nonce that outlives the first one: the debit is keyed
// on the nonce forever, and a replay after that point would run for nothing.
//
// These need a migrated database because the property lives in the ledger. The
// memory engine cannot charge, so it cannot tell a replay from a first mint.

type runTokenReply struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expires_at"`
	Cost      int       `json:"cost"`
	Balance   int       `json:"balance"`
	Replayed  bool      `json:"replayed"`
	Reason    string    `json:"reason"`
	Error     string    `json:"error"`
}

func freeRunTokenAccount(t *testing.T) (*pgxpool.Pool, *entitlement.Engine, memoryRoomBookAuth, string) {
	t.Helper()
	pool := softLatchTestPool(t)
	owner := softLatchTestOwner(t, pool, "Paid run nonce replay")
	engine := entitlement.NewEngine(database.NewDB(pool))
	var priceWasActive, policyWasActive bool
	if err := pool.QueryRow(context.Background(), `select active from billing.token_prices where action_key = $1`, entitlementkit.TokenActionCodeRun).Scan(&priceWasActive); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(context.Background(), `select active from billing.entitlements where key = $1`, entitlementkit.FlagPersonalization).Scan(&policyWasActive); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(context.Background(), `update billing.token_prices set active = true where action_key = $1`, entitlementkit.TokenActionCodeRun); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(context.Background(), `update billing.entitlements set active = false where key = $1`, entitlementkit.FlagPersonalization); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), `update billing.token_prices set active = $1 where action_key = $2`, priceWasActive, entitlementkit.TokenActionCodeRun); err != nil {
			t.Error(err)
		}
		if _, err := pool.Exec(context.Background(), `update billing.entitlements set active = $1 where key = $2`, policyWasActive, entitlementkit.FlagPersonalization); err != nil {
			t.Error(err)
		}
	})
	if _, err := engine.Registry.Load(context.Background()); err != nil {
		t.Fatal(err)
	}
	auth := memoryRoomBookAuth{profile: &identitykit.Profile{ID: owner, PlanID: "free"}}
	return pool, engine, auth, owner
}

func requestRunToken(
	t *testing.T, auth memoryRoomBookAuth, engine *entitlement.Engine, nonce string,
) (int, runTokenReply) {
	t.Helper()
	rec := postRunToken(t, auth, engine, runTokenSecret, `{"action":"run","nonce":"`+nonce+`"}`)
	var reply runTokenReply
	if err := json.Unmarshal(rec.Body.Bytes(), &reply); err != nil {
		t.Fatalf("status=%d body=%s: %v", rec.Code, rec.Body.String(), err)
	}
	return rec.Code, reply
}

// ageRunCharge moves a nonce's ledger row back in time, which is what the
// passing of the token window looks like to the API.
func ageRunCharge(t *testing.T, pool *pgxpool.Pool, owner, nonce string, by time.Duration) {
	t.Helper()
	tag, err := pool.Exec(context.Background(), `
update billing.meter_ledger
   set created_at = created_at - ($4::float8 * interval '1 second')
 where profile_id = $1::uuid and meter_key = $2 and ref_id = $3`,
		owner, entitlementkit.MeterLearnTokens, entitlementkit.TokenActionCodeRun+":"+nonce, by.Seconds())
	if err != nil || tag.RowsAffected() != 1 {
		t.Fatalf("aging the charge for %s: rows=%d err=%v", nonce, tag.RowsAffected(), err)
	}
}

func emptyRunWallet(t *testing.T, pool *pgxpool.Pool, owner string) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), `
update billing.meter_balances set balance = 0
 where profile_id = $1::uuid and meter_key = $2`, owner, entitlementkit.MeterLearnTokens); err != nil {
		t.Fatal(err)
	}
}

func runTokenExpMillis(t *testing.T, token string) int64 {
	t.Helper()
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		t.Fatalf("token %q is not exp.nonce.hmac", token)
	}
	exp, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil {
		t.Fatalf("token %q has no numeric exp: %v", token, err)
	}
	return exp
}

// While the first token can still be spent, a retry of the same nonce is the
// first token, byte for byte. That is what keeps an honest retry free AND what
// makes the proxy's own memory of the nonce cover it: same nonce, same exp.
// Once part of the window is gone the replay keeps the ORIGINAL expiry rather
// than starting a fresh five minutes.
func TestRunTokenReplayInsideTheWindowIsTheSameFreeToken(t *testing.T) {
	pool, engine, auth, owner := freeRunTokenAccount(t)
	const nonce = "a1b2c3d4e5f60718a1b2c3d4e5f60718"

	status, first := requestRunToken(t, auth, engine, nonce)
	if status != http.StatusOK || first.Replayed || first.Cost != 1 {
		t.Fatalf("paid mint status=%d reply=%+v, want 200, not replayed, cost 1", status, first)
	}

	// A token minted from the clock would land on a different millisecond.
	time.Sleep(5 * time.Millisecond)
	status, again := requestRunToken(t, auth, engine, nonce)
	if status != http.StatusOK || !again.Replayed || again.Balance != first.Balance {
		t.Fatalf("retry status=%d reply=%+v, want 200, replayed, balance %d", status, again, first.Balance)
	}
	if again.Token != first.Token || !again.ExpiresAt.Equal(first.ExpiresAt) {
		t.Fatalf("a retry must be the first token byte for byte so the proxy's spent entry covers it:\n"+
			"first  %s (expires %s)\nretry  %s (expires %s)",
			first.Token, first.ExpiresAt, again.Token, again.ExpiresAt)
	}

	ageRunCharge(t, pool, owner, nonce, 2*time.Minute)
	status, later := requestRunToken(t, auth, engine, nonce)
	if status != http.StatusOK || !later.Replayed {
		t.Fatalf("retry two minutes in status=%d reply=%+v, want 200 replayed", status, later)
	}
	wantExp := runTokenExpMillis(t, first.Token) - (2 * time.Minute).Milliseconds()
	if got := runTokenExpMillis(t, later.Token); got != wantExp {
		t.Fatalf("retry two minutes in expires at %d, want %d: a replay is pinned to the original "+
			"charge, so it must not buy a new window", got, wantExp)
	}
}

// The hole itself: pay for a nonce, wait out its token, ask again. The proxy has
// forgotten the nonce by then, so a fresh token for it is a free run — and the
// debit is idempotent forever, so it would be a free run every five minutes,
// even with an empty wallet.
func TestRunTokenRefusesAPaidNonceOnceItsWindowHasPassed(t *testing.T) {
	pool, engine, auth, owner := freeRunTokenAccount(t)
	const nonce = "b2c3d4e5f60718a9b2c3d4e5f60718a9"

	status, first := requestRunToken(t, auth, engine, nonce)
	if status != http.StatusOK || first.Replayed {
		t.Fatalf("paid mint status=%d reply=%+v, want 200 not replayed", status, first)
	}
	ageRunCharge(t, pool, owner, nonce, runTokenTTL+time.Second)
	emptyRunWallet(t, pool, owner)

	rec := postRunToken(t, auth, engine, runTokenSecret, `{"action":"run","nonce":"`+nonce+`"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("replay after the window status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	var refusal runTokenReply
	if err := json.Unmarshal(rec.Body.Bytes(), &refusal); err != nil {
		t.Fatal(err)
	}
	if refusal.Token != "" || strings.Contains(rec.Body.String(), `"token"`) {
		t.Fatalf("a refused replay must not carry a token: %s", rec.Body.String())
	}
	// The wording is literal on purpose: runChargeNonce.ts in the learn client
	// matches it to hand the learner a fresh charge key, so it may not drift.
	if refusal.Reason != "run_token_expired" || refusal.Error != "This run has expired. Start a new run." {
		t.Fatalf("refusal = %+v, want reason run_token_expired and the client-matched wording", refusal)
	}

	// Nothing was charged for the refusal, and it left the wallet as it found it.
	var rows int
	if err := pool.QueryRow(context.Background(), `
select count(*) from billing.meter_ledger
 where profile_id = $1::uuid and meter_key = $2 and ref_id = $3`,
		owner, entitlementkit.MeterLearnTokens, entitlementkit.TokenActionCodeRun+":"+nonce).Scan(&rows); err != nil || rows != 1 {
		t.Fatalf("ledger rows for the nonce = %d err=%v, want the single original debit", rows, err)
	}
	if balance, err := engine.Balance(context.Background(), owner, entitlementkit.MeterLearnTokens, 0); err != nil || balance != 0 {
		t.Fatalf("balance = %d err=%v, want the emptied wallet untouched", balance, err)
	}

	// A new nonce is a new execution and still has to be paid for.
	rec = postRunToken(t, auth, engine, runTokenSecret, `{"action":"run","nonce":"c3d4e5f60718a9b0c3d4e5f60718a9b0"}`)
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("fresh nonce on an empty wallet status=%d body=%s, want 402", rec.Code, rec.Body.String())
	}
}
