package erpbridge

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

type fakeLearnStore struct {
	rows       []LearnProgress
	watermark  time.Time
	hasMark    bool
	pageLimits []int
}

func (f *fakeLearnStore) LearnProgressOf(_ context.Context, profileID, courseID string) (*LearnProgress, error) {
	for _, r := range f.rows {
		if r.ProfileID == profileID && r.CourseID == courseID {
			row := r
			return &row, nil
		}
	}
	return nil, nil
}

func (f *fakeLearnStore) LearnProgressChangedAfter(_ context.Context, profileIDs []string, after learnCursor, limit int) ([]LearnProgress, error) {
	f.pageLimits = append(f.pageLimits, limit)
	allowed := map[string]bool{}
	for _, id := range profileIDs {
		allowed[id] = true
	}
	rows := append([]LearnProgress(nil), f.rows...)
	sort.Slice(rows, func(i, j int) bool {
		if !rows[i].UpdatedAt.Equal(rows[j].UpdatedAt) {
			return rows[i].UpdatedAt.Before(rows[j].UpdatedAt)
		}
		if rows[i].ProfileID != rows[j].ProfileID {
			return rows[i].ProfileID < rows[j].ProfileID
		}
		return rows[i].CourseID < rows[j].CourseID
	})
	out := []LearnProgress{}
	for _, r := range rows {
		if !allowed[r.ProfileID] {
			continue
		}
		key := r.UpdatedAt.After(after.updatedAt) ||
			(r.UpdatedAt.Equal(after.updatedAt) && (r.ProfileID > after.profileID ||
				(r.ProfileID == after.profileID && r.CourseID > after.courseID)))
		if key {
			out = append(out, r)
		}
		if len(out) == limit {
			break
		}
	}
	return out, nil
}

func (f *fakeLearnStore) LearnProgressFor(_ context.Context, pairs []erp.LearnAssignment) ([]LearnProgress, error) {
	out := []LearnProgress{}
	for _, p := range pairs {
		for _, r := range f.rows {
			if r.ProfileID == p.ProfileID && r.CourseID == p.CourseID {
				out = append(out, r)
			}
		}
	}
	return out, nil
}

func (f *fakeLearnStore) SyncWatermark(context.Context, string) (time.Time, bool, error) {
	return f.watermark, f.hasMark, nil
}

func (f *fakeLearnStore) SaveSyncWatermark(_ context.Context, _ string, at time.Time) error {
	f.watermark, f.hasMark = at, true
	return nil
}

const (
	memberA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
	memberB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
)

func TestLearnSyncEventUsesTheStoredEnrolment(t *testing.T) {
	enrolled := time.Date(2026, 11, 1, 9, 0, 0, 0, time.UTC)
	done := time.Date(2026, 11, 20, 9, 0, 0, 0, time.UTC)
	store := &fakeLearnStore{rows: []LearnProgress{{ProfileID: memberA, CourseID: "go", EnrolledAt: enrolled, CompletedAt: &done}}}
	rt := &stubRuntime{}
	s := newLearnSync(rt, store)

	s.onCourseActivity(context.Background(), memberA, "go", time.Now())
	s.onCourseActivity(context.Background(), memberB, "python", done)

	if len(rt.synced) != 2 {
		t.Fatalf("synced %d, want 2", len(rt.synced))
	}
	if got := rt.synced[0]; !got.StartedAt.Equal(enrolled) || got.CompletedAt == nil || !got.CompletedAt.Equal(done) {
		t.Fatalf("stored enrolment not used: %+v", got)
	}
	if got := rt.synced[1]; got.CompletedAt != nil || !got.StartedAt.Equal(done) {
		t.Fatalf("a lesson without an enrolment starts the course at the event: %+v", got)
	}
}

func TestLearnSyncSubscribesToCourseAndLessonEvents(t *testing.T) {
	bus := domainevents.New(domainevents.Options{})
	defer bus.Close(time.Second)
	store := &fakeLearnStore{}
	rt := &stubRuntime{}
	h := NewHandlerWithRepo(rt, nil, stubSessions{})
	h.learn = newLearnSync(rt, store)
	h.SubscribeLearnProgress(bus)

	domainevents.Publish(bus, domainevents.CourseCompleted, memberA, domainevents.CourseCompletedPayload{CourseID: "go"})
	domainevents.Publish(bus, domainevents.LessonCompleted, memberA, domainevents.LessonCompletedPayload{LessonID: "l1", CourseID: "java"})
	deadline := time.Now().Add(2 * time.Second)
	for len(rt.syncedCourses()) < 2 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	got := rt.syncedCourses()
	sort.Strings(got)
	if strings.Join(got, ",") != "go,java" {
		t.Fatalf("synced courses = %v, want go and java", got)
	}
}

func TestLearnCatchUpRecoversADroppedEventAndMovesTheWatermark(t *testing.T) {
	base := time.Date(2026, 11, 30, 8, 0, 0, 0, time.UTC)
	done := base.Add(-time.Hour)
	store := &fakeLearnStore{
		watermark: base.Add(-24 * time.Hour), hasMark: true,
		rows: []LearnProgress{
			{ProfileID: memberA, CourseID: "go", EnrolledAt: base.Add(-48 * time.Hour), CompletedAt: &done, UpdatedAt: done},
			{ProfileID: memberB, CourseID: "go", EnrolledAt: base, UpdatedAt: base.Add(-30 * time.Hour)},
			{ProfileID: "cccccccc-cccc-cccc-cccc-cccccccccccc", CourseID: "go", EnrolledAt: base, UpdatedAt: done},
		},
	}
	rt := &stubRuntime{linkedProfiles: []string{memberA, memberB}}
	s := newLearnSync(rt, store)
	s.now = func() time.Time { return base }

	n, err := s.catchUp(context.Background())
	if err != nil || n != 1 {
		t.Fatalf("catchUp = %d, %v; want the one changed enrolment of a linked member", n, err)
	}
	if rt.synced[0].ProfileID != memberA || rt.synced[0].CompletedAt == nil {
		t.Fatalf("synced %+v", rt.synced[0])
	}
	if !store.watermark.Equal(base) {
		t.Fatalf("watermark = %v, want %v", store.watermark, base)
	}

	rt.synced = nil
	if n, err := s.catchUp(context.Background()); err != nil || n != 0 {
		t.Fatalf("second catchUp = %d, %v; want nothing new", n, err)
	}
}

func TestLearnCatchUpHoldsTheWatermarkBeforeAFailedRow(t *testing.T) {
	base := time.Date(2026, 11, 30, 8, 0, 0, 0, time.UTC)
	failedAt := base.Add(-10 * time.Minute)
	store := &fakeLearnStore{rows: []LearnProgress{
		{ProfileID: memberA, CourseID: "go", EnrolledAt: base, UpdatedAt: failedAt},
		{ProfileID: memberA, CourseID: "java", EnrolledAt: base, UpdatedAt: base.Add(-time.Minute)},
	}}
	rt := &stubRuntime{linkedProfiles: []string{memberA}, syncErr: func(p erp.LearnCourseProgress) error {
		if p.CourseID == "go" {
			return errors.New("erp busy")
		}
		return nil
	}}
	s := newLearnSync(rt, store)
	s.now = func() time.Time { return base }

	if _, err := s.catchUp(context.Background()); err != nil {
		t.Fatal(err)
	}
	if !store.watermark.Add(-learnCatchUpOverlap).Before(failedAt) {
		t.Fatalf("watermark %v does not let the next run re-read the row changed at %v", store.watermark, failedAt)
	}
}

func TestLearnReconcileVisitsEveryOpenAssignment(t *testing.T) {
	done := time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC)
	store := &fakeLearnStore{rows: []LearnProgress{
		{ProfileID: memberA, CourseID: "go", EnrolledAt: done, CompletedAt: &done},
		{ProfileID: memberB, CourseID: "sql", EnrolledAt: done},
	}}
	rt := &stubRuntime{openAssignments: []erp.LearnAssignment{
		{ProfileID: memberA, CourseID: "go"}, {ProfileID: memberB, CourseID: "rust"}, {ProfileID: memberB, CourseID: "sql"},
	}}
	s := newLearnSync(rt, store)
	n, err := s.reconcile(context.Background())
	if err != nil || n != 2 {
		t.Fatalf("reconcile = %d, %v; want the two assignments with Learn progress", n, err)
	}
}

func TestImportLearnCoursesReadsTheCatalogServerSide(t *testing.T) {
	rt := &stubRuntime{}
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(false)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	h.learnCatalog = func(_ context.Context, ids []string) ([]erp.LearnCatalogCourse, error) {
		out := []erp.LearnCatalogCourse{}
		for _, id := range ids {
			if id == "go" {
				out = append(out, erp.LearnCatalogCourse{ID: "go", Title: "Go from the catalog", TopicCount: 3})
			}
		}
		return out, nil
	}
	mux := http.NewServeMux()
	h.Register(mux)

	body := `{"tenantId":"22222222-2222-2222-2222-222222222222","companyId":"c1","courseIds":["go","go","nope"]}`
	rec := httptest.NewRecorder()
	first := httptest.NewRequest(http.MethodPost, "/api/erp/training/learn-courses", bytes.NewBufferString(body))
	first.RemoteAddr = "203.0.113.7:4321"
	mux.ServeHTTP(rec, first)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	if rt.importIP != "203.0.113.7" {
		t.Fatalf("the import was told the caller is at %q, want the request's address", rt.importIP)
	}
	if len(rt.importReq.Courses) != 1 || rt.importReq.Courses[0].Title != "Go from the catalog" || rt.importReq.Email != "ada@example.com" {
		t.Fatalf("import request = %+v", rt.importReq)
	}
	if !strings.Contains(rec.Body.String(), `"missing":["nope"]`) {
		t.Fatalf("body = %s", rec.Body.String())
	}

	rt.importErr = &erp.ClientError{Status: http.StatusForbidden, Message: "insufficient permissions for training_courses"}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/erp/training/learn-courses", bytes.NewBufferString(body)))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("a refused permission answers %d, want 403", rec.Code)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/erp/training/learn-courses", bytes.NewBufferString(`{"courseIds":["go"]}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("missing workspace answers %d, want 400", rec.Code)
	}
}
