//go:build integration

package content

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPublicCatalogIncludesOnlyVisibleTopicItems(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	emptyCourse := "catalog-empty-" + suffix
	visibleCourse := "catalog-visible-" + suffix
	otherCourse := "catalog-other-" + suffix
	visibleTopic := "catalog-visible-topic-" + suffix
	otherTopic := "catalog-other-topic-" + suffix
	standaloneItem := "catalog-standalone-" + suffix
	visibleItem := "catalog-visible-item-" + suffix
	otherItem := "catalog-other-item-" + suffix
	misplacedItem := "catalog-misplaced-" + suffix
	problemID := "catalog-problem-" + suffix
	topiclessProblem := "catalog-topicless-problem-" + suffix
	courseIDs := []string{emptyCourse, visibleCourse, otherCourse}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = any($1::text[])`, courseIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where course_id = any($1::text[])`, courseIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = any($1::text[])`, courseIDs)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, problemID)
	})
	if _, err := pool.Exec(ctx, `
insert into public.courses (id, title) values
  ($1, 'Standalone only'), ($2, 'Visible course'), ($3, 'Other course')`,
		emptyCourse, visibleCourse, otherCourse); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.topics (id, course_id, title) values
  ($1, $2, 'Visible topic'), ($3, $4, 'Other topic')`,
		visibleTopic, visibleCourse, otherTopic, otherCourse); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.problems (id, title, difficulty) values ($1, 'Topicless problem', 'Easy')`, problemID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, topic_id, problem_id, kind, title, published_at) values
  ($1, $2, null, null, 'reading', 'Standalone', now()),
  ($3, $4, $5, null, 'reading', 'Visible', now()),
  ($6, $7, $8, null, 'reading', 'Other', now()),
  ($9, $4, null, $10, 'problem', 'Topicless problem', now())`,
		standaloneItem, emptyCourse, visibleItem, visibleCourse, visibleTopic,
		otherItem, otherCourse, otherTopic, topiclessProblem, problemID); err != nil {
		t.Fatal(err)
	}
	insertLegacyMisplacedItem(ctx, t, pool, misplacedItem, visibleCourse, otherTopic)
	repo := NewRepository(database.NewDB(pool))
	handler := NewHandler(repo, stubAuth{})
	mux := http.NewServeMux()
	handler.Register(mux)
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("public catalog status=%d body=%s", rec.Code, rec.Body.String())
	}
	var catalog []ContentCourse
	if err := json.Unmarshal(rec.Body.Bytes(), &catalog); err != nil {
		t.Fatal(err)
	}
	itemsByCourse := make(map[string][]string)
	for _, course := range catalog {
		if course.ID == visibleCourse && course.ProblemCount != 0 {
			t.Fatalf("visible course counted an invisible problem: %d", course.ProblemCount)
		}
		for _, topic := range course.Topics {
			for _, item := range topic.Items {
				itemsByCourse[course.ID] = append(itemsByCourse[course.ID], item.ID)
			}
		}
		if _, ok := itemsByCourse[course.ID]; !ok {
			itemsByCourse[course.ID] = nil
		}
	}
	if _, ok := itemsByCourse[emptyCourse]; ok {
		t.Fatalf("course with no visible topic items was published: %+v", itemsByCourse)
	}
	if got := itemsByCourse[visibleCourse]; len(got) != 1 || got[0] != visibleItem {
		t.Fatalf("visible course items=%v, want only %s", got, visibleItem)
	}
	if got := itemsByCourse[otherCourse]; len(got) != 1 || got[0] != otherItem {
		t.Fatalf("other course items=%v, want only %s", got, otherItem)
	}
	adminCatalog, err := repo.AdminContentCatalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	seen := make(map[string]bool)
	for _, course := range adminCatalog {
		if course.ID != emptyCourse && course.ID != visibleCourse && course.ID != otherCourse {
			continue
		}
		seen[course.ID] = true
		unplaced := make([]string, 0, len(course.UnplacedItems))
		for _, item := range course.UnplacedItems {
			unplaced = append(unplaced, item.ID)
		}
		switch course.ID {
		case emptyCourse:
			if len(unplaced) != 1 || unplaced[0] != standaloneItem {
				t.Fatalf("standalone course unplaced items=%v", unplaced)
			}
		case visibleCourse:
			if len(unplaced) != 2 || !slices.Contains(unplaced, misplacedItem) || !slices.Contains(unplaced, topiclessProblem) {
				t.Fatalf("visible course unplaced items=%v", unplaced)
			}
		case otherCourse:
			if len(unplaced) != 0 {
				t.Fatalf("other course unplaced items=%v", unplaced)
			}
			for _, topic := range course.Topics {
				for _, item := range topic.Items {
					if item.ID == misplacedItem {
						t.Fatalf("item from %s was attached to %s", visibleCourse, otherCourse)
					}
				}
			}
		}
	}
	for _, id := range courseIDs {
		if !seen[id] {
			t.Fatalf("admin catalog omitted course %s", id)
		}
	}
	adminMux := http.NewServeMux()
	adminStore := struct{ Store }{Store: repo}
	NewHandler(adminStore, stubAuth{profile: &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000001", AdminRole: identitykit.RoleEditor}}).Register(adminMux)
	invalidCreate, err := json.Marshal(map[string]string{
		"id": "catalog-invalid-" + suffix, "courseId": visibleCourse, "topicId": otherTopic,
	})
	if err != nil {
		t.Fatal(err)
	}
	rec = httptest.NewRecorder()
	adminMux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/content/items", bytes.NewReader(invalidCreate)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("mismatched create status=%d body=%s", rec.Code, rec.Body.String())
	}
	invalidUpdate, err := json.Marshal(map[string]string{"topicId": otherTopic})
	if err != nil {
		t.Fatal(err)
	}
	rec = httptest.NewRecorder()
	adminMux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/content/items/"+visibleItem, bytes.NewReader(invalidUpdate)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("mismatched update status=%d body=%s", rec.Code, rec.Body.String())
	}
	validUpdate, err := json.Marshal(map[string]string{"courseId": visibleCourse, "topicId": visibleTopic})
	if err != nil {
		t.Fatal(err)
	}
	rec = httptest.NewRecorder()
	adminMux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/content/items/"+misplacedItem, bytes.NewReader(validUpdate)))
	if rec.Code != http.StatusOK {
		t.Fatalf("repair item status=%d body=%s", rec.Code, rec.Body.String())
	}
	var repaired ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &repaired); err != nil || repaired.TopicID != visibleTopic {
		t.Fatalf("repair item response=%+v err=%v", repaired, err)
	}
	adminCatalog, err = repo.AdminContentCatalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	foundRepaired := false
	for _, course := range adminCatalog {
		if course.ID != visibleCourse {
			continue
		}
		for _, item := range course.UnplacedItems {
			if item.ID == misplacedItem {
				t.Fatal("repaired item remained unplaced")
			}
		}
		for _, topic := range course.Topics {
			if topic.ID == visibleTopic {
				for _, item := range topic.Items {
					if item.ID == misplacedItem {
						foundRepaired = true
					}
				}
			}
		}
	}
	if !foundRepaired {
		t.Fatal("repaired item did not appear in its topic")
	}
}

// insertLegacyMisplacedItem writes an item whose topic belongs to another
// course. items_topic_course_fkey (migration 262) rejects that for every new
// write, but it is NOT VALID: rows written before it still exist, and the
// catalog and the admin repair path must keep handling them. Replica mode skips
// the key's triggers for this one committed row, so later writes to it are
// checked exactly as they would be against a legacy production row.
func insertLegacyMisplacedItem(ctx context.Context, t *testing.T, pool *pgxpool.Pool, id, courseID, topicID string) {
	t.Helper()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `set local session_replication_role = replica`); err != nil {
		t.Skipf("a legacy misplaced item needs a superuser to bypass items_topic_course_fkey: %v", err)
	}
	if _, err := tx.Exec(ctx, `
insert into public.items (id, course_id, topic_id, problem_id, kind, title, published_at)
values ($1, $2, $3, null, 'reading', 'Wrong course', now())`, id, courseID, topicID); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
}
