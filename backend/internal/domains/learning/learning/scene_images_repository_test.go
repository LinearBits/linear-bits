package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

type fakeSceneImageObjectStore struct {
	objects map[string][]byte
	durable bool
	getErr  error
}

func (f *fakeSceneImageObjectStore) Upload(_ context.Context, key string, r io.Reader, _ string) (string, error) {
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

func (f *fakeSceneImageObjectStore) Download(_ context.Context, key string) (io.ReadCloser, error) {
	if f.getErr != nil {
		return nil, f.getErr
	}
	b, ok := f.objects[key]
	if !ok {
		return nil, storage.ErrNotFound
	}
	return io.NopCloser(bytes.NewReader(b)), nil
}

func (f *fakeSceneImageObjectStore) Delete(_ context.Context, key string) error {
	delete(f.objects, key)
	return nil
}

func (f *fakeSceneImageObjectStore) CanReleaseDatabaseCopy() bool {
	return f.durable
}

func TestMemorySceneImageStorageKey(t *testing.T) {
	t.Parallel()

	hash := strings.Repeat("a", 64)
	tests := []struct {
		name string
		mime string
		want string
	}{
		{name: "webp", mime: "image/webp", want: "private/scene-images/" + hash + ".webp"},
		{name: "png", mime: "image/png", want: "private/scene-images/" + hash + ".png"},
		{name: "jpeg", mime: "image/jpeg", want: "private/scene-images/" + hash + ".jpg"},
		{name: "unsupported", mime: "image/gif", want: ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := memorySceneImageStorageKey(hash, tt.mime); got != tt.want {
				t.Fatalf("memorySceneImageStorageKey(%q) = %q, want %q", tt.mime, got, tt.want)
			}
		})
	}
}

func TestReadVerifiedSceneImage(t *testing.T) {
	t.Parallel()

	payload := []byte("verified-webp-bytes")
	sum := sha256.Sum256(payload)
	wantHash := hex.EncodeToString(sum[:])
	key := memorySceneImageStorageKey(wantHash, "image/webp")

	t.Run("returns verified bytes", func(t *testing.T) {
		t.Parallel()
		store := &fakeSceneImageObjectStore{
			durable: true,
			objects: map[string][]byte{key: payload},
		}
		got, err := readVerifiedSceneImage(context.Background(), store, key, wantHash, len(payload))
		if err != nil {
			t.Fatalf("readVerifiedSceneImage error: %v", err)
		}
		if !bytes.Equal(got, payload) {
			t.Fatalf("got %q, want %q", got, payload)
		}
	})

	t.Run("rejects size mismatch", func(t *testing.T) {
		t.Parallel()
		store := &fakeSceneImageObjectStore{
			durable: true,
			objects: map[string][]byte{key: payload},
		}
		_, err := readVerifiedSceneImage(context.Background(), store, key, wantHash, len(payload)+1)
		if err == nil || !strings.Contains(err.Error(), "size mismatch") {
			t.Fatalf("err = %v, want size mismatch", err)
		}
	})

	t.Run("rejects checksum mismatch", func(t *testing.T) {
		t.Parallel()
		corrupt := append([]byte(nil), payload...)
		corrupt[0] ^= 0xff
		store := &fakeSceneImageObjectStore{
			durable: true,
			objects: map[string][]byte{key: corrupt},
		}
		_, err := readVerifiedSceneImage(context.Background(), store, key, wantHash, len(payload))
		if err == nil || !strings.Contains(err.Error(), "checksum mismatch") {
			t.Fatalf("err = %v, want checksum mismatch", err)
		}
	})

	t.Run("propagates not found", func(t *testing.T) {
		t.Parallel()
		store := &fakeSceneImageObjectStore{durable: true}
		_, err := readVerifiedSceneImage(context.Background(), store, key, wantHash, len(payload))
		if !errors.Is(err, storage.ErrNotFound) {
			t.Fatalf("err = %v, want ErrNotFound", err)
		}
	})

	t.Run("nil store fails cleanly", func(t *testing.T) {
		t.Parallel()
		_, err := readVerifiedSceneImage(context.Background(), nil, key, wantHash, len(payload))
		if err == nil {
			t.Fatal("expected error for nil store")
		}
	})
}
