package content

import (
	"strings"
	"testing"
)

func TestValidateItemRenames(t *testing.T) {
	pack := extensionPack{ID: "demo", Courses: []extensionCourse{
		{ID: "ext-demo-course", Topics: []extensionTopic{{
			ID:          "ext-demo-topic",
			Lessons:     []extensionLesson{{ID: "ext-demo-slices"}, {ID: "ext-demo-maps"}},
			Problems:    []extensionProblem{{ID: "ext-demo-problem"}},
			Checkpoints: []extensionCheckpoint{{ID: "ext-demo-quiz"}},
		}}},
		{ID: "ext-demo-other", Topics: []extensionTopic{{
			ID: "ext-demo-other-topic", Lessons: []extensionLesson{{ID: "ext-demo-other-lesson"}},
		}}},
	}}
	rename := func(items ...extensionItemMove) extensionCourseMigration {
		return extensionCourseMigration{ID: "rename", Kind: "rename-items", CourseID: "ext-demo-course", Items: items}
	}
	valid := rename(
		extensionItemMove{From: "ext-demo-slices-basics", To: "ext-demo-slices"},
		extensionItemMove{From: "ext-demo-old-quiz", To: "ext-demo-quiz"},
	)
	valid.Drafts = []extensionItemMove{{From: "lesson-ext-demo-slices-basics-lab", To: "lesson-ext-demo-slices-lab"}}
	pack.Migrations = []extensionCourseMigration{valid}
	if err := validateCourseMigrations(pack); err != nil {
		t.Fatalf("a lesson and a checkpoint rename were refused: %v", err)
	}

	for name, tc := range map[string]struct {
		migration extensionCourseMigration
		want      string
	}{
		"no items":            {rename(), "invalid item rename migration"},
		"unknown course":      {func() extensionCourseMigration { m := valid; m.CourseID = "ext-demo-gone"; return m }(), "unknown course"},
		"source still served": {rename(extensionItemMove{From: "ext-demo-maps", To: "ext-demo-slices"}), "invalid item rename"},
		"problem target":      {rename(extensionItemMove{From: "ext-demo-old", To: "ext-demo-problem"}), "invalid item rename"},
		"other course target": {rename(extensionItemMove{From: "ext-demo-old", To: "ext-demo-other-lesson"}), "invalid item rename"},
		"two sources, one target": {rename(
			extensionItemMove{From: "ext-demo-a", To: "ext-demo-slices"},
			extensionItemMove{From: "ext-demo-b", To: "ext-demo-slices"},
		), "invalid item rename"},
		"draft without its item": {func() extensionCourseMigration {
			m := rename(extensionItemMove{From: "ext-demo-a", To: "ext-demo-slices"})
			m.Drafts = []extensionItemMove{{From: "lesson-ext-demo-b-lab", To: "lesson-ext-demo-slices-lab"}}
			return m
		}(), "invalid course migration draft"},
		"source course set": {func() extensionCourseMigration { m := valid; m.SourceCourseID = "mathematics"; return m }(), "invalid item rename migration"},
	} {
		t.Run(name, func(t *testing.T) {
			pack.Migrations = []extensionCourseMigration{tc.migration}
			err := validateCourseMigrations(pack)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error = %v, want %q", err, tc.want)
			}
		})
	}
}
