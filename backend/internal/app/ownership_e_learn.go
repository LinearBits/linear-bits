//go:build !no_learn

package app

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

type learningBillingAdapter struct{ db *database.DB }

func (a learningBillingAdapter) PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error) {
	return billing.PaywalledRefs(ctx, a.db.Pool(), itemIDs, topicIDs, courseIDs, problemIDs)
}

func (a learningBillingAdapter) MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]learning.BillingMLSignal, error) {
	rows, err := billing.MLAccountBillingSignals(ctx, a.db.Pool(), profileIDs, asOf)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learning.BillingMLSignal, len(rows))
	for id, r := range rows {
		out[id] = learning.BillingMLSignal{
			IsYearly:          r.IsYearly,
			CancelAtPeriodEnd: r.CancelAtPeriodEnd,
			SubscriptionState: r.SubscriptionState,
		}
	}
	return out, nil
}

func (a learningBillingAdapter) MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error) {
	return billing.MLPayingCohortCandidateIDs(ctx, a.db.Pool(), asOf, limit)
}

type erpEnrollmentAdapter struct{ repo *learning.Repository }

func (a erpEnrollmentAdapter) ProgressOf(ctx context.Context, profileID, courseID string) (*erpbridge.LearnProgress, error) {
	p, err := a.repo.EnrollmentProgressOf(ctx, profileID, courseID)
	if err != nil || p == nil {
		return nil, err
	}
	return &erpbridge.LearnProgress{
		ProfileID: p.ProfileID, CourseID: p.CourseID,
		EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt,
	}, nil
}

func (a erpEnrollmentAdapter) ProgressChangedAfter(ctx context.Context, profileIDs []string, afterUpdatedAt time.Time, afterProfileID, afterCourseID string, limit int) ([]erpbridge.LearnProgress, error) {
	rows, err := a.repo.EnrollmentProgressChangedAfter(ctx, profileIDs, afterUpdatedAt, afterProfileID, afterCourseID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.LearnProgress, len(rows))
	for i, p := range rows {
		out[i] = erpbridge.LearnProgress{
			ProfileID: p.ProfileID, CourseID: p.CourseID,
			EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt,
		}
	}
	return out, nil
}

func (a erpEnrollmentAdapter) ProgressFor(ctx context.Context, profileIDs, courseIDs []string) ([]erpbridge.LearnProgress, error) {
	rows, err := a.repo.EnrollmentProgressFor(ctx, profileIDs, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.LearnProgress, len(rows))
	for i, p := range rows {
		out[i] = erpbridge.LearnProgress{
			ProfileID: p.ProfileID, CourseID: p.CourseID,
			EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt,
		}
	}
	return out, nil
}

type erpCatalogAdapter struct{ repo *content.Repository }

func (a erpCatalogAdapter) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error) {
	rows, err := a.repo.LearnCatalogCourses(ctx, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]erp.LearnCatalogCourse, len(rows))
	for i, c := range rows {
		out[i] = erp.LearnCatalogCourse{
			ID: c.ID, Title: c.Title, Summary: c.Summary,
			TopicCount: c.TopicCount, ItemCount: c.ItemCount, EstimatedHours: c.EstimatedHours,
		}
	}
	return out, nil
}

func (a erpCatalogAdapter) CourseTitlesByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return a.repo.CourseTitlesByIDs(ctx, ids)
}

type erpCredentialAdapter struct{ repo *credential.Repository }

func (a erpCredentialAdapter) CredentialByID(ctx context.Context, credentialID string) (*erpbridge.CredentialRow, error) {
	c, err := a.repo.ERPCredentialByID(ctx, credentialID)
	if err != nil || c == nil {
		return nil, err
	}
	return &erpbridge.CredentialRow{
		CredentialID: c.CredentialID, ProfileID: c.ProfileID,
		SubjectKind: c.SubjectKind, SubjectID: c.SubjectID,
		EvidenceTitle: c.EvidenceTitle, PublicSlug: c.PublicSlug,
		Status: c.Status, IssuedAt: c.IssuedAt, RevokedAt: c.RevokedAt,
	}, nil
}

func (a erpCredentialAdapter) CredentialsForProfilesPage(ctx context.Context, profileIDs []string, afterIssuedAt time.Time, afterID string, limit int) ([]erpbridge.CredentialRow, error) {
	rows, err := a.repo.ERPCredentialsForProfilesPage(ctx, profileIDs, afterIssuedAt, afterID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.CredentialRow, len(rows))
	for i, c := range rows {
		out[i] = erpbridge.CredentialRow{
			CredentialID: c.CredentialID, ProfileID: c.ProfileID,
			SubjectKind: c.SubjectKind, SubjectID: c.SubjectID,
			EvidenceTitle: c.EvidenceTitle, PublicSlug: c.PublicSlug,
			Status: c.Status, IssuedAt: c.IssuedAt, RevokedAt: c.RevokedAt,
		}
	}
	return out, nil
}

func attachERPBridgeLearnPorts(db *database.DB, ports *erpbridge.OwnershipPorts) {
	ports.Enrollments = erpEnrollmentAdapter{repo: learning.NewRepository(db)}
	ports.Catalog = erpCatalogAdapter{repo: content.NewRepository(db)}
	ports.Credentials = erpCredentialAdapter{repo: credential.NewRepository(db)}
}

func searchLearnCoursesFn(db *database.DB) func(context.Context, string, string, string, int, bool) ([]search.Hit, error) {
	return func(ctx context.Context, _, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
		rows, err := content.SearchCatalogCourses(ctx, db.Pool(), query, pat, limit, titlesOnly)
		if err != nil {
			return nil, err
		}
		out := make([]search.Hit, len(rows))
		for i, h := range rows {
			out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
		}
		return out, nil
	}
}

func searchLearnItemsFn(db *database.DB) func(context.Context, string, string, string, int, bool) ([]search.Hit, error) {
	return func(ctx context.Context, _, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
		rows, err := content.SearchCatalogItems(ctx, db.Pool(), query, pat, limit, titlesOnly)
		if err != nil {
			return nil, err
		}
		out := make([]search.Hit, len(rows))
		for i, h := range rows {
			out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
		}
		return out, nil
	}
}
