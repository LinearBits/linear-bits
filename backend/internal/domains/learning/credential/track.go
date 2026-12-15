package credential

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"
)

// CourseEvidenceSource is the course-completion rule this domain signs:
// learning's course evidence, the rule that latches enrollment completion and
// counts course clears. The store answers it when internal/app composes the
// credential repository with learning's rule (credentialStore). Track
// credentials issue exactly when it says the course is complete; a store
// without it answers 503 rather than re-deriving completion here.
type CourseEvidenceSource interface {
	CourseEvidence(ctx context.Context, profileID, courseID string) (CourseEvidence, error)
}

func (h *Handler) courseEvidence() (CourseEvidenceSource, bool) {
	src, ok := h.repo.(CourseEvidenceSource)
	return src, ok
}

var errCourseEvidenceUnavailable = errors.New("course evidence unavailable")

// unrecordedEvidenceVersion stands in an item digest for evidence stored
// before its content version was recorded.
const unrecordedEvidenceVersion = "unrecorded"

// trackEvidence builds the course-clear bundle from the learner's course
// evidence; found is false until every required item is complete.
func (h *Handler) trackEvidence(ctx context.Context, profileID, trackID string) (*TrackEvidenceInput, bool, error) {
	trackID = strings.TrimSpace(trackID)
	if trackID == "" {
		return nil, false, nil
	}
	src, ok := h.courseEvidence()
	if !ok {
		return nil, false, errCourseEvidenceUnavailable
	}
	ev, err := src.CourseEvidence(ctx, profileID, trackID)
	if err != nil {
		return nil, false, err
	}
	in, ok := trackEvidenceFrom(ev, time.Now().UTC())
	return in, ok, nil
}

// trackEvidenceFrom turns a complete course verdict into track evidence. Each
// item is signed at the version its evidence was recorded at; the track's
// content version is the newest catalog version among its items.
func trackEvidenceFrom(ev CourseEvidence, now time.Time) (*TrackEvidenceInput, bool) {
	if !ev.Complete || len(ev.Items) == 0 {
		return nil, false
	}
	digests := make([]string, 0, len(ev.Items))
	var assisted []string
	maxVersion := ""
	for _, item := range ev.Items {
		if !item.Complete {
			return nil, false
		}
		version := strings.TrimSpace(item.EvidenceVersion)
		if version == "" {
			version = unrecordedEvidenceVersion
		}
		digests = append(digests, fmt.Sprintf("%s:%s:%s", item.Kind, item.ItemID, version))
		if item.Assisted {
			assisted = append(assisted, item.ItemID)
		}
		if compareContentVersion(item.ContentVersion, maxVersion) > 0 {
			maxVersion = item.ContentVersion
		}
	}
	sort.Strings(digests)
	sort.Strings(assisted)
	if maxVersion == "" {
		maxVersion = "1"
	}
	// The latched enrollment completion is the clear date; the date is signed.
	clearedAt := now
	if ev.CompletedAt != nil {
		clearedAt = ev.CompletedAt.UTC()
	}
	return &TrackEvidenceInput{
		TrackID:        ev.CourseID,
		ContentVersion: maxVersion,
		ClearedAt:      &clearedAt,
		ItemCount:      len(digests),
		ItemDigests:    digests,
		AssistedItems:  assisted,
	}, true
}

func compareContentVersion(a, b string) int {
	a = strings.TrimSpace(a)
	b = strings.TrimSpace(b)
	if a == b {
		return 0
	}
	if b == "" {
		return 1
	}
	if a == "" {
		return -1
	}
	pa, pb := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < len(pa) || i < len(pb); i++ {
		sa, sb := "0", "0"
		if i < len(pa) {
			sa = pa[i]
		}
		if i < len(pb) {
			sb = pb[i]
		}
		if c := compareVersionPart(sa, sb); c != 0 {
			return c
		}
	}
	return 0
}

func compareVersionPart(a, b string) int {
	na, errA := strconv.Atoi(a)
	nb, errB := strconv.Atoi(b)
	if errA == nil && errB == nil {
		switch {
		case na > nb:
			return 1
		case na < nb:
			return -1
		}
		return 0
	}
	return strings.Compare(a, b)
}
