package learning

import (
	"context"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

func TestPublishLessonsAndCourseCompletedEvents(t *testing.T) {
	bus := domainevents.New(domainevents.Options{})
	t.Cleanup(func() { bus.Close(time.Second) })

	var (
		mu      sync.Mutex
		lessons []string
		courses []string
	)
	domainevents.Subscribe(bus, domainevents.LessonCompleted, "test-sub", func(_ context.Context, e domainevents.Event[domainevents.LessonCompletedPayload]) {
		mu.Lock()
		defer mu.Unlock()
		lessons = append(lessons, e.ProfileID+":"+e.Payload.LessonID+"@"+e.Payload.CourseID)
	})
	domainevents.Subscribe(bus, domainevents.CourseCompleted, "test-sub", func(_ context.Context, e domainevents.Event[domainevents.CourseCompletedPayload]) {
		mu.Lock()
		defer mu.Unlock()
		courses = append(courses, e.ProfileID+":"+e.Payload.CourseID)
	})

	h := &Handler{}
	h.events = bus

	h.publishLessonsCompleted(context.Background(), "prof-1", []insertedLessonRead{
		{ItemID: "arrays-intro", CourseID: "arrays"},
		{ItemID: "arrays-intro", CourseID: "arrays"},
		{ItemID: "hash-maps-intro", CourseID: "hashing"},
	})
	h.publishCourseCompleted(context.Background(), "prof-1", "arrays")
	bus.Wait()

	mu.Lock()
	defer mu.Unlock()
	if len(lessons) != 2 {
		t.Fatalf("lessons = %v, want 2 deduplicated events", lessons)
	}
	// The ERP training sync keys on CourseID; an event without it is dropped.
	slices.Sort(lessons)
	if lessons[0] != "prof-1:arrays-intro@arrays" || lessons[1] != "prof-1:hash-maps-intro@hashing" {
		t.Fatalf("lessons = %v, want each lesson with its course", lessons)
	}
	if len(courses) != 1 || courses[0] != "prof-1:arrays" {
		t.Fatalf("courses = %v, want [prof-1:arrays]", courses)
	}
}
