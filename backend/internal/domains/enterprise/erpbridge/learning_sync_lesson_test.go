package erpbridge

import (
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

// B5: PUT /api/reads announces LessonCompleted with the lesson's course
// (learning/events.go), and the per-lesson sync acts on exactly that: an
// event without a course has nothing to sync and is dropped, one with a
// course syncs that course's training record.
func TestLearnSyncLessonEventSyncsTheLessonsCourse(t *testing.T) {
	bus := domainevents.New(domainevents.Options{})
	defer bus.Close(time.Second)
	rt := &stubRuntime{}
	h := NewHandlerWithRepo(rt, nil, stubSessions{})
	h.learn = newLearnSync(rt, &fakeLearnStore{})
	h.SubscribeLearnProgress(bus)

	domainevents.Publish(bus, domainevents.LessonCompleted, memberA, domainevents.LessonCompletedPayload{LessonID: "orphan"})
	bus.Wait()
	if got := rt.syncedCourses(); len(got) != 0 {
		t.Fatalf("a lesson without a course synced %v", got)
	}
	domainevents.Publish(bus, domainevents.LessonCompleted, memberA, domainevents.LessonCompletedPayload{LessonID: "arrays-intro", CourseID: "arrays"})
	bus.Wait()
	if got := rt.syncedCourses(); len(got) != 1 || got[0] != "arrays" {
		t.Fatalf("synced courses = %v, want arrays", got)
	}
}
