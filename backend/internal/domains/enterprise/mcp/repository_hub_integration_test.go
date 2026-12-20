//go:build integration

package mcp

import (
	"context"
	"encoding/json"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestCachedToolsOutliveAFailedSyncButNotTheirEndpoint(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	db, err := database.Open(t.Context(), config.Database{URL: dsn})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	var profileID string
	if err := db.Pool().QueryRow(t.Context(),
		`insert into public.profiles (display_name) values ('mcp hub test') returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = db.Pool().Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, profileID)
	})

	repo := NewRepository(db)
	created, err := repo.CreateExternalServer(t.Context(), profileID, "Docs", "https://one.example.test/mcp", "none", nil, "", true)
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.UpdateExternalServerCache(t.Context(), profileID, created.ID,
		json.RawMessage(`[{"name":"search"}]`), nil, nil, nil, "connected", ""); err != nil {
		t.Fatal(err)
	}
	expect := func(step string, tools int, status string) {
		t.Helper()
		got, err := repo.GetExternalServer(t.Context(), profileID, created.ID)
		if err != nil || got == nil {
			t.Fatalf("%s: %v, %v", step, got, err)
		}
		if len(got.CachedTools) != tools || got.LastStatus != status {
			t.Fatalf("%s: %d tools, status %q; want %d, %q", step, len(got.CachedTools), got.LastStatus, tools, status)
		}
	}
	expect("synced", 1, "connected")

	if err := repo.RecordExternalServerError(t.Context(), profileID, created.ID, "HTTP 502"); err != nil {
		t.Fatal(err)
	}
	expect("failed sync", 1, "error")

	update := func(endpoint string) {
		t.Helper()
		if _, err := repo.UpdateExternalServer(t.Context(), profileID, created.ID, nil, &endpoint, nil, nil, nil, false, nil, nil); err != nil {
			t.Fatal(err)
		}
	}
	update("https://one.example.test/mcp")
	expect("same endpoint", 1, "error")
	update("https://two.example.test/mcp")
	expect("new endpoint", 0, "error")
}
