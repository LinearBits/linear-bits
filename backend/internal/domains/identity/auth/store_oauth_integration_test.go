//go:build integration

package auth

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestNativeOAuthDatabaseSingleUseAndExpiry(t *testing.T) {
	adminURL := os.Getenv("NATIVE_AUTH_TEST_DATABASE_URL")
	if adminURL == "" {
		t.Skip("NATIVE_AUTH_TEST_DATABASE_URL is not configured (requires disposable database creation rights)")
	}
	setupCtx, cancelSetup := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancelSetup()
	admin, err := pgx.Connect(setupCtx, adminURL)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close(context.Background())
	dbName := fmt.Sprintf("native_auth_test_%d", time.Now().UnixNano())
	quotedName := pgx.Identifier{dbName}.Sanitize()
	if _, err := admin.Exec(setupCtx, "create database "+quotedName); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if _, err := admin.Exec(context.Background(), "drop database "+quotedName+" with (force)"); err != nil {
			t.Errorf("remove disposable test database: %v", err)
		}
	}()
	config, err := pgxpool.ParseConfig(adminURL)
	if err != nil {
		t.Fatal(err)
	}
	config.ConnConfig.Database = dbName
	pool, err := pgxpool.NewWithConfig(setupCtx, config)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	t.Setenv("PLATFORM_ADMIN_EMAIL", identitykit.PlatformAdminEmail)
	if err := database.Migrate(setupCtx, pool); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	profileID := "11111111-1111-4111-8111-111111111111"
	if _, err := pool.Exec(ctx, `insert into identity.users(id) values($1)`, profileID); err != nil {
		t.Fatal(err)
	}
	repo := newTestAccounts(database.NewDB(pool))
	codeHash, challenge, wrongChallenge := sha256.Sum256([]byte("code")), sha256.Sum256([]byte("verifier")), sha256.Sum256([]byte("wrong"))
	for _, native := range []*NativeOAuthRequest{nil, {ClientID: "linearbits-mobile", State: strings.Repeat("s", 43), CodeChallenge: challenge[:]}} {
		state := OAuthState{Provider: "google", ProfileID: profileID, NonceHash: challenge[:], SessionBindingHash: challenge[:], PKCEVerifierEnc: bytes.Repeat([]byte("e"), 64), ReturnOrigin: "https://linearbits.com", ReturnTo: "/", ExpiresAt: time.Now().Add(time.Minute), Native: native}
		if err := repo.SaveOAuthState(ctx, codeHash[:], state); err != nil {
			t.Fatal(err)
		}
		read, found, err := repo.ConsumeOAuthState(ctx, codeHash[:], "google")
		if err != nil || !found || read.ProfileID != profileID {
			t.Fatalf("OAuth state round trip: %+v %v %v", read, found, err)
		}
		if native == nil {
			if read.Native != nil {
				t.Fatal("web state unexpectedly became native")
			}
		} else if read.Native == nil || read.Native.ClientID != native.ClientID || read.Native.State != native.State || !bytes.Equal(read.Native.CodeChallenge, challenge[:]) {
			t.Fatal("native state lost callback or PKCE binding")
		}
		if _, replayed, err := repo.ConsumeOAuthState(ctx, codeHash[:], "google"); err != nil || replayed {
			t.Fatal("OAuth state replay accepted")
		}
	}
	code := NativeOAuthCode{ProfileID: profileID, ClientID: "linearbits-mobile", CodeChallenge: challenge[:], SessionEpoch: 9, SignInMethod: "google", AccountCreated: true, ExpiresAt: time.Now().Add(2 * time.Minute)}
	if err := repo.SaveNativeOAuthCode(ctx, codeHash[:], code); err != nil {
		t.Fatal(err)
	}
	if _, found, err := repo.ConsumeNativeOAuthCode(ctx, codeHash[:], wrongChallenge[:], code.ClientID); err != nil || found {
		t.Fatalf("wrong verifier: found=%v err=%v", found, err)
	}
	var retained int
	if err := pool.QueryRow(ctx, `select count(*) from identity.auth_native_exchange_codes`).Scan(&retained); err != nil || retained != 1 {
		t.Fatalf("wrong verifier consumed code: count=%d err=%v", retained, err)
	}
	type outcome struct {
		code  NativeOAuthCode
		found bool
		err   error
	}
	start := make(chan struct{})
	results := make(chan outcome, 12)
	var workers sync.WaitGroup
	for range 12 {
		workers.Add(1)
		go func() {
			defer workers.Done()
			<-start
			result, found, err := repo.ConsumeNativeOAuthCode(ctx, codeHash[:], challenge[:], code.ClientID)
			results <- outcome{result, found, err}
		}()
	}
	close(start)
	workers.Wait()
	close(results)
	winners := 0
	for result := range results {
		if result.err != nil {
			t.Fatal(result.err)
		}
		if result.found {
			winners++
			if result.code.ProfileID != profileID || result.code.SessionEpoch != 9 || result.code.SignInMethod != "google" || !result.code.AccountCreated {
				t.Fatalf("wrong captured account: %+v", result.code)
			}
		}
	}
	if winners != 1 {
		t.Fatalf("concurrent consume winners=%d, want 1", winners)
	}
	code.ExpiresAt = time.Now().Add(-time.Second)
	if err := repo.SaveNativeOAuthCode(ctx, codeHash[:], code); err != nil {
		t.Fatal(err)
	}
	if _, found, err := repo.ConsumeNativeOAuthCode(ctx, codeHash[:], challenge[:], code.ClientID); err != nil || found {
		t.Fatalf("expired code: found=%v err=%v", found, err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.auth_oauth_states(state_hash,native_client_id) values($1,'linearbits-mobile')`, codeHash[:]); err == nil {
		t.Fatal("migration accepted partial native state")
	}
	if _, err := pool.Exec(ctx, `delete from identity.users where id=$1`, profileID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from identity.auth_native_exchange_codes`).Scan(&retained); err != nil || retained != 0 {
		t.Fatal("account erasure retained exchange credentials")
	}
}
