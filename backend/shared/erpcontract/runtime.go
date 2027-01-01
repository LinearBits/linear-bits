package erpcontract

import (
	"context"
	"net/http"
	"sync"

	"github.com/jackc/pgx/v5/pgxpool"
)

// LearningPort is the ERP side of "learning at work": the training an
// employer assigned moves with the member's Linear Learn progress, and
// verifiable credentials mirror into HR employee certifications.
type LearningPort interface {
	SyncLearnCourseProgress(ctx context.Context, progress LearnCourseProgress) (LearnSyncResult, error)
	LearnLinkedProfileIDs(ctx context.Context) ([]string, error)
	OpenLearnAssignments(ctx context.Context, after LearnAssignment, limit int) ([]LearnAssignment, error)
	ImportLearnCourses(ctx context.Context, req ImportLearnCoursesRequest) (*ImportLearnCoursesResult, error)
}

// RevenuePort is the ERP side of platform revenue posting.
type RevenuePort interface {
	PostPlatformRevenue(ctx context.Context, ev PlatformRevenueEvent) (*PlatformRevenuePosting, error)
	PlatformRevenueReady(ctx context.Context, tenantCode, companyCode string) error
}

// PlatformWorkspacePort is an optional extension implemented by runtimes that
// surface the internal LinearBits Platform workspace for platform staff and
// apply identity-aware workspace creation quotas (e.g. unlimited for Platform
// Owners).
type PlatformWorkspacePort interface {
	EnsurePlatformWorkspace(ctx context.Context, identity *PadIdentity) (*WorkspaceSummary, error)
	WorkspaceCreationQuotaForIdentity(ctx context.Context, identity *PadIdentity) (WorkspaceCreationQuota, error)
}

// Runtime is the full in-process contract implemented by an embedded ERP
// runtime injected into Linear Pad.
type Runtime interface {
	Handler() http.Handler
	CheckHealth(ctx context.Context) error
	Modules() []DomainModuleInfo
	Status(ctx context.Context) RuntimeStatus
	Close(ctx context.Context) error
	PublishExternalEvent(ctx context.Context, eventType, actorID, entityID string, payload map[string]any)
	ListWorkspacesForEmail(ctx context.Context, email string) ([]WorkspaceSummary, error)
	ListWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]WorkspaceSummary, error)
	CanCreateWorkspaceForProfile(ctx context.Context, profileID, email string) (bool, error)
	WorkspaceCreationQuotaForProfile(ctx context.Context, profileID, email string) (WorkspaceCreationQuota, error)
	ResolveWorkspaceHost(ctx context.Context, host string) (*WorkspaceHostInfo, error)
	ListAllTenants(ctx context.Context, limit int) ([]TenantOverview, error)
	ProvisionWorkspaceForPadUser(ctx context.Context, req ProvisionWorkspaceRequest) (*ProvisionWorkspaceResult, error)
	ListInvitationsForEmail(ctx context.Context, email string) ([]WorkspaceInvitation, error)
	AcceptInvitationForEmail(ctx context.Context, req AcceptInvitationRequest) (*AcceptInvitationResult, error)
	InvitationForToken(ctx context.Context, token, email string) (*TokenInvitation, error)
	AcceptInvitationByTokenForEmail(ctx context.Context, req AcceptInvitationByTokenRequest) (*AcceptInvitationResult, error)
	InvalidateSessionForEmail(email string)
	SyncPadProfile(ctx context.Context, profileID, email, displayName string)
	DetachPadProfile(ctx context.Context, profileID, email string) error
	// WorkspacesLeftWithoutAdmin names the workspaces where the accounts
	// DetachPadProfile would shut hold the only workspace-wide admin grant
	// while other people still work there.
	WorkspacesLeftWithoutAdmin(ctx context.Context, profileID, email string) ([]string, error)
	LearningPort
	RevenuePort
	WorkspacePresenceForEmail(ctx context.Context, email string) ([]PersonWorkspace, error)
	// CheckSignIn refuses (with a ClientError) a member whose LinearBits sign-in,
	// given with WithSignIn, the workspace does not accept, or whose address,
	// given with WithClientIP, is outside the networks the workspace opens from.
	CheckSignIn(ctx context.Context, tenantID, erpUserID string) error
	AccountsForPeople(ctx context.Context, refs []PersonRef) (map[string][]PersonAccount, error)
	AdministeredCompanies(ctx context.Context, email string) ([]AdministeredCompany, error)
	UpsertJobsPosting(ctx context.Context, p JobsPostingMirror) (string, error)
	UpsertJobsApplication(ctx context.Context, a JobsApplicationMirror) (*JobsApplicationMirrorResult, error)
	HiredJobsApplications(ctx context.Context, tenantID string, externalIDs []string) ([]string, error)
	JobsApplicationForEvent(ctx context.Context, tenantID, entityID string) (externalID string, hired bool, err error)
	SearchWorkspaceEntities(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]ERPSearchHit, error)
	SyncEmployeeCertification(ctx context.Context, cert EmployeeCertificationSync) (int, error)
	ListEmployeeCertificationsForProfile(ctx context.Context, profileID string) ([]EmployeeCertificationRecord, error)
	// ListWorkspaceEmployeeCertifications lists a workspace's certification
	// records, of one employee when employeeID is set. companyIDs nil means
	// every company; otherwise only records of those companies.
	ListWorkspaceEmployeeCertifications(ctx context.Context, tenantID, employeeID string, companyIDs []string) ([]EmployeeCertificationRecord, error)
}

// Opener boots an in-process ERP runtime using the shared host configuration.
type Opener func(ctx context.Context, opts Options) (Runtime, error)

// PostMigrateFunc reconciles optional ERP suite schemas after core SQL
// migrations finish.
type PostMigrateFunc func(ctx context.Context, pool *pgxpool.Pool) error

var (
	providerMu  sync.RWMutex
	provider    Opener
	postMigrate PostMigrateFunc
)

// RegisterPostMigrate installs an optional post-migration reconciler for
// embedded ERP builds.
func RegisterPostMigrate(fn PostMigrateFunc) {
	providerMu.Lock()
	postMigrate = fn
	providerMu.Unlock()
}

// RunPostMigrate runs the registered post-migration reconciler when present.
func RunPostMigrate(ctx context.Context, pool *pgxpool.Pool) error {
	providerMu.RLock()
	fn := postMigrate
	providerMu.RUnlock()
	if fn == nil {
		return nil
	}
	return fn(ctx, pool)
}

// RegisterProvider installs the ERP runtime opener for this binary.
// An optional ERP plugin package registers itself via init(), enabling the
// host to boot ERP without a compile-time dependency on proprietary ERP code.
func RegisterProvider(opener Opener) {
	providerMu.Lock()
	provider = opener
	providerMu.Unlock()
}

// HasProvider reports whether an ERP runtime implementation is registered in
// this binary.
func HasProvider() bool {
	providerMu.RLock()
	ok := provider != nil
	providerMu.RUnlock()
	return ok
}

// Open boots the registered ERP runtime provider, or returns ErrNotCompiled
// when this binary was built without an ERP implementation.
func Open(ctx context.Context, opts Options) (Runtime, error) {
	providerMu.RLock()
	fn := provider
	providerMu.RUnlock()
	if fn == nil {
		return nil, ErrNotCompiled
	}
	return fn(ctx, opts)
}

// SwapProviderForTest replaces the registered provider for the duration of a
// test and returns a restore function to run in defer / t.Cleanup.
func SwapProviderForTest(opener Opener) func() {
	providerMu.Lock()
	prev := provider
	provider = opener
	providerMu.Unlock()
	return func() {
		providerMu.Lock()
		provider = prev
		providerMu.Unlock()
	}
}
