//go:build !no_learn

package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// maxPresenceCourses bounds the courses a presence lists.
const maxPresenceCourses = 200

// peopleLearnSource reports a member's Learn footprint from the learning and
// credential repositories.
type peopleLearnSource struct {
	flags       featureflags.Gate
	learning    *learning.Repository
	credentials *credential.Repository
}

func (s peopleLearnSource) LearnPresence(ctx context.Context, profileID string) (people.LearnPresence, bool, error) {
	out := people.LearnPresence{Courses: []people.CourseProgress{}}
	if s.learning == nil || !featureflags.Enabled(ctx, s.flags, featureflags.Learn) {
		return out, false, nil
	}
	enrollments, err := s.learning.ListEnrollments(ctx, profileID, maxPresenceCourses)
	if err != nil {
		return out, false, err
	}
	for _, e := range enrollments {
		out.Courses = append(out.Courses, people.CourseProgress{
			CourseID:    e.CourseID,
			Progress:    e.Progress,
			EnrolledAt:  e.EnrolledAt,
			CompletedAt: e.CompletedAt,
		})
		if e.CompletedAt != nil {
			out.Completed++
		}
	}
	out.Enrolled = len(enrollments)
	if s.credentials != nil && featureflags.Enabled(ctx, s.flags, featureflags.Credentials) {
		creds, err := s.credentials.List(ctx, profileID)
		if err != nil {
			return out, false, err
		}
		for _, c := range creds {
			if c.RevokedAt == nil {
				out.Credentials++
			}
		}
	}
	return out, true, nil
}

// wireCrossModule connects People, Global Search, and Jobs hiring to the
// products they span.
func wireCrossModule(
	db *database.DB,
	peopleAuth identitykit.Authenticator,
	searchRepo search.Store,
	searchAuth identitykit.Authenticator,
	flags featureflags.Gate,
	learningRepo *learning.Repository,
	credentials *credential.Repository,
	jobsHub *jobsBridge,
	erpHandler *erpbridge.Handler,
	events *domainevents.Bus,
	fed *internalapi.Federation,
) (*people.Handler, *search.Handler) {
	var learnSource people.LearnSource = peopleLearnSource{flags: flags, learning: learningRepo, credentials: credentials}
	if fed != nil && fed.Learn != nil && learningRepo == nil {
		learnSource = internalapi.PeopleLearnSource{Flags: flags, Client: fed.Learn}
	}
	return wireCrossModuleWithLearnSource(db, peopleAuth, searchRepo, searchAuth, flags, learnSource, jobsHub, erpHandler, events, fed)
}

func wireCrossModuleForService(
	db *database.DB,
	peopleAuth identitykit.Authenticator,
	searchRepo search.Store,
	searchAuth identitykit.Authenticator,
	flags featureflags.Gate,
	learn *serviceLearnFields,
	jobsHub *jobsBridge,
	erpHandler *erpbridge.Handler,
	events *domainevents.Bus,
	fed *internalapi.Federation,
) (*people.Handler, *search.Handler) {
	return wireCrossModule(
		db, peopleAuth, searchRepo, searchAuth, flags,
		learn.LearningRepo(), learn.CredRepo(),
		jobsHub, erpHandler, events, fed,
	)
}
