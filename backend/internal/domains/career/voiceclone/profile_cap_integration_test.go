//go:build integration

package voiceclone

import (
	"context"
	"errors"
	"fmt"
	"os"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The cap has to hold in the database, where concurrent requests meet: a count
// followed by an insert in two statements lets every request in a burst read the
// same count. Counting and inserting under a per-owner lock makes the burst
// queue up and see each other's rows.
func TestRepositoryCapsProfilesPerOwnerUnderConcurrencyIntegration(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const owner = "profile-cap-integration-owner"
	const other = "profile-cap-integration-other"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from public.voice_profiles where owner_key in ($1, $2)`, owner, other)
	}
	cleanup()
	t.Cleanup(cleanup)

	repo := NewRepository(database.NewDB(pool))
	const concurrent = 12
	errs := make([]error, concurrent)
	var wg sync.WaitGroup
	for i := range concurrent {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = repo.CreateProfile(ctx, owner, fmt.Sprintf("voice %d", i), fmt.Sprintf("/tmp/cap-%d.wav", i), "audio/wav", voiceConsentVersion)
		}()
	}
	wg.Wait()

	created, capped := 0, 0
	for _, err := range errs {
		switch {
		case err == nil:
			created++
		case errors.Is(err, ErrTooManyProfiles):
			capped++
		default:
			t.Errorf("unexpected error: %v", err)
		}
	}
	if created != maxProfilesPerOwner || capped != concurrent-maxProfilesPerOwner {
		t.Fatalf("%d created and %d refused, want %d and %d", created, capped, maxProfilesPerOwner, concurrent-maxProfilesPerOwner)
	}
	stored, err := repo.ListProfiles(ctx, owner)
	if err != nil || len(stored) != maxProfilesPerOwner {
		t.Fatalf("stored %d profiles (err %v), want the cap of %d", len(stored), err, maxProfilesPerOwner)
	}

	// The cap is per account: another owner is unaffected, and a deletion frees a slot.
	if _, err := repo.CreateProfile(ctx, other, "elsewhere", "/tmp/other.wav", "audio/wav", voiceConsentVersion); err != nil {
		t.Fatalf("another owner's first profile: %v", err)
	}
	if deleted, err := repo.DeleteProfile(ctx, stored[0].ID, owner); err != nil || !deleted {
		t.Fatalf("delete = %v, %v", deleted, err)
	}
	if _, err := repo.CreateProfile(ctx, owner, "after delete", "/tmp/after.wav", "audio/wav", voiceConsentVersion); err != nil {
		t.Fatalf("a slot freed by a delete was not reusable: %v", err)
	}
	if _, err := repo.CreateProfile(ctx, owner, "over again", "/tmp/over.wav", "audio/wav", voiceConsentVersion); !errors.Is(err, ErrTooManyProfiles) {
		t.Fatalf("profile past the cap: err=%v, want ErrTooManyProfiles", err)
	}
}
