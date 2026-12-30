//go:build integration

package extstorage

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/extkit"
)

// Run: TEST_DATABASE_URL=postgres://... go test -tags=integration ./internal/domains/enterprise/extstorage/
const (
	extStorageOwnerID = "30000000-0000-4000-8000-000000000611"
	extStorageOtherID = "30000000-0000-4000-8000-000000000612"
)

func openExtStorageTestDB(t *testing.T) (context.Context, *pgxpool.Pool, *Repository) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.extension_account_storage where profile_id = any($1::uuid[])`, []string{extStorageOwnerID, extStorageOtherID})
		_, _ = pool.Exec(ctx, `delete from identity.users where id = any($1::uuid[])`, []string{extStorageOwnerID, extStorageOtherID})
	}
	cleanup()
	t.Cleanup(cleanup)
	for _, id := range []string{extStorageOwnerID, extStorageOtherID} {
		if _, err := pool.Exec(ctx,
			`insert into identity.users (id, email, display_name) values ($1, $2, 'Extension Storage')`,
			id, id+"@example.test"); err != nil {
			t.Fatal(err)
		}
	}
	return ctx, pool, NewRepository(database.NewDB(pool))
}

func TestRepositoryRoundTripAgainstPostgres(t *testing.T) {
	ctx, _, repo := openExtStorageTestDB(t)

	if _, err := repo.Get(ctx, extStorageOwnerID, "acme", "goal"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("missing key err = %v", err)
	}
	if err := repo.Put(ctx, extStorageOwnerID, "acme", "goal", json.RawMessage(`{"daily":3}`), DefaultLimits); err != nil {
		t.Fatal(err)
	}
	if err := repo.Put(ctx, extStorageOwnerID, "acme", "goal", json.RawMessage(`{"daily":4}`), DefaultLimits); err != nil {
		t.Fatal(err)
	}
	got, err := repo.Get(ctx, extStorageOwnerID, "acme", "goal")
	if err != nil || string(got) != `{"daily": 4}` {
		t.Fatalf("get = %s, %v", got, err)
	}
	if _, err := repo.Get(ctx, extStorageOtherID, "acme", "goal"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("another account read the value: %v", err)
	}
	keys, err := repo.Keys(ctx, extStorageOwnerID, "acme")
	if err != nil || len(keys) != 1 || keys[0] != "goal" {
		t.Fatalf("keys = %v, %v", keys, err)
	}
	if err := repo.Delete(ctx, extStorageOwnerID, "acme", "goal"); err != nil {
		t.Fatal(err)
	}
	if keys, _ := repo.Keys(ctx, extStorageOwnerID, "acme"); len(keys) != 0 {
		t.Fatalf("keys after delete = %v", keys)
	}
}

func TestConcurrentWritesAgainstOneVersion(t *testing.T) {
	ctx, _, repo := openExtStorageTestDB(t)
	const extension, key = "erp-price-tags", "project.a"
	if err := repo.Put(ctx, extStorageOwnerID, extension, key, json.RawMessage(`{"name":"first"}`), DefaultLimits); err != nil {
		t.Fatal(err)
	}
	current, err := repo.Get(ctx, extStorageOwnerID, extension, key)
	if err != nil {
		t.Fatal(err)
	}
	limits := DefaultLimits
	limits.expectedVersion = extkit.AccountKVVersion(current)
	results := make(chan error, 2)
	for _, next := range []string{`{"name":"left"}`, `{"name":"right"}`} {
		go func() {
			results <- repo.Put(ctx, extStorageOwnerID, extension, key, json.RawMessage(next), limits)
		}()
	}
	a, b := <-results, <-results
	if !((a == nil && errors.Is(b, ErrVersionChanged)) || (b == nil && errors.Is(a, ErrVersionChanged))) {
		t.Fatalf("expected one accepted write and one conflict, got %v and %v", a, b)
	}
}

// Concurrent writes of new keys must not overshoot the cap.
func TestRepositoryKeyCapHoldsUnderConcurrency(t *testing.T) {
	ctx, pool, repo := openExtStorageTestDB(t)
	const limit = 5
	var wg sync.WaitGroup
	errs := make(chan error, 20)
	for i := range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			limits := DefaultLimits
			limits.MaxKeysPerExtension = limit
			errs <- repo.Put(ctx, extStorageOwnerID, "acme", fmt.Sprintf("k%d", i), json.RawMessage(`1`), limits)
		}()
	}
	wg.Wait()
	close(errs)
	var saved, limited int
	for err := range errs {
		switch {
		case err == nil:
			saved++
		case errors.Is(err, ErrKeyLimit):
			limited++
		default:
			t.Fatal(err)
		}
	}
	var stored int
	if err := pool.QueryRow(ctx, `select count(*) from platform.extension_account_storage where profile_id = $1`, extStorageOwnerID).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if saved != limit || limited != 20-limit || stored != limit {
		t.Fatalf("saved=%d limited=%d stored=%d, want %d stored", saved, limited, stored, limit)
	}
}

func TestSchemaRejectsOversizedValuesAndBadIdentifiers(t *testing.T) {
	ctx, pool, _ := openExtStorageTestDB(t)
	for name, args := range map[string][]any{
		"bad extension":  {"Acme", "k", `1`},
		"bad key":        {"acme", "bad key", `1`},
		"dot key":        {"acme", "..", `1`},
		"long extension": {"a" + strings.Repeat("b", 200), "k", `1`},
		"huge value":     {"acme", "k", fmt.Sprintf(`"%070000d"`, 0)},
	} {
		_, err := pool.Exec(ctx, `
insert into platform.extension_account_storage (profile_id, extension_id, key, value)
values ($1, $2, $3, $4::jsonb)`, append([]any{extStorageOwnerID}, args...)...)
		if err == nil {
			t.Fatalf("%s: insert succeeded", name)
		}
	}
}

// Valid JSON that jsonb cannot hold, or whose stored text outgrows the limit,
// is the client's fault and must not surface as a server error.
func TestRepositoryClassifiesUnstorableValues(t *testing.T) {
	ctx, _, repo := openExtStorageTestDB(t)
	for value, want := range map[string]error{
		`"\u0000"`:   ErrInvalidValue,
		`"\ud800"`:   ErrInvalidValue,
		`[1e100000]`: ErrValueTooLarge,
	} {
		if err := repo.Put(ctx, extStorageOwnerID, "acme", "k", json.RawMessage(value), DefaultLimits); !errors.Is(err, want) {
			t.Fatalf("%s: err = %v, want %v", value, err, want)
		}
	}
}

// Extension IDs are not checked against installed packs, so the account-wide
// caps are what stop made-up IDs from multiplying the per-extension cap.
func TestRepositoryAccountQuotaSpansExtensions(t *testing.T) {
	ctx, _, repo := openExtStorageTestDB(t)
	limits := Limits{MaxStoredValueBytes: 1024, MaxKeysPerExtension: 10, MaxKeysPerAccount: 3, MaxBytesPerAccount: 40}
	for i, ext := range []string{"a1", "a2", "a3"} {
		if err := repo.Put(ctx, extStorageOwnerID, ext, "k", json.RawMessage(`"0123456789"`), limits); err != nil {
			t.Fatalf("put %d: %v", i, err)
		}
	}
	if err := repo.Put(ctx, extStorageOwnerID, "a4", "k", json.RawMessage(`1`), limits); !errors.Is(err, ErrAccountQuota) {
		t.Fatalf("fourth key: err = %v, want ErrAccountQuota", err)
	}
	if err := repo.Put(ctx, extStorageOwnerID, "a1", "k", json.RawMessage(`"`+strings.Repeat("x", 20)+`"`), limits); !errors.Is(err, ErrAccountQuota) {
		t.Fatalf("growing past the byte cap: err = %v, want ErrAccountQuota", err)
	}
	if err := repo.Put(ctx, extStorageOwnerID, "a1", "k", json.RawMessage(`"short"`), limits); err != nil {
		t.Fatalf("overwrite within the caps: %v", err)
	}
	if err := repo.Put(ctx, extStorageOtherID, "a4", "k", json.RawMessage(`1`), limits); err != nil {
		t.Fatalf("the quota is per account: %v", err)
	}
}
