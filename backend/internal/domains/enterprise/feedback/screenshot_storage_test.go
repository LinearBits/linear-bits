package feedback

import (
	"bytes"
	"context"
	"errors"
	"io"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

type fakeScreenshotStore struct {
	objects   map[string][]byte
	durable   bool
	uploadErr error
	getErr    error
	deleted   []string
}

func (f *fakeScreenshotStore) Upload(_ context.Context, key string, r io.Reader, _ string) (string, error) {
	if f.uploadErr != nil {
		return "", f.uploadErr
	}
	b, err := io.ReadAll(r)
	if err != nil {
		return "", err
	}
	if f.objects == nil {
		f.objects = map[string][]byte{}
	}
	f.objects[key] = b
	return "/" + key, nil
}

func (f *fakeScreenshotStore) Download(_ context.Context, key string) (io.ReadCloser, error) {
	if f.getErr != nil {
		return nil, f.getErr
	}
	b, ok := f.objects[key]
	if !ok {
		return nil, storage.ErrNotFound
	}
	return io.NopCloser(bytes.NewReader(b)), nil
}

func (f *fakeScreenshotStore) Delete(_ context.Context, key string) error {
	f.deleted = append(f.deleted, key)
	delete(f.objects, key)
	return nil
}

func (f *fakeScreenshotStore) CanReleaseDatabaseCopy() bool {
	return f.durable
}

func TestUploadAndDownloadFeedbackScreenshot(t *testing.T) {
	t.Parallel()

	t.Run("skips non-durable store", func(t *testing.T) {
		t.Parallel()
		store := &fakeScreenshotStore{durable: false}
		key, uploaded, err := uploadFeedbackScreenshot(context.Background(), store, "image/webp", []byte("img"))
		if err != nil || uploaded || key != "" {
			t.Fatalf("got (%q, %v, %v), want (\"\", false, nil)", key, uploaded, err)
		}
	})

	t.Run("uploads and reads back on durable store", func(t *testing.T) {
		t.Parallel()
		store := &fakeScreenshotStore{durable: true}
		want := []byte("webp-screenshot-payload")
		key, uploaded, err := uploadFeedbackScreenshot(context.Background(), store, "image/webp", want)
		if err != nil || !uploaded {
			t.Fatalf("upload failed: uploaded=%v err=%v", uploaded, err)
		}
		if !strings.HasPrefix(key, "private/feedback-screenshots/") || !strings.HasSuffix(key, ".webp") {
			t.Fatalf("unexpected key %q", key)
		}
		got, err := downloadFeedbackScreenshot(context.Background(), store, key)
		if err != nil {
			t.Fatalf("download failed: %v", err)
		}
		if !bytes.Equal(got, want) {
			t.Fatalf("got %q, want %q", got, want)
		}
		deleteFeedbackScreenshot(context.Background(), store, key)
		if _, err := downloadFeedbackScreenshot(context.Background(), store, key); !errors.Is(err, storage.ErrNotFound) {
			t.Fatalf("after delete err = %v, want ErrNotFound", err)
		}
	})

	t.Run("rejects oversized object", func(t *testing.T) {
		t.Parallel()
		store := &fakeScreenshotStore{
			durable: true,
			objects: map[string][]byte{
				"private/feedback-screenshots/big.png": make([]byte, feedbackScreenshotMaxBytes+1),
			},
		}
		_, err := downloadFeedbackScreenshot(context.Background(), store, "private/feedback-screenshots/big.png")
		if err == nil || !strings.Contains(err.Error(), "exceeds") {
			t.Fatalf("err = %v, want exceeds cap error", err)
		}
	})
}
