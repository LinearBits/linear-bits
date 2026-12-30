//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/go-sourcemap/sourcemap"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestSourceMapUploadRequiresConfigManage(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, clientErrorsDenyAuth{p: &identitykit.Profile{}}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("POST", "/api/admin/error-source-maps/release/app.js", strings.NewReader(`{}`)))
	if rec.Code != 403 {
		t.Fatalf("status=%d", rec.Code)
	}
}

func TestSourceMapsTranslateOnlyMatchingRelease(t *testing.T) {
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
	raw := `{"version":3,"file":"app.js","sources":["src/Checkout.tsx"],"names":["renderCheckout"],"mappings":"AAAAA"}`
	_, err = pool.Exec(ctx, `insert into platform.error_source_maps(release_id,asset,source_map) values('map-test','app.js',$1::jsonb) on conflict(release_id,asset) do update set source_map=excluded.source_map`, raw)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.error_source_maps where release_id='map-test'`)
	}()
	h := NewHandler(database.NewDB(pool), nil, nil, nil, nil, TestOwnership(database.NewDB(pool)))
	request := httptest.NewRequest("GET", "/", nil)
	stack := "Error: boom\n at render (https://linearbits.com/assets/app.js:1:1)"
	mapped := h.symbolicateErrorStack(request, "map-test", stack)
	if !strings.Contains(mapped, "src/Checkout.tsx") || !strings.Contains(mapped, "renderCheckout") {
		t.Fatalf("unmapped: %s", mapped)
	}
	if h.symbolicateErrorStack(request, "other-release", stack) != "" {
		t.Fatal("used another release's map")
	}
	var report clientErrorReport
	encoded, _ := json.Marshal(report)
	if strings.Contains(string(encoded), "symbolicatedStack") {
		t.Fatal("absent mapping should be omitted")
	}
}

func TestSymbolicatorLoadsEachSourceMapOnce(t *testing.T) {
	raw := []byte(`{"version":3,"file":"app.js","sources":["src/Checkout.tsx"],"names":["renderCheckout"],"mappings":"AAAAA"}`)
	loads := map[string]int{}
	s := &errorStackSymbolicator{
		ctx: context.Background(),
		load: func(_ context.Context, release, asset string) ([]byte, error) {
			loads[release+"/"+asset]++
			if asset != "app.js" {
				return nil, pgx.ErrNoRows
			}
			return raw, nil
		},
		maps: map[[2]string]*sourcemap.Consumer{},
	}
	stack := "Error: boom\n at a (https://linearbits.com/assets/app.js:1:1)\n at b (https://linearbits.com/assets/app.js:1:1)\n at c (https://linearbits.com/assets/vendor.js:1:1)\n at d (https://linearbits.com/assets/vendor.js:2:1)"
	for range 20 {
		if mapped := s.symbolicate("rel", stack); !strings.Contains(mapped, "src/Checkout.tsx") {
			t.Fatalf("unmapped: %s", mapped)
		}
	}
	if loads["rel/app.js"] != 1 || loads["rel/vendor.js"] != 1 {
		t.Fatalf("each map must be read once per request, got %v", loads)
	}
}

func TestSymbolicatorBoundsDistinctSourceMapReads(t *testing.T) {
	reads := 0
	s := &errorStackSymbolicator{
		ctx: context.Background(),
		load: func(context.Context, string, string) ([]byte, error) {
			reads++
			return nil, pgx.ErrNoRows
		},
		maps: map[[2]string]*sourcemap.Consumer{},
	}
	var stack strings.Builder
	stack.WriteString("Error: boom")
	for i := range 200 {
		fmt.Fprintf(&stack, "\n at f (https://x.example/a%d.js:1:1)", i)
	}
	for release := range 5 {
		s.symbolicate(fmt.Sprintf("rel-%d", release), stack.String())
	}
	if reads != maxSymbolicatorLoads {
		t.Fatalf("source-map reads = %d, want at most %d per request", reads, maxSymbolicatorLoads)
	}
}

func (h *Handler) symbolicateErrorStack(r *http.Request, release, stack string) string {
	return h.newErrorStackSymbolicator(r).symbolicate(release, stack)
}
