package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCopyArtRefusesSourceInsideDestination(t *testing.T) {
	out := t.TempDir()
	art := filepath.Join(out, "assets", "email")
	if err := os.MkdirAll(art, 0o755); err != nil {
		t.Fatal(err)
	}
	keep := filepath.Join(art, "hero.png")
	if err := os.WriteFile(keep, []byte("art"), 0o644); err != nil {
		t.Fatal(err)
	}

	if err := copyArt(out, art); err == nil {
		t.Fatal("copyArt with -art at <out>/assets/email succeeded; want an overlap error")
	}
	if err := copyArt(out, out); err == nil {
		t.Fatal("copyArt with -art containing the destination succeeded; want an overlap error")
	}
	if _, err := os.Stat(keep); err != nil {
		t.Fatalf("source art was deleted: %v", err)
	}
}

func TestCopyArtReplacesDestination(t *testing.T) {
	out := t.TempDir()
	art := t.TempDir()
	if err := os.WriteFile(filepath.Join(art, "hero.png"), []byte("new"), 0o644); err != nil {
		t.Fatal(err)
	}
	stale := filepath.Join(out, "assets", "email", "old.png")
	if err := os.MkdirAll(filepath.Dir(stale), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(stale, []byte("old"), 0o644); err != nil {
		t.Fatal(err)
	}

	if err := copyArt(out, art); err != nil {
		t.Fatalf("copyArt: %v", err)
	}
	if _, err := os.Stat(stale); !os.IsNotExist(err) {
		t.Fatalf("stale art survived: %v", err)
	}
	got, err := os.ReadFile(filepath.Join(out, "assets", "email", "hero.png"))
	if err != nil || string(got) != "new" {
		t.Fatalf("copied art = %q, %v; want \"new\"", got, err)
	}
}
