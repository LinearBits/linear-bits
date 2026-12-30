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
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type supportAdminAuth struct{}

func (supportAdminAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{IsAdmin: true, AdminRole: "support"}, 0, ""
}

func (supportAdminAuth) StartImpersonation(context.Context, string) error { return nil }

type freeSetAdminAuth struct{ profileID string }

func (a freeSetAdminAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: a.profileID, IsAdmin: true, AdminRole: "owner"}, 0, ""
}

func (freeSetAdminAuth) StartImpersonation(context.Context, string) error { return nil }

func freeSetMux(auth Authenticator, service *freeaccess.Service) *http.ServeMux {
	handler := NewHandler(closedTestDB(), nil, nil, nil, auth, WithFreeAccessService(service))
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func freeSetRequest(mux *http.ServeMux, method string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, "/api/admin/learn/free-set", nil))
	return rec
}

func TestFreeSetRoutesReportUnavailableWhenUnwired(t *testing.T) {
	mux := freeSetMux(freeSetAdminAuth{}, nil)
	for _, method := range []string{http.MethodGet, http.MethodPut} {
		rec := freeSetRequest(mux, method)
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "free set service unavailable") {
			t.Fatalf("%s status=%d body=%s", method, rec.Code, rec.Body.String())
		}
	}
}

func TestFreeSetRoutesRequireFullAdmin(t *testing.T) {
	mux := freeSetMux(supportAdminAuth{}, nil)
	for _, method := range []string{http.MethodGet, http.MethodPut} {
		rec := freeSetRequest(mux, method)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("%s status=%d body=%s", method, rec.Code, rec.Body.String())
		}
	}
}

func TestFreeSetRejectsWritesAndUnavailableReadWithoutDatabase(t *testing.T) {
	mux := freeSetMux(freeSetAdminAuth{}, freeaccess.NewService(nil))
	get := freeSetRequest(mux, http.MethodGet)
	if get.Code != http.StatusInternalServerError {
		t.Fatalf("GET status=%d body=%s", get.Code, get.Body.String())
	}
	put := freeSetRequest(mux, http.MethodPut)
	if put.Code != http.StatusConflict || !strings.Contains(put.Body.String(), "fixed") {
		t.Fatalf("PUT status=%d body=%s", put.Code, put.Body.String())
	}
}

func TestFreeSetAvailabilityDoesNotReportZeroWhenDatabaseIsMissing(t *testing.T) {
	handler := NewHandler(closedTestDB(), nil, nil, nil, freeSetAdminAuth{})
	for _, ids := range [][]string{nil, {"two-sum"}} {
		if count, err := handler.resolvedFreeSetCount(context.Background(), ids); err == nil || count != 0 {
			t.Fatalf("resolved count=%d err=%v, want an unavailable error", count, err)
		}
	}
}

func TestFreeAccessPublicBlockAbsentWhenUnwired(t *testing.T) {
	if block := freeAccessPublicBlock(context.Background(), nil, nil); block != nil {
		t.Fatalf("unwired public block=%v", block)
	}
}

func TestFreeAccessPublicBlockFailsSafeWithoutDatabase(t *testing.T) {
	block := freeAccessPublicBlock(context.Background(), freeaccess.NewService(nil), nil)
	if block == nil || block["enabled"] != false {
		t.Fatalf("public block=%v", block)
	}
	ids, ok := block["itemIds"].([]string)
	if !ok || len(ids) != 0 {
		t.Fatalf("public item ids=%#v", block["itemIds"])
	}
	if block["guestTasteCount"] != freeaccess.DefaultGuestTasteCount {
		t.Fatalf("guest window=%v", block["guestTasteCount"])
	}
	rules, ok := block["rules"].(map[string]any)
	if !ok {
		t.Fatalf("rules=%#v", block["rules"])
	}
	for _, key := range []string{"difficulties", "courseIds", "courseDifficulties", "guestPreview", "courseTitles"} {
		if _, ok := rules[key]; !ok {
			t.Fatalf("missing public rule field %s", key)
		}
	}
}

func TestPlanTemplatesResourceExposesFreeSetFlag(t *testing.T) {
	def := adminResourceByName["plan_templates"]
	field, ok := def.field("is_free_set")
	if !ok || field.Type != ftBool || !field.Editable || def.MutationMode != mutationDomainOnly {
		t.Fatalf("free-set template metadata=%+v mode=%s", field, def.MutationMode)
	}
}

func TestResolvedFreeSetCountUsesPublicProblemVisibility(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	handler := NewHandler(database.NewDB(pool), nil, nil, nil, freeSetAdminAuth{}, WithFreeAccessService(freeaccess.NewService(pool)), TestOwnership(database.NewDB(pool)))
	mux := http.NewServeMux()
	handler.Register(mux)
	get := freeSetRequest(mux, http.MethodGet)
	if get.Code != http.StatusOK {
		t.Fatalf("GET status=%d body=%s", get.Code, get.Body.String())
	}
	var view freeSetView
	if err := json.Unmarshal(get.Body.Bytes(), &view); err != nil {
		t.Fatal(err)
	}
	if view.Editable || view.PolicyVersion != frozenFreePracticeVersion || view.ItemIDs == nil {
		t.Fatalf("fixed policy response=%+v", view)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(context.Background()) }()

	prefix := fmt.Sprintf("free-set-visible-%d", time.Now().UnixNano())
	liveCourse, archivedCourse := prefix+"-course", prefix+"-archived-course"
	liveTopic, archivedTopic, archivedCourseTopic := prefix+"-topic", prefix+"-archived-topic", prefix+"-archived-course-topic"
	liveProblem, archivedProblem := prefix+"-problem", prefix+"-archived-problem"
	if _, err := tx.Exec(ctx, `
insert into learn.courses (id, title, archived_at) values
  ($1, 'Live course', null), ($2, 'Archived course', now())`, liveCourse, archivedCourse); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `
insert into learn.topics (id, course_id, title, archived_at) values
  ($1, $4, 'Live topic', null),
  ($2, $4, 'Archived topic', now()),
  ($3, $5, 'Archived course topic', null)`, liveTopic, archivedTopic, archivedCourseTopic, liveCourse, archivedCourse); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `
insert into learn.problems (id, title, difficulty, archived_at) values
  ($1, 'Live problem', 'Easy', null),
  ($2, 'Archived problem', 'Easy', now())`, liveProblem, archivedProblem); err != nil {
		t.Fatal(err)
	}
	ids := []string{prefix + "-live", prefix + "-course-hidden", prefix + "-topic-hidden", prefix + "-problem-hidden", prefix + "-draft", prefix + "-item-hidden"}
	if _, err := tx.Exec(ctx, `
insert into learn.items (id, course_id, topic_id, problem_id, kind, title, published_at, archived_at, sort_order) values
  ($1, $7, $8, $9, 'problem', 'Live item', now(), null, 0),
  ($2, $10, $11, $9, 'problem', 'Archived course item', now(), null, 0),
  ($3, $7, $12, $9, 'problem', 'Archived topic item', now(), null, 0),
  ($4, $7, $8, $13, 'problem', 'Archived problem item', now(), null, 1),
  ($5, $7, $8, $9, 'problem', 'Draft item', null, null, 2),
  ($6, $7, $8, $9, 'problem', 'Archived item', now(), now(), 3)`,
		ids[0], ids[1], ids[2], ids[3], ids[4], ids[5],
		liveCourse, liveTopic, liveProblem, archivedCourse, archivedCourseTopic, archivedTopic, archivedProblem); err != nil {
		t.Fatal(err)
	}
	srcBytes, err := os.ReadFile("../../learning/content/admin_h2_queries.go")
	if err != nil {
		t.Fatal(err)
	}
	_, after, ok := strings.Cut(string(srcBytes), "const AdminResolvedFreeSetCountSQL = `")
	if !ok {
		t.Fatal("AdminResolvedFreeSetCountSQL not found in content/admin_h2_queries.go")
	}
	freeSetCountSQL, _, ok := strings.Cut(after, "`")
	if !ok {
		t.Fatal("unterminated AdminResolvedFreeSetCountSQL in content/admin_h2_queries.go")
	}
	var count int
	if err := tx.QueryRow(ctx, freeSetCountSQL, ids).Scan(&count); err != nil || count != 1 {
		t.Fatalf("resolved count=%d err=%v, want only the public problem", count, err)
	}
}
