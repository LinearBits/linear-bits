package erpbridge

import (
	"context"
	"time"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// ProfileContact holds email and display name from domains/identity/profile.
type ProfileContact struct {
	Email       string
	DisplayName string
}

// OfferMeta holds currency and title from domains/commerce/billing.
type OfferMeta struct {
	Currency string
	Title    string
}

// PurchaseRevenueRow holds purchase fields from domains/commerce/entitlement.
type PurchaseRevenueRow struct {
	StripeSessionID string
	OfferID         string
	ProfileID       string
	AmountCents     int64
	Status          string
	CreatedAt       time.Time
}

// ProfilePort abstracts reads of public.profiles owned by identity/profile.
type ProfilePort interface {
	EmailStatus(ctx context.Context, profileID string) (email string, verified, found bool, err error)
	ContactsByIDs(ctx context.Context, ids []string) (map[string]ProfileContact, error)
}

// BillingOfferPort abstracts reads of billing.offers owned by commerce/billing.
type BillingOfferPort interface {
	OffersMetadataByIDs(ctx context.Context, offerIDs []string) (map[string]OfferMeta, error)
}

// EntitlementPurchasePort abstracts reads of billing.purchases owned by commerce/entitlement.
type EntitlementPurchasePort interface {
	ListPurchasesSince(ctx context.Context, since time.Time) ([]PurchaseRevenueRow, error)
	ListPurchasesBySessions(ctx context.Context, sessions []string) (map[string]PurchaseRevenueRow, error)
}

// LearningEnrollmentPort abstracts reads of public.course_enrollments owned by learning/learning.
type LearningEnrollmentPort interface {
	ProgressOf(ctx context.Context, profileID, courseID string) (*LearnProgress, error)
	ProgressChangedAfter(ctx context.Context, profileIDs []string, afterUpdatedAt time.Time, afterProfileID, afterCourseID string, limit int) ([]LearnProgress, error)
	ProgressFor(ctx context.Context, profileIDs, courseIDs []string) ([]LearnProgress, error)
}

// ContentCatalogPort abstracts reads of public.{courses,topics,items} owned by learning/content.
type ContentCatalogPort interface {
	LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error)
	CourseTitlesByIDs(ctx context.Context, ids []string) (map[string]string, error)
}

// CredentialRow holds verifiable credential fields from domains/learning/credential.
type CredentialRow struct {
	CredentialID  string
	ProfileID     string
	SubjectKind   string
	SubjectID     string
	EvidenceTitle string
	PublicSlug    string
	Status        string
	IssuedAt      time.Time
	RevokedAt     *time.Time
}

// CredentialPort abstracts reads of public.{credentials,credential_evidence} owned by learning/credential.
type CredentialPort interface {
	CredentialByID(ctx context.Context, credentialID string) (*CredentialRow, error)
	CredentialsForProfilesPage(ctx context.Context, profileIDs []string, afterIssuedAt time.Time, afterID string, limit int) ([]CredentialRow, error)
}

// OwnershipPorts bundles all cross-owner read ports wired into erpbridge by internal/app.
type OwnershipPorts struct {
	Profiles    ProfilePort
	Offers      BillingOfferPort
	Purchases   EntitlementPurchasePort
	Enrollments LearningEnrollmentPort
	Catalog     ContentCatalogPort
	Credentials CredentialPort
}

// RepositoryOption configures optional ownership ports on Repository.
type RepositoryOption func(*Repository)

// WithRepoOwnershipPorts installs cross-owner read ports on Repository.
func WithRepoOwnershipPorts(ports OwnershipPorts) RepositoryOption {
	return func(r *Repository) {
		r.ports = ports
	}
}

// WithOwnershipPorts installs cross-owner read ports on Handler's Repository.
func WithOwnershipPorts(ports OwnershipPorts) HandlerOption {
	return func(h *Handler) {
		if h.repo != nil {
			h.repo.ports = ports
		}
	}
}
