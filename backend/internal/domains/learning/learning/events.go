package learning

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// publishAttemptsRecorded announces the attempts that were committed, skipping
// ids the store refused as conflicts.
func (h *Handler) publishAttemptsRecorded(profileID string, stored []AttemptDTO, conflicted []string) {
	if h.events == nil {
		return
	}
	skip := make(map[string]bool, len(conflicted))
	for _, id := range conflicted {
		skip[id] = true
	}
	for _, a := range stored {
		if skip[a.ID] {
			continue
		}
		domainevents.Publish(h.events, domainevents.AttemptRecorded, profileID, domainevents.AttemptRecordedPayload{
			AttemptID: a.ID, ItemID: a.ProblemID, Kind: a.Kind, Correct: a.Correct,
		})
	}
}

func (h *Handler) publishProblemVerified(profileID, problemID, language, contentVersion string) {
	domainevents.Publish(h.events, domainevents.ProblemVerified, profileID, domainevents.ProblemVerifiedPayload{
		ProblemID: problemID, Language: language, ContentVersion: contentVersion,
	})
}

// publishLessonsCompleted announces the reads a push inserted, once each, with
// the reading's course so per-course subscribers (the ERP training sync) can
// act on it; a retired course id is announced as the course that replaced it.
func (h *Handler) publishLessonsCompleted(ctx context.Context, profileID string, reads []insertedLessonRead) {
	if h.events == nil || profileID == "" || len(reads) == 0 {
		return
	}
	seen := make(map[string]struct{}, len(reads))
	for _, r := range reads {
		if r.ItemID == "" {
			continue
		}
		if _, dup := seen[r.ItemID]; dup {
			continue
		}
		seen[r.ItemID] = struct{}{}
		courseID := strings.TrimSpace(r.CourseID)
		if courseID != "" {
			courseID = itemalias.CanonicalCourse(courseID)
		}
		_ = domainevents.PublishDurable(ctx, h.events, domainevents.LessonCompleted, profileID, domainevents.LessonCompletedPayload{
			LessonID: r.ItemID, CourseID: courseID,
		})
	}
}

func (h *Handler) publishCourseCompleted(ctx context.Context, profileID, courseID string) {
	if h.events == nil || profileID == "" || courseID == "" {
		return
	}
	_ = domainevents.PublishDurable(ctx, h.events, domainevents.CourseCompleted, profileID, domainevents.CourseCompletedPayload{
		CourseID: courseID,
	})
}
