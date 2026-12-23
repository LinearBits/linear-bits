// Package jobcontract defines the open-source host contract implemented by an
// embedded Linear Jobs runtime (github.com/LinearBits/linear-job) injected into
// Linear Pad via build-tagged registration (-tags jobs_embedded).
package jobcontract

import (
	"context"
	"errors"
	"io"
	"net/http"
	"sync"

	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrNotCompiled is returned by Open when the binary was built without an
// embedded Linear Jobs implementation (default OSS builds / -tags no_jobs).
var ErrNotCompiled = errors.New("jobs: embedded runtime not compiled into this binary (rebuild with -tags jobs_embedded)")

// ErrFileNotFound signals that an object key does not exist in FileStore.
var ErrFileNotFound = errors.New("storage: object not found")

// Config is the Jobs deployment configuration passed from Pad's config.
type Config struct {
	IngestEnabled        bool
	ITOnly               bool
	PriorityAlertSources []string
	HostManagedMCP       bool
}

// FileReader grants only object reads to a subsystem.
type FileReader interface {
	Download(ctx context.Context, key string) (io.ReadCloser, error)
}

// PrivateWorkspace is an optional, separate store for a single verified admin.
type PrivateWorkspace struct {
	Store FileReader
	Email string
	Key   string
}

// FileStore is the slice of media object storage résumés use for originals.
type FileStore interface {
	FileReader
	Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error)
	Delete(ctx context.Context, key string) error
}

// Embedder computes dense vectors for semantic job matching.
type Embedder interface {
	Enabled() bool
	Embed(ctx context.Context, input []string) ([][]float64, error)
	EmbeddingModel() string
}

// AdminAuditor records privileged Jobs admin mutations in Pad's audit log.
type AdminAuditor func(ctx context.Context, actor *Profile, r *http.Request, action, recordID, summary string)

// Deps are the Pad host services injected into the embedded Jobs runtime.
type Deps struct {
	PrivateWorkspace      PrivateWorkspace
	Pool                  *pgxpool.Pool
	Auth                  Authenticator
	Profiles              ProfileStore
	ProfileLookup         ProfileLookup
	UserFiles             UserFileStore
	LearningEvidence      LearningEvidenceReader
	Entitlements          EntitlementEngine
	Mail                  *mail.Service
	AI                    *llm.Client
	HostedDraftSpendGuard *aispend.AccountGuard
	TechSkills            SkillPrepProvider
	AdminAudit            AdminAuditor
}

// Worker is one supervised background loop owned by the Jobs runtime.
type Worker struct {
	Name string
	Run  func(context.Context)
}

// CreditsLedger is the slice of Jobs' apply-credit ledger exposed to Pad's
// admin console for credit inspections and adjustments.
type CreditsLedger interface {
	GetCreditBalance(ctx context.Context, profileID string, initialGrant int) (int, error)
	AdjustCredits(ctx context.Context, profileID string, delta int, reason, refID string, initialGrant int) (balance int, ok bool, err error)
	CreditLedgerView(ctx context.Context, profileID string) (any, error)
	GrantMonthlyCredits(ctx context.Context, profileID string, allotment int, periodRef string) (bool, error)
	AdjustCreditsWithAudit(
		ctx context.Context,
		profileID string,
		delta int,
		reason, refID string,
		initialGrant int,
		auditFn func(context.Context, pgx.Tx, int) error,
	) (balance int, ok bool, err error)
}

// Runtime is the full in-process contract implemented by an embedded Linear
// Jobs runtime injected into Linear Pad.
type Runtime interface {
	Register(mux httproute.Router)
	SetFeatureGate(flags FeatureGate)
	SetFileStore(store FileStore)
	SetEmbeddingClient(embedding Embedder)
	SetERPHiring(port ERPHiring)
	HandleERPEvent(ctx context.Context, eventType, tenantID, entityID string)
	ReconcileERPHiring(ctx context.Context)
	Workers() []Worker
	HostedResumeDraftUsage(ctx context.Context, p *Profile) *Allowance
	ExportProfileData(ctx context.Context, profileID string) (map[string]any, error)
	PurgeStoredFiles(ctx context.Context, profileID string)
	CareerPresence(ctx context.Context, profileID string) (CareerPresence, error)
	MembershipsForProfiles(ctx context.Context, profileIDs []string) (map[string][]MembershipSummary, error)
	SearchCareerEntities(ctx context.Context, profileID, query string, limit int) ([]CareerSearchHit, error)
	CreditsLedger() CreditsLedger
	OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error)
	OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error)
	CareerValue(ctx context.Context, profileID string) (CareerValue, error)
	DashboardMetrics(ctx context.Context) (DashboardMetrics, error)
	Mounted() bool
}

// Opener boots an in-process Jobs runtime from host dependencies and config.
type Opener func(deps Deps, cfg Config) Runtime

// RowCountProbe counts rows in a Jobs-owned table within tx.
type RowCountProbe func(ctx context.Context, tx pgx.Tx) (int64, error)

var (
	providerMu        sync.RWMutex
	provider          Opener
	companyCountProbe RowCountProbe
)

// RegisterCompanyCountProbe installs the boot-time linear_job.jobtrace_companies
// row-count probe registered by github.com/LinearBits/linear-job.
func RegisterCompanyCountProbe(fn RowCountProbe) {
	providerMu.Lock()
	companyCountProbe = fn
	providerMu.Unlock()
}

// HasCompanyCountProbe reports whether a Jobs company-count probe is registered.
func HasCompanyCountProbe() bool {
	providerMu.RLock()
	ok := companyCountProbe != nil
	providerMu.RUnlock()
	return ok
}

// CountJobtraceCompanies invokes the registered linear-job company count probe.
// Returns ErrNotCompiled when this binary was built without Jobs embedded.
func CountJobtraceCompanies(ctx context.Context, tx pgx.Tx) (int64, error) {
	providerMu.RLock()
	fn := companyCountProbe
	providerMu.RUnlock()
	if fn == nil {
		return 0, ErrNotCompiled
	}
	return fn(ctx, tx)
}

// RegisterProvider installs the Jobs runtime opener for this binary.
// github.com/LinearBits/linear-job registers itself via init(), enabling Pad
// to embed Jobs without a compile-time dependency in default OSS builds.
func RegisterProvider(opener Opener) {
	providerMu.Lock()
	provider = opener
	providerMu.Unlock()
}

// HasProvider reports whether a Jobs runtime implementation is registered in
// this binary.
func HasProvider() bool {
	providerMu.RLock()
	ok := provider != nil
	providerMu.RUnlock()
	return ok
}

// Open constructs the registered Jobs runtime provider, or returns
// ErrNotCompiled when this binary was built without Jobs embedded.
func Open(deps Deps, cfg Config) (Runtime, error) {
	providerMu.RLock()
	fn := provider
	providerMu.RUnlock()
	if fn == nil {
		return nil, ErrNotCompiled
	}
	return fn(deps, cfg), nil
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
