package crypto

import (
	"bytes"
	"errors"
	"testing"
)

var secretBoxTestKey = bytes.Repeat([]byte{7}, SecretBoxKeySize)

func TestSecretBoxRoundTripAndErrors(t *testing.T) {
	t.Parallel()
	b := NewSecretBox(secretBoxTestKey, "test")
	sealed, err := b.Seal("s3cret", "company-1")
	if err != nil {
		t.Fatal(err)
	}
	if !IsSecretBoxSealed(sealed) || sealed == "s3cret" {
		t.Fatalf("sealed=%q", sealed)
	}
	got, err := b.Open(sealed, "company-1")
	if err != nil || got != "s3cret" {
		t.Fatalf("Open = %q, %v", got, err)
	}
	if _, err := b.Open(sealed, "company-2"); !errors.Is(err, ErrSecretBoxOpen) {
		t.Fatalf("wrong aad err=%v", err)
	}
	if _, err := NewSecretBox(secretBoxTestKey, "other").Open(sealed, "company-1"); !errors.Is(err, ErrSecretBoxOpen) {
		t.Fatalf("wrong purpose err=%v", err)
	}
	other := bytes.Repeat([]byte{8}, SecretBoxKeySize)
	if _, err := NewSecretBox(other, "test").Open(sealed, "company-1"); !errors.Is(err, ErrSecretBoxOpen) {
		t.Fatalf("wrong key err=%v", err)
	}
	for _, bad := range []string{"", "plain", "enc:v1:!!!", "enc:v1:AAAA"} {
		if _, err := b.Open(bad, "company-1"); !errors.Is(err, ErrSecretBoxOpen) {
			t.Fatalf("Open(%q) err=%v", bad, err)
		}
	}
}

func TestSecretBoxRotationAndReencrypt(t *testing.T) {
	t.Parallel()
	oldKey := bytes.Repeat([]byte{3}, SecretBoxKeySize)
	newKey := bytes.Repeat([]byte{9}, SecretBoxKeySize)
	oldBox := NewSecretBox(oldKey, "webhooks")
	sealedOld, err := oldBox.Seal("whsec_123", "tenant-1")
	if err != nil {
		t.Fatal(err)
	}

	rotated := NewSecretBoxWithRotation(newKey, [][]byte{oldKey}, "webhooks")
	plain, err := rotated.Open(sealedOld, "tenant-1")
	if err != nil || plain != "whsec_123" {
		t.Fatalf("rotated.Open = %q, %v", plain, err)
	}
	resealed, changed, err := rotated.Reencrypt(sealedOld, "tenant-1")
	if err != nil || !changed || resealed == sealedOld {
		t.Fatalf("Reencrypt(old) changed=%v err=%v", changed, err)
	}
	if plain, err := NewSecretBox(newKey, "webhooks").Open(resealed, "tenant-1"); err != nil || plain != "whsec_123" {
		t.Fatalf("newBox.Open(resealed) = %q, %v", plain, err)
	}
	if unchanged, changed, err := rotated.Reencrypt(resealed, "tenant-1"); err != nil || changed || unchanged != resealed {
		t.Fatalf("Reencrypt(active) changed=%v err=%v", changed, err)
	}
}
