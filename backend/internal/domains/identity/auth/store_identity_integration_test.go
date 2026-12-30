//go:build integration

package auth

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func authProviderTestRepos(t *testing.T) (context.Context, *testAccounts, *testAccounts, *pgxpool.Pool) {
	t.Helper()
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)
	poolOne, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(poolOne.Close)
	poolTwo, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(poolTwo.Close)
	if err := database.Migrate(ctx, poolOne); err != nil {
		t.Fatal(err)
	}
	return ctx, newTestAccounts(database.NewDB(poolOne)), newTestAccounts(database.NewDB(poolTwo)), poolOne
}

func uniqueAuthTestPhone() string {
	return fmt.Sprintf("+1999%011d", time.Now().UnixNano()%100000000000)
}

func TestExternalPhoneIdentityConvergesAcrossConcurrentProfiles(t *testing.T) {
	ctx, repoOne, repoTwo, pool := authProviderTestRepos(t)
	guestOne, err := repoOne.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	guestTwo, err := repoTwo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1 or id = $2`, guestOne.ProfileID, guestTwo.ProfileID)
	})

	phone := uniqueAuthTestPhone()
	identity := ExternalIdentity{
		Provider: "phone", Subject: phone, PhoneE164: phone, PhoneVerified: true,
	}
	type result struct {
		profileID string
		err       error
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	var wait sync.WaitGroup
	for _, candidate := range []struct {
		repo      *testAccounts
		profileID string
	}{{repoOne, guestOne.ProfileID}, {repoTwo, guestTwo.ProfileID}} {
		wait.Add(1)
		go func(repo *testAccounts, currentProfileID string) {
			defer wait.Done()
			<-start
			p, _, authErr := repo.AuthenticateExternalIdentity(ctx, identity, currentProfileID)
			if p != nil {
				results <- result{profileID: p.ID, err: authErr}
				return
			}
			results <- result{err: authErr}
		}(candidate.repo, candidate.profileID)
	}
	close(start)
	wait.Wait()
	close(results)

	canonical := ""
	for outcome := range results {
		if outcome.err != nil {
			t.Fatalf("authenticate external identity: %v", outcome.err)
		}
		if outcome.profileID == "" {
			t.Fatal("authentication returned no profile")
		}
		if canonical == "" {
			canonical = outcome.profileID
		} else if outcome.profileID != canonical {
			t.Fatalf("identities diverged: %s != %s", outcome.profileID, canonical)
		}
	}
	var identityCount int
	if err := pool.QueryRow(ctx, `
		select count(*) from identity.auth_identities
		where provider = 'phone' and provider_subject = $1
	`, phone).Scan(&identityCount); err != nil {
		t.Fatal(err)
	}
	if identityCount != 1 {
		t.Fatalf("identity count = %d, want 1", identityCount)
	}
}

func TestOTPChallengeCanOnlyCompleteOnce(t *testing.T) {
	ctx, repoOne, repoTwo, pool := authProviderTestRepos(t)
	guest, err := repoOne.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, guest.ProfileID)
	})
	phone := uniqueAuthTestPhone()
	bindingHash := make([]byte, 32)
	challenge, err := repoOne.ReserveOTPChallenge(ctx, guest.ProfileID, phone, "sms", bindingHash, time.Now().UTC().Add(10*time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	if err := repoOne.ActivateOTPChallenge(ctx, challenge.ID, "VE"+strings.ReplaceAll(challenge.ID, "-", "")); err != nil {
		t.Fatal(err)
	}
	if _, err := repoOne.BeginOTPVerification(ctx, challenge.ID, guest.ProfileID, bindingHash, 5); err != nil {
		t.Fatal(err)
	}

	type result struct {
		profileID string
		err       error
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	var wait sync.WaitGroup
	for _, repo := range []*testAccounts{repoOne, repoTwo} {
		wait.Add(1)
		go func(candidate *testAccounts) {
			defer wait.Done()
			<-start
			p, _, completeErr := candidate.CompleteOTPAuthentication(ctx, challenge.ID, guest.ProfileID)
			if p != nil {
				results <- result{profileID: p.ID, err: completeErr}
				return
			}
			results <- result{err: completeErr}
		}(repo)
	}
	close(start)
	wait.Wait()
	close(results)

	successes := 0
	unavailable := 0
	for outcome := range results {
		switch {
		case outcome.err == nil && outcome.profileID == guest.ProfileID:
			successes++
		case errors.Is(outcome.err, ErrOTPChallengeUnavailable):
			unavailable++
		default:
			t.Fatalf("unexpected completion result: profile=%q err=%v", outcome.profileID, outcome.err)
		}
	}
	if successes != 1 || unavailable != 1 {
		t.Fatalf("successes=%d unavailable=%d", successes, unavailable)
	}
}

func TestOTPChallengeSessionRateLimitIsConcurrentSafe(t *testing.T) {
	ctx, repo, _, pool := authProviderTestRepos(t)
	guest, err := repo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, guest.ProfileID)
	})
	bindingHash := make([]byte, 32)
	bindingHash[0] = 1
	phoneBase := time.Now().UnixNano() % 99999999980
	start := make(chan struct{})
	errorsByRequest := make(chan error, 12)
	var wait sync.WaitGroup
	for index := 0; index < 12; index++ {
		wait.Add(1)
		go func(suffix int) {
			defer wait.Done()
			<-start
			phone := fmt.Sprintf("+1999%011d", phoneBase+int64(suffix))
			_, reserveErr := repo.ReserveOTPChallenge(
				ctx, guest.ProfileID, phone, "sms", bindingHash, time.Now().UTC().Add(10*time.Minute),
			)
			errorsByRequest <- reserveErr
		}(index)
	}
	close(start)
	wait.Wait()
	close(errorsByRequest)

	successes := 0
	rateLimited := 0
	for reserveErr := range errorsByRequest {
		switch {
		case reserveErr == nil:
			successes++
		case errors.Is(reserveErr, ErrOTPStartRateLimited):
			rateLimited++
		default:
			t.Fatalf("unexpected reserve error: %v", reserveErr)
		}
	}
	if successes != 10 || rateLimited != 2 {
		t.Fatalf("successes=%d rateLimited=%d, want 10 and 2", successes, rateLimited)
	}
}

func TestReplacePasswordResetTokenSerializesConcurrentRequests(t *testing.T) {
	ctx, repoOne, repoTwo, pool := authProviderTestRepos(t)
	guest, err := repoOne.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, guest.ProfileID)
	})

	start := make(chan struct{})
	errorsByRequest := make(chan error, 2)
	var wait sync.WaitGroup
	for index, repo := range []*testAccounts{repoOne, repoTwo} {
		wait.Add(1)
		go func(candidate *testAccounts, suffix int) {
			defer wait.Done()
			<-start
			_, replaceErr := candidate.ReplacePasswordResetToken(
				ctx, guest.ProfileID, fmt.Sprintf("concurrent-reset-%d-%d", time.Now().UnixNano(), suffix),
				"integration-test", time.Now().UTC().Add(time.Hour),
			)
			errorsByRequest <- replaceErr
		}(repo, index)
	}
	close(start)
	wait.Wait()
	close(errorsByRequest)
	for replaceErr := range errorsByRequest {
		if replaceErr != nil {
			t.Fatalf("replace password reset token: %v", replaceErr)
		}
	}
	var total, active int
	if err := pool.QueryRow(ctx, `
		select count(*), count(*) filter (where used_at is null)
		from identity.password_reset_tokens
		where profile_id = $1
	`, guest.ProfileID).Scan(&total, &active); err != nil {
		t.Fatal(err)
	}
	if total != 2 || active != 1 {
		t.Fatalf("reset tokens total=%d active=%d, want total=2 active=1", total, active)
	}
}

func TestConsumePasswordResetCommitsPasswordTokenAndSessionEpoch(t *testing.T) {
	ctx, repo, _, pool := authProviderTestRepos(t)
	guest, err := repo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	user, err := repo.CreatePasswordUser(ctx, fmt.Sprintf("reset-%d@example.com", time.Now().UnixNano()), "", "old-password-hash", "Reset User")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id in ($1, $2)`, guest.ProfileID, user.ProfileID)
	})
	guestHash := fmt.Sprintf("reset-guest-%d", time.Now().UnixNano())
	if _, err := repo.ReplacePasswordResetToken(ctx, guest.ProfileID, guestHash, "integration-test", time.Now().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if pid, err := repo.ConsumePasswordReset(ctx, guestHash, "should-fail"); err != nil || pid != "" {
		t.Fatalf("anonymous guest reset should be refused: got %q, %v", pid, err)
	}
	beforeEpoch, err := repo.SessionEpoch(ctx, user.ProfileID)
	if err != nil {
		t.Fatal(err)
	}
	tokenHash := fmt.Sprintf("reset-integration-%d", time.Now().UnixNano())
	if _, err := repo.ReplacePasswordResetToken(ctx, user.ProfileID, tokenHash, "integration-test", time.Now().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	profileID, err := repo.ConsumePasswordReset(ctx, tokenHash, "new-password-hash")
	if err != nil || profileID != user.ProfileID {
		t.Fatalf("consume result = %q, %v", profileID, err)
	}
	var storedHash string
	var used bool
	var afterEpoch int
	if err := pool.QueryRow(ctx, `
		select p.password_hash, p.session_epoch, t.used_at is not null
		from identity.users p join identity.password_reset_tokens t on t.profile_id = p.id
		where p.id = $1 and t.token_hash = $2
	`, user.ProfileID, tokenHash).Scan(&storedHash, &afterEpoch, &used); err != nil {
		t.Fatal(err)
	}
	if storedHash != "new-password-hash" || afterEpoch != beforeEpoch+1 || !used {
		t.Fatalf("reset state = hash %q, epoch %d, used %t", storedHash, afterEpoch, used)
	}
	profileID, err = repo.ConsumePasswordReset(ctx, tokenHash, "replay-hash")
	if err != nil || profileID != "" {
		t.Fatalf("replay result = %q, %v", profileID, err)
	}
}
