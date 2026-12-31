//go:build integration

package feedback

import (
	"bytes"
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestFeedbackScreenshotsObjectStoragePostgres(t *testing.T) {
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

	const reporterID = "51000000-0000-4000-8000-000000000771"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where reporter_profile_id = $1`, reporterID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, reporterID)
	}
	cleanup()
	t.Cleanup(cleanup)

	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'shot771@example.com', 'Shot Tester', false)`, reporterID); err != nil {
		t.Fatal(err)
	}

	store := &fakeScreenshotStore{durable: true}
	repo := NewRepository(database.NewDB(pool), WithScreenshotStorage(store))
	pid := reporterID
	imgBytes := []byte("fake-webp-screenshot-payload-1234567890")

	item, err := repo.Create(ctx, normalizedSubmission{
		SubmitInput: SubmitInput{
			Kind:    "bug",
			Subject: "Bucket screenshot test",
			Message: "Testing bucket offload for feedback screenshots.",
			App:     "learn",
		},
		context: []byte(`{}`),
		screenshot: &screenshotBlob{
			Mime:   "image/webp",
			Width:  640,
			Height: 480,
			Data:   imgBytes,
		},
	}, &pid, "test-agent", "127.0.0.1")
	if err != nil {
		t.Fatalf("Create failed: %v", err)
	}
	if !item.HasScreenshot {
		t.Fatal("expected HasScreenshot=true")
	}

	var (
		dbData       []byte
		dbStorageKey string
	)
	if err := pool.QueryRow(ctx, `
select data, coalesce(storage_key, '')
from platform.product_feedback_screenshots
where feedback_id = $1`, item.ID).Scan(&dbData, &dbStorageKey); err != nil {
		t.Fatalf("inspect screenshot row failed: %v", err)
	}
	if dbData != nil {
		t.Fatalf("expected NULL data in Postgres when durable bucket is enabled, got %d bytes", len(dbData))
	}
	if dbStorageKey == "" {
		t.Fatal("expected non-empty storage_key")
	}

	mime, got, err := repo.Screenshot(ctx, item.ID)
	if err != nil {
		t.Fatalf("Screenshot failed: %v", err)
	}
	if mime != "image/webp" || !bytes.Equal(got, imgBytes) {
		t.Fatalf("Screenshot = (%q, %q), want (image/webp, %q)", mime, got, imgBytes)
	}

	// Verify retention sweep removes both DB row and bucket object.
	removed, err := repo.DeleteScreenshotsOlderThan(ctx, time.Now().UTC().Add(time.Minute), 10)
	if err != nil {
		t.Fatalf("DeleteScreenshotsOlderThan failed: %v", err)
	}
	if removed != 1 {
		t.Fatalf("removed = %d, want 1", removed)
	}
	if _, stillInBucket := store.objects[dbStorageKey]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted by retention sweep", dbStorageKey)
	}

	// Verify Delete removes the bucket object atomically with the ticket.
	item2, err := repo.Create(ctx, normalizedSubmission{
		SubmitInput: SubmitInput{
			Kind:    "bug",
			Subject: "Bucket delete test",
			Message: "Testing atomic ticket delete cleans bucket screenshot.",
			App:     "learn",
		},
		context: []byte(`{}`),
		screenshot: &screenshotBlob{
			Mime:   "image/webp",
			Width:  320,
			Height: 240,
			Data:   imgBytes,
		},
	}, &pid, "test-agent", "127.0.0.1")
	if err != nil {
		t.Fatalf("Create #2 failed: %v", err)
	}
	var key2 string
	if err := pool.QueryRow(ctx, `select storage_key from platform.product_feedback_screenshots where feedback_id = $1`, item2.ID).Scan(&key2); err != nil {
		t.Fatal(err)
	}
	deleted, err := repo.Delete(ctx, item2.ID)
	if err != nil || !deleted {
		t.Fatalf("Delete = (%v, %v), want (true, nil)", deleted, err)
	}
	if _, stillInBucket := store.objects[key2]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted on ticket delete", key2)
	}

	// Verify PurgeScreenshotsForProfile removes bucket objects ahead of GDPR erasure.
	item3, err := repo.Create(ctx, normalizedSubmission{
		SubmitInput: SubmitInput{
			Kind:    "bug",
			Subject: "Bucket purge test",
			Message: "Testing GDPR profile purge cleans bucket screenshot.",
			App:     "learn",
		},
		context: []byte(`{}`),
		screenshot: &screenshotBlob{
			Mime:   "image/webp",
			Width:  320,
			Height: 240,
			Data:   imgBytes,
		},
	}, &pid, "test-agent", "127.0.0.1")
	if err != nil {
		t.Fatalf("Create #3 failed: %v", err)
	}
	var key3 string
	if err := pool.QueryRow(ctx, `select storage_key from platform.product_feedback_screenshots where feedback_id = $1`, item3.ID).Scan(&key3); err != nil {
		t.Fatal(err)
	}
	if err := repo.PurgeScreenshotsForProfile(ctx, reporterID); err != nil {
		t.Fatalf("PurgeScreenshotsForProfile failed: %v", err)
	}
	if _, stillInBucket := store.objects[key3]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted by PurgeScreenshotsForProfile", key3)
	}
}
