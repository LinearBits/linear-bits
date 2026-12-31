package problemcanvas

import (
	"bytes"
	"context"
	"errors"
	"io"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

type fakeVersionStore struct {
	objects map[string][]byte
	durable bool
	deleted []string
}

func (f *fakeVersionStore) Upload(_ context.Context, key string, r io.Reader, _ string) (string, error) {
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

func (f *fakeVersionStore) Download(_ context.Context, key string) (io.ReadCloser, error) {
	b, ok := f.objects[key]
	if !ok {
		return nil, storage.ErrNotFound
	}
	return io.NopCloser(bytes.NewReader(b)), nil
}

func (f *fakeVersionStore) Delete(_ context.Context, key string) error {
	f.deleted = append(f.deleted, key)
	delete(f.objects, key)
	return nil
}

func (f *fakeVersionStore) CanReleaseDatabaseCopy() bool {
	return f.durable
}

func TestCanvasVersionObjectLifecycle(t *testing.T) {
	t.Parallel()

	when := time.Date(2026, 12, 26, 15, 0, 0, 123456000, time.UTC)
	doc := []byte("yjs-canvas-snapshot")

	t.Run("non-durable store skips upload", func(t *testing.T) {
		t.Parallel()
		store := &fakeVersionStore{durable: false}
		key, uploaded, err := uploadCanvasVersionObject(context.Background(), store, "owner-1", "two-sum", when, doc)
		if err != nil || uploaded || key != "" {
			t.Fatalf("got (%q, %v, %v), want skipped", key, uploaded, err)
		}
	})

	t.Run("durable store uploads, downloads, isolates items, and deletes", func(t *testing.T) {
		t.Parallel()
		store := &fakeVersionStore{durable: true}
		k1, uploaded, err := uploadCanvasVersionObject(context.Background(), store, "owner-1", "two-sum", when, doc)
		if err != nil || !uploaded {
			t.Fatalf("upload 1 failed: uploaded=%v err=%v", uploaded, err)
		}
		k2, uploaded, err := uploadCanvasVersionObject(context.Background(), store, "owner-1", "three-sum", when, doc)
		if err != nil || !uploaded {
			t.Fatalf("upload 2 failed: uploaded=%v err=%v", uploaded, err)
		}
		if k1 == k2 {
			t.Fatalf("different items must not collide: %q", k1)
		}
		if !strings.HasPrefix(k1, "private/problem-canvas-versions/owner-1/") {
			t.Fatalf("unexpected key %q", k1)
		}
		got, err := downloadCanvasVersionObject(context.Background(), store, k1)
		if err != nil {
			t.Fatalf("download failed: %v", err)
		}
		if !bytes.Equal(got, doc) {
			t.Fatalf("got %q, want %q", got, doc)
		}
		deleteCanvasVersionObject(context.Background(), store, k1)
		if _, err := downloadCanvasVersionObject(context.Background(), store, k1); !errors.Is(err, storage.ErrNotFound) {
			t.Fatalf("after delete err = %v, want ErrNotFound", err)
		}
	})

	t.Run("rejects oversized object", func(t *testing.T) {
		t.Parallel()
		store := &fakeVersionStore{
			durable: true,
			objects: map[string][]byte{
				"private/problem-canvas-versions/o/i/1.bin": make([]byte, maxVersionBytes+1),
			},
		}
		_, err := downloadCanvasVersionObject(context.Background(), store, "private/problem-canvas-versions/o/i/1.bin")
		if err == nil || !strings.Contains(err.Error(), "exceeds") {
			t.Fatalf("err = %v, want exceeds cap", err)
		}
	})
}

func TestExportTimestamp(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, 12, 26, 15, 30, 0, 0, time.UTC)
	if got, ok := exportTimestamp(now); !ok || !got.Equal(now) {
		t.Fatalf("time.Time: got (%v, %v)", got, ok)
	}
	if got, ok := exportTimestamp(&now); !ok || !got.Equal(now) {
		t.Fatalf("*time.Time: got (%v, %v)", got, ok)
	}
	if got, ok := exportTimestamp(now.Format(time.RFC3339Nano)); !ok || !got.Equal(now) {
		t.Fatalf("string: got (%v, %v)", got, ok)
	}
	if _, ok := exportTimestamp("not-a-time"); ok {
		t.Fatal("expected false for invalid timestamp string")
	}
}

func TestHydrateExportedVersionsErrReportsInvalidMetadata(t *testing.T) {
	t.Parallel()
	repo := &Repository{versions: &fakeVersionStore{durable: true}}
	err := repo.HydrateExportedVersionsErr(context.Background(), "owner-1", []map[string]any{
		{"item_id": "two-sum", "canvas_updated_at": "bad-ts", "doc": nil},
	})
	if err == nil {
		t.Fatal("expected error for unhydratable exported version row")
	}
}
