package feedback

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

const (
	feedbackScreenshotStoragePrefix  = "private/feedback-screenshots/"
	feedbackScreenshotStorageTimeout = 30 * time.Second
	feedbackScreenshotDeleteTimeout  = 15 * time.Second
	feedbackScreenshotMaxBytes       = 3 << 20
)

func newScreenshotStorageKey(mimeType string) string {
	return feedbackScreenshotStoragePrefix + uuid.NewString() + screenshotExtension(mimeType)
}

func uploadFeedbackScreenshot(
	ctx context.Context,
	store ScreenshotStorage,
	mimeType string,
	data []byte,
) (string, bool, error) {
	if !storage.IsDurable(store) || len(data) == 0 {
		return "", false, nil
	}
	key := newScreenshotStorageKey(mimeType)
	uploadCtx, cancel := context.WithTimeout(ctx, feedbackScreenshotStorageTimeout)
	defer cancel()
	if _, err := store.Upload(uploadCtx, key, bytes.NewReader(data), mimeType); err != nil {
		return "", false, err
	}
	return key, true, nil
}

func downloadFeedbackScreenshot(
	ctx context.Context,
	store ScreenshotStorage,
	key string,
) ([]byte, error) {
	if store == nil {
		return nil, errors.New("feedback screenshot object storage unavailable")
	}
	readCtx, cancel := context.WithTimeout(ctx, feedbackScreenshotStorageTimeout)
	defer cancel()
	rc, err := store.Download(readCtx, key)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rc.Close() }()
	data, err := io.ReadAll(io.LimitReader(rc, feedbackScreenshotMaxBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read feedback screenshot object: %w", err)
	}
	if len(data) == 0 {
		return nil, storage.ErrNotFound
	}
	if len(data) > feedbackScreenshotMaxBytes {
		return nil, fmt.Errorf("feedback screenshot object exceeds %d bytes", feedbackScreenshotMaxBytes)
	}
	return data, nil
}

func deleteFeedbackScreenshotErr(ctx context.Context, store ScreenshotStorage, key string) error {
	if store == nil || key == "" {
		return nil
	}
	delCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), feedbackScreenshotDeleteTimeout)
	defer cancel()
	if err := store.Delete(delCtx, key); err != nil && !errors.Is(err, storage.ErrNotFound) {
		return fmt.Errorf("delete screenshot object %q: %w", key, err)
	}
	return nil
}

func deleteFeedbackScreenshot(ctx context.Context, store ScreenshotStorage, key string) {
	if err := deleteFeedbackScreenshotErr(ctx, store, key); err != nil {
		slog.WarnContext(ctx, "feedback: failed to delete screenshot object", "key", key, "error", err)
	}
}

// PurgeScreenshotsForProfile deletes every bucket-backed screenshot belonging
// to profileID's feedback reports before account erasure removes the rows.
func (r *Repository) PurgeScreenshotsForProfile(ctx context.Context, profileID string) error {
	if r == nil || r.screenshots == nil {
		return nil
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return fmt.Errorf("feedback: parse profile id for screenshot purge: %w", err)
	}
	rows, err := r.db.Pool().Query(ctx, `
select s.storage_key
from platform.product_feedback_screenshots s
join platform.feedback_tickets f on f.id = s.feedback_id
where f.reporter_profile_id = $1::uuid
  and s.storage_key is not null
  and s.storage_key <> ''`, database.PgUUIDString(uid))
	if err != nil {
		slog.WarnContext(ctx, "feedback: list screenshots for profile purge failed", "profile", profileID, "error", err)
		return fmt.Errorf("feedback: list screenshots for profile purge: %w", err)
	}
	defer rows.Close()
	var (
		keys []string
		errs []error
	)
	for rows.Next() {
		var key string
		if scanErr := rows.Scan(&key); scanErr != nil {
			errs = append(errs, fmt.Errorf("feedback: scan screenshot key for profile purge: %w", scanErr))
			continue
		}
		if key != "" {
			keys = append(keys, key)
		}
	}
	if err := rows.Err(); err != nil {
		slog.WarnContext(ctx, "feedback: iterate screenshots for profile purge failed", "profile", profileID, "error", err)
		errs = append(errs, fmt.Errorf("feedback: iterate screenshots for profile purge: %w", err))
	}
	for _, key := range keys {
		if delErr := deleteFeedbackScreenshotErr(ctx, r.screenshots, key); delErr != nil {
			slog.WarnContext(ctx, "feedback: failed to delete screenshot object", "profile", profileID, "key", key, "error", delErr)
			errs = append(errs, delErr)
		}
	}
	return errors.Join(errs...)
}
