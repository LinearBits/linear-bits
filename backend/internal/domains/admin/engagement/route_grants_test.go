package engagement

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type routeGrantAuth struct {
	role   string
	email  string
	grants map[string]string
}

func (a routeGrantAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{
		ID:           "00000000-0000-0000-0000-000000000001",
		Email:        a.email,
		AdminRole:    a.role,
		IsAdmin:      a.role == identitykit.RoleOwner,
		AdminModules: a.grants,
	}, 0, ""
}

var engagementWriteRoutes = []string{
	"PUT /api/admin/engagement/feedback-digest",
	"POST /api/admin/engagement/product-updates",
	"PUT /api/admin/engagement/product-updates/starters/{id}",
	"DELETE /api/admin/engagement/product-updates/starters/{id}",
}

func TestEveryMutatingEngagementRouteIsInTheGrantMatrix(t *testing.T) {
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	re := regexp.MustCompile(`HandleFunc\("((?:POST|PUT|PATCH|DELETE) /api/admin/[^"]+)"`)
	registered := map[string]bool{}
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		src, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range re.FindAllSubmatch(src, -1) {
			registered[string(m[1])] = true
		}
	}
	declared := map[string]bool{}
	for _, pattern := range engagementWriteRoutes {
		declared[pattern] = true
	}
	var missing, stale []string
	for p := range registered {
		if !declared[p] {
			missing = append(missing, p)
		}
	}
	for p := range declared {
		if !registered[p] {
			stale = append(stale, p)
		}
	}
	sort.Strings(missing)
	sort.Strings(stale)
	if len(missing) > 0 || len(stale) > 0 {
		t.Fatalf("missing=%v stale=%v", missing, stale)
	}
}

func TestEngagementAdminWritesRequirePlatformOwner(t *testing.T) {
	for _, tc := range []struct {
		name   string
		role   string
		grants map[string]string
	}{
		{"support", identitykit.RoleSupport, nil},
		{"editor", identitykit.RoleEditor, nil},
		{"admin with analytics manage", identitykit.RoleAdmin, map[string]string{identitykit.ModuleAnalytics: identitykit.GrantManage}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := http.NewServeMux()
			NewHandler(nil, routeGrantAuth{role: tc.role, email: tc.name + "@linearbits.com", grants: tc.grants}).Register(mux)
			for _, pattern := range engagementWriteRoutes {
				method, path, _ := strings.Cut(pattern, " ")
				req := httptest.NewRequest(method, path, strings.NewReader(`{}`))
				req.Header.Set("Content-Type", "application/json")
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, req)
				if rec.Code != http.StatusForbidden {
					t.Errorf("%s as %s = %d, want 403", pattern, tc.name, rec.Code)
				}
			}
		})
	}
}
