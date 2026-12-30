//go:build integration

package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The console's whole write path against Postgres: create (named and
// generated), the 409 on a taken code, partial PATCH with an immutable code,
// archive/restore idempotence, derived status and stats, the redemptions list,
// and an audit row in the same transaction as each change.
func TestGrowthPromoConsoleLifecycle(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const ownerID = "53000000-0000-4000-8000-000000000336"
	const learnerID = "53000000-0000-4000-8000-000000000337"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from billing.promo_codes where code = 'ITEST-CONSOLE' or created_by_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1::uuid, $2::uuid)`, ownerID, learnerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1::uuid, $2::uuid)`, ownerID, learnerID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1::uuid, 'promo-owner-336@linearbits.com', 'Promo Owner', false, now()),
       ($2::uuid, 'promo-learner-336@example.com', 'Learner', false, now())`,
		ownerID, learnerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1::uuid, 'free', 'none'), ($2::uuid, 'free', 'none')`,
		ownerID, learnerID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil, billingOverrideAuth{
		actor: &identitykit.Profile{ID: ownerID, Email: "promo-owner-336@linearbits.com", IsAdmin: true, AdminRole: "owner"},
	}, app.AdminOwnership(db)).Register(mux)
	call := func(method, path, body string, want int) map[string]any {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s = %d, want %d; body=%s", method, path, rec.Code, want, rec.Body.String())
		}
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return out
	}

	created := call(http.MethodPost, "/api/admin/growth/promo-codes",
		`{"code":"itest-console","description":"A month on us","trial_days":30,"max_redemptions":1,"campaign":"fall"}`,
		http.StatusCreated)
	id, _ := created["id"].(string)
	if created["code"] != "ITEST-CONSOLE" || created["status"] != "live" ||
		created["share_path"] != "/pricing?promo=ITEST-CONSOLE" ||
		created["created_by_email"] != "promo-owner-336@linearbits.com" {
		t.Fatalf("created = %v", created)
	}
	call(http.MethodPost, "/api/admin/growth/promo-codes", `{"code":"ITEST-CONSOLE","trial_days":7}`, http.StatusConflict)
	generated := call(http.MethodPost, "/api/admin/growth/promo-codes", `{"trial_days":30}`, http.StatusCreated)
	if code, _ := generated["code"].(string); !strings.HasPrefix(code, "MONTH-") {
		t.Fatalf("generated code = %v, want MONTH-…", generated["code"])
	}
	call(http.MethodPost, "/api/admin/growth/promo-codes", `{"trial_days":30,"plan_ids":["no-such-plan"]}`, http.StatusBadRequest)

	// A create retried under the same Idempotency-Key gets the first code back
	// (200), not a second generated code; a new key mints a new one.
	keyed := func(key string) (int, map[string]any) {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/admin/growth/promo-codes",
			strings.NewReader(`{"trial_days":14}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Idempotency-Key", key)
		mux.ServeHTTP(rec, req)
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}
	firstStatus, first := keyed("itest-promo-key-1")
	retryStatus, retry := keyed("itest-promo-key-1")
	otherStatus, other := keyed("itest-promo-key-2")
	if firstStatus != http.StatusCreated || retryStatus != http.StatusOK || retry["id"] != first["id"] ||
		otherStatus != http.StatusCreated || other["id"] == first["id"] {
		t.Fatalf("keyed creates = %d %v / %d %v / %d %v",
			firstStatus, first["id"], retryStatus, retry["id"], otherStatus, other["id"])
	}

	patched := call(http.MethodPatch, "/api/admin/growth/promo-codes/"+id,
		`{"description":"Two weeks on us","trial_days":14,"max_redemptions":null}`, http.StatusOK)
	if patched["trial_days"] != float64(14) || patched["max_redemptions"] != nil || patched["campaign"] != "fall" {
		t.Fatalf("patched = %v", patched)
	}
	call(http.MethodPatch, "/api/admin/growth/promo-codes/"+id, `{"code":"RENAMED"}`, http.StatusBadRequest)
	call(http.MethodPatch, "/api/admin/growth/promo-codes/53000000-0000-4000-8000-000000000999", `{}`, http.StatusNotFound)

	// One redemption per state, to read the stats and the derived expiry.
	if _, err := pool.Exec(ctx, `
insert into billing.promo_redemptions
  (promo_code_id, profile_id, checkout_session_id, plan_id, "interval", trial_days, status, started_at)
values ($1::uuid, $2::uuid, 'cs_console_a', 'pro', 'month', 14, 'converted', now() - interval '40 days'),
       ($1::uuid, $2::uuid, 'cs_console_b', 'pro', 'month', 14, 'canceled', now() - interval '30 days'),
       ($1::uuid, $2::uuid, 'cs_console_c', 'pro', 'year', 14, 'trialing', now() - interval '2 days'),
       ($1::uuid, $2::uuid, 'cs_console_d', 'pro', 'month', 14, 'started', now() - interval '2 days'),
       ($1::uuid, $2::uuid, null, 'pro', 'month', 14, 'started', now())`, id, learnerID); err != nil {
		t.Fatal(err)
	}
	list := call(http.MethodGet, "/api/admin/growth/promo-codes?q=itest-con&status=live", "", http.StatusOK)
	items, _ := list["items"].([]any)
	if list["total"] != float64(1) || len(items) != 1 {
		t.Fatalf("list = %v", list)
	}
	stats, _ := items[0].(map[string]any)["stats"].(map[string]any)
	for key, want := range map[string]any{
		"started": float64(1), "trialing": float64(1), "converted": float64(1), "canceled": float64(1),
		"expired": float64(1), "redeemed": float64(3), "conversion_rate": 0.5,
	} {
		if stats[key] != want {
			t.Errorf("stats.%s = %v, want %v", key, stats[key], want)
		}
	}
	redemptions := call(http.MethodGet, "/api/admin/growth/promo-codes/"+id+"/redemptions?_start=0&_end=2", "", http.StatusOK)
	if redemptions["total"] != float64(5) || len(redemptions["items"].([]any)) != 2 {
		t.Fatalf("redemptions page = %v", redemptions)
	}
	all := call(http.MethodGet, "/api/admin/growth/promo-codes/"+id+"/redemptions", "", http.StatusOK)
	expired := 0
	for _, raw := range all["items"].([]any) {
		row := raw.(map[string]any)
		if row["status"] == "expired" {
			expired++
		}
		if row["email"] != "promo-learner-336@example.com" {
			t.Errorf("redemption email = %v", row["email"])
		}
	}
	if expired != 1 {
		t.Fatalf("expired redemptions = %d, want the one started two days ago", expired)
	}

	// The overview counts the same redemptions for a window and lays their
	// events on one zero-filled row per UTC day.
	overview := call(http.MethodGet, "/api/admin/growth/promo-codes/overview?days=7", "", http.StatusOK)
	series, _ := overview["series"].([]any)
	if overview["days"] != float64(7) || len(series) != 7 {
		t.Fatalf("overview = %v, want 7 daily rows", overview)
	}
	windowStats, _ := overview["stats"].(map[string]any)
	if windowStats == nil || windowStats["expired"].(float64) < 1 {
		t.Fatalf("overview stats = %v, want the expired redemption counted", windowStats)
	}
	startedEvents := 0.0
	for _, raw := range series {
		startedEvents += raw.(map[string]any)["started"].(float64)
	}
	// Three of the five Checkouts opened inside the week; the 30- and 40-day
	// ones fall outside it.
	if startedEvents != 3 {
		t.Fatalf("started events in series = %v, want the three inside the window", startedEvents)
	}

	archived := call(http.MethodPost, "/api/admin/growth/promo-codes/"+id+"/archive", "", http.StatusOK)
	if archived["status"] != "archived" || archived["archived_at"] == nil {
		t.Fatalf("archived = %v", archived)
	}
	call(http.MethodPost, "/api/admin/growth/promo-codes/"+id+"/archive", "", http.StatusOK)
	if got := call(http.MethodGet, "/api/admin/growth/promo-codes?status=archived&q=itest-con", "", http.StatusOK); got["total"] != float64(1) {
		t.Fatalf("archived filter = %v", got)
	}
	restored := call(http.MethodPost, "/api/admin/growth/promo-codes/"+id+"/restore", "", http.StatusOK)
	if restored["status"] != "live" || restored["archived_at"] != nil {
		t.Fatalf("restored = %v", restored)
	}

	var actions []string
	rows, err := pool.Query(ctx, `
select action from platform.audit_logs
where actor_profile_id = $1::uuid and resource = 'promo_codes' order by created_at, id`, ownerID)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var a string
		if err := rows.Scan(&a); err != nil {
			t.Fatal(err)
		}
		actions = append(actions, a)
	}
	rows.Close()
	// Four creates: the typed code, the generated one and two keyed ones; the
	// keyed retry replays and writes nothing.
	want := "growth.promo_create,growth.promo_create,growth.promo_create,growth.promo_create," +
		"growth.promo_update,growth.promo_archive,growth.promo_restore"
	if strings.Join(actions, ",") != want {
		t.Fatalf("audit actions = %v, want %s (a repeated archive or replayed create writes nothing)", actions, want)
	}
}
