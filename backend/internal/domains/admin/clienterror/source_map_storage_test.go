package clienterror

import (
	"bytes"
	"context"
	"errors"
	"io"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

type fakeSourceMapStore struct {
	objects map[string][]byte
	durable bool
	deleted []string
}

func (f *fakeSourceMapStore) Upload(_ context.Context, key string, r io.Reader, _ string) (string, error) {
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

func (f *fakeSourceMapStore) Download(_ context.Context, key string) (io.ReadCloser, error) {
	b, ok := f.objects[key]
	if !ok {
		return nil, storage.ErrNotFound
	}
	return io.NopCloser(bytes.NewReader(b)), nil
}

func (f *fakeSourceMapStore) Delete(_ context.Context, key string) error {
	f.deleted = append(f.deleted, key)
	delete(f.objects, key)
	return nil
}

func (f *fakeSourceMapStore) CanReleaseDatabaseCopy() bool {
	return f.durable
}

func TestCanonicalSourceMapHash(t *testing.T) {
	t.Parallel()

	h1, err := canonicalSourceMapHash([]byte(`{"version":3,"file":"app.js","mappings":"AAAA"}`))
	if err != nil {
		t.Fatalf("hash1 error: %v", err)
	}
	h2, err := canonicalSourceMapHash([]byte(`{ "mappings" : "AAAA", "file": "app.js", "version": 3 }`))
	if err != nil {
		t.Fatalf("hash2 error: %v", err)
	}
	if h1 != h2 {
		t.Fatalf("semantically equal JSON produced different hashes: %s vs %s", h1, h2)
	}
	h3, err := canonicalSourceMapHash([]byte(`{"version":3,"file":"app.js","mappings":"BBBB"}`))
	if err != nil {
		t.Fatalf("hash3 error: %v", err)
	}
	if h1 == h3 {
		t.Fatal("different JSON produced identical hash")
	}
}

func TestSourceMapObjectLifecycle(t *testing.T) {
	t.Parallel()

	raw := []byte(`{"version":3,"file":"app.js","sources":["src/App.tsx"],"mappings":"AAAA"}`)

	t.Run("non-durable store skips upload", func(t *testing.T) {
		t.Parallel()
		store := &fakeSourceMapStore{durable: false}
		key, digest, uploaded, err := uploadSourceMapObject(context.Background(), store, "rel-1", "app.js", raw)
		if err != nil || uploaded || key != "" || digest != "" {
			t.Fatalf("got (%q, %q, %v, %v), want skipped", key, digest, uploaded, err)
		}
	})

	t.Run("durable store uploads, downloads, isolates releases, and deletes", func(t *testing.T) {
		t.Parallel()
		store := &fakeSourceMapStore{durable: true}
		key1, digest1, uploaded, err := uploadSourceMapObject(context.Background(), store, "rel-1", "app.js", raw)
		if err != nil || !uploaded {
			t.Fatalf("upload 1 failed: uploaded=%v err=%v", uploaded, err)
		}
		key2, digest2, uploaded, err := uploadSourceMapObject(context.Background(), store, "rel-2", "app.js", raw)
		if err != nil || !uploaded {
			t.Fatalf("upload 2 failed: uploaded=%v err=%v", uploaded, err)
		}
		if digest1 != digest2 {
			t.Fatalf("expected matching digests, got %s vs %s", digest1, digest2)
		}
		if key1 == key2 {
			t.Fatalf("different releases must have isolated keys, both got %q", key1)
		}
		if !strings.HasPrefix(key1, "private/error-source-maps/") {
			t.Fatalf("unexpected key prefix: %q", key1)
		}
		got, err := downloadSourceMapObject(context.Background(), store, key1)
		if err != nil {
			t.Fatalf("download failed: %v", err)
		}
		if !bytes.Equal(got, raw) {
			t.Fatalf("got %q, want %q", got, raw)
		}
		deleteSourceMapObject(context.Background(), store, key1)
		if _, err := downloadSourceMapObject(context.Background(), store, key1); !errors.Is(err, storage.ErrNotFound) {
			t.Fatalf("after delete err = %v, want ErrNotFound", err)
		}
		// Deleting rel-1 must not touch rel-2.
		if _, err := downloadSourceMapObject(context.Background(), store, key2); err != nil {
			t.Fatalf("rel-2 should remain readable, got %v", err)
		}
	})
}
