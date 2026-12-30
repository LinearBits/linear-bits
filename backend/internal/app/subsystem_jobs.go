package app

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

// jobsBridge adapts an embedded jobcontract.Runtime (from
// github.com/LinearBits/linear-job) onto Pad's service composition, feature
// gate verification, background worker loop, and cross-module hooks.
// When Jobs is not compiled or disabled, rt is nil and every method degrades
// cleanly without panicking.
type jobsBridge struct {
	rt       jobcontract.Runtime
	flags    featureflags.Gate
	jobsPool *pgxpool.Pool
}

// Close releases any dedicated Jobs database pool opened via JOBS_DATABASE_URL.
func (b *jobsBridge) Close() {
	if b != nil && b.jobsPool != nil {
		b.jobsPool.Close()
		b.jobsPool = nil
	}
}

type jobsBridgeOption func(*jobsBridge)

func withJobsFileStore(store storage.Storage) jobsBridgeOption {
	return func(b *jobsBridge) {
		if b.rt != nil && store != nil {
			b.rt.SetFileStore(jobsFileStoreAdapter{store: store})
		}
	}
}

func withJobsERPHiring(port jobcontract.ERPHiring) jobsBridgeOption {
	return func(b *jobsBridge) {
		if b.rt != nil && port != nil {
			b.rt.SetERPHiring(port)
		}
	}
}

func newJobsBridge(rt jobcontract.Runtime, flags featureflags.Gate, opts ...jobsBridgeOption) *jobsBridge {
	b := &jobsBridge{rt: rt}
	if flags != nil {
		b.flags = flags
		if b.rt != nil {
			b.rt.SetFeatureGate(jobsFeatureGateAdapter{gate: flags})
		}
	}
	for _, opt := range opts {
		if opt != nil {
			opt(b)
		}
	}
	return b
}

func newInventoryJobsBridge() *jobsBridge {
	rt, err := jobcontract.Open(jobcontract.Deps{}, jobcontract.Config{HostManagedMCP: true})
	if err != nil {
		return &jobsBridge{}
	}
	return &jobsBridge{rt: rt}
}

func (b *jobsBridge) Mounted() bool {
	return b != nil && b.rt != nil && b.rt.Mounted()
}

func (b *jobsBridge) Register(mux httproute.Router) {
	if b == nil || b.rt == nil {
		return
	}
	// Jobs checks sessions, extension tokens and webhook signatures in its handlers.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	b.rt.Register(wrapJobsAdminRouter(delegated))
}

func (b *jobsBridge) StartWorkers(ctx context.Context, run func(name string, fn func(context.Context))) {
	if b == nil || b.rt == nil {
		return
	}
	for _, w := range b.rt.Workers() {
		run(w.Name, w.Run)
	}
}

func (b *jobsBridge) HandleERPEvent(ctx context.Context, eventType, tenantID, entityID string) {
	if b == nil || b.rt == nil {
		return
	}
	b.rt.HandleERPEvent(ctx, eventType, tenantID, entityID)
}

func (b *jobsBridge) ReconcileERPHiring(ctx context.Context) {
	if b == nil || b.rt == nil {
		return
	}
	b.rt.ReconcileERPHiring(ctx)
}

func (b *jobsBridge) HostedResumeDraftUsage(ctx context.Context, p *identitykit.Profile) *entitlementkit.Allowance {
	if b == nil || b.rt == nil {
		return nil
	}
	return allowanceFromContractPtr(b.rt.HostedResumeDraftUsage(ctx, profileToContract(p)))
}

func (b *jobsBridge) ExportProfileData(ctx context.Context, profileID string) (map[string]any, error) {
	if b == nil || b.rt == nil {
		return nil, nil
	}
	return b.rt.ExportProfileData(ctx, profileID)
}

func (b *jobsBridge) PurgeStoredFiles(ctx context.Context, profileID string) {
	if b == nil || b.rt == nil {
		return
	}
	b.rt.PurgeStoredFiles(ctx, profileID)
}

func (b *jobsBridge) CareerPresence(ctx context.Context, profileID string) (jobcontract.CareerPresence, error) {
	if b == nil || b.rt == nil {
		return jobcontract.CareerPresence{}, nil
	}
	return b.rt.CareerPresence(ctx, profileID)
}

func (b *jobsBridge) MembershipsForProfiles(ctx context.Context, profileIDs []string) (map[string][]jobcontract.MembershipSummary, error) {
	if b == nil || b.rt == nil {
		return map[string][]jobcontract.MembershipSummary{}, nil
	}
	return b.rt.MembershipsForProfiles(ctx, profileIDs)
}

func (b *jobsBridge) SearchCareerEntities(ctx context.Context, profileID, query string, limit int) ([]jobcontract.CareerSearchHit, error) {
	if b == nil || b.rt == nil {
		return nil, nil
	}
	return b.rt.SearchCareerEntities(ctx, profileID, query, limit)
}

func (b *jobsBridge) CreditsLedger() admin.CreditsAdjuster {
	if b == nil || b.rt == nil {
		return nil
	}
	ledger := b.rt.CreditsLedger()
	if ledger == nil {
		return nil
	}
	return ledger
}

func (b *jobsBridge) OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error) {
	if b == nil || b.rt == nil {
		return false, nil
	}
	return b.rt.OwnsApplication(ctx, ownerID, applicationID)
}

func (b *jobsBridge) OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error) {
	if b == nil || b.rt == nil {
		return false, nil
	}
	return b.rt.OwnsJob(ctx, ownerID, jobID)
}

// openJobsSubsystem conditionally boots the in-process Linear Jobs runtime
// registered via shared/jobcontract (-tags jobs_embedded).
// Activation policy (cfg.JobsEnabledMode):
//   - "false": the runtime stays off (lean Learn-only mode / isolated tests).
//   - "true":  fails Service.Open loudly if no Jobs provider is compiled.
//   - "auto":  (default) mounts whenever compiled in; degrades cleanly when absent.
func openJobsSubsystem(
	db *database.DB,
	cfg config.Config,
	authSvc *auth.Handler,
	profileRepo *profile.Repository,
	learningRepo *learning.Repository,
	credentialRepo *credential.Repository,
	entEngine *entitlement.Engine,
	mailSvc *mail.Service,
	aiClient *llm.Client,
	hostedDraftSpendGuard *aispend.AccountGuard,
	techskillsHandler *techskills.Handler,
	flags featureflags.Gate,
	opts ...jobsBridgeOption,
) (*jobsBridge, error) {
	mode := strings.ToLower(strings.TrimSpace(cfg.JobsEnabledMode))
	if mode == "false" {
		slog.Info("jobs subsystem disabled via JOBS_ENABLED=false")
		return newJobsBridge(nil, flags), nil
	}
	requested := mode == "true"
	if !jobcontract.HasProvider() {
		if requested {
			return nil, jobcontract.ErrNotCompiled
		}
		slog.Info("jobs subsystem not compiled into this binary (no Jobs provider registered); serving Pad without Jobs")
		return newJobsBridge(nil, flags), nil
	}

	pool := db.Pool()
	var dedicatedPool *pgxpool.Pool
	separateDB := strings.TrimSpace(cfg.JobsDatabaseURL) != ""
	if separateDB {
		pCfg, parseErr := pgxpool.ParseConfig(strings.TrimSpace(cfg.JobsDatabaseURL))
		if parseErr != nil {
			return nil, parseErr
		}
		if pCfg.ConnConfig.RuntimeParams == nil {
			pCfg.ConnConfig.RuntimeParams = map[string]string{}
		}
		pCfg.ConnConfig.RuntimeParams["search_path"] = "jobs,public"
		opened, openErr := pgxpool.NewWithConfig(context.Background(), pCfg)
		if openErr != nil {
			return nil, openErr
		}
		pingCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		if pingErr := opened.Ping(pingCtx); pingErr != nil {
			cancel()
			opened.Close()
			return nil, fmt.Errorf("jobs database ping failed: %w", pingErr)
		}
		cancel()
		dedicatedPool = opened
		pool = opened
	}
	var studyEvents studyEventCounter
	if db.Pool() != nil && learningRepo != nil {
		studyEvents = learningRepo
	}
	aiClient = jobsAIWithEmbeddingMode(aiClient, cfg.JobsHostedEmbeddingsMode, padml.ConfigFromEnv().BaseURL != "")
	var profileLookup jobcontract.ProfileLookup
	var profileLookupPort jobcontract.ProfileLookupPort
	var userFiles jobcontract.UserFileStore
	var userFileStorePort jobcontract.UserFileStorePort
	if separateDB {
		if profileRepo != nil {
			profileLookupPort = newJobsProfileLookupPortAdapter(profileRepo)
			userFileStorePort = newJobsUserFileStorePortAdapter(profileRepo)
		}
	} else {
		profileLookup = newJobsProfileLookupAdapter(profileRepo)
		userFiles = newJobsUserFileStoreAdapter(profileRepo)
	}
	deps := jobcontract.Deps{
		PrivateWorkspace:      openJobsPrivateWorkspace(cfg.JobsPrivateWorkspace),
		Pool:                  pool,
		Auth:                  newJobsAuthAdapter(authSvc),
		Profiles:              newJobsProfileStoreAdapter(profileRepo),
		ProfileLookup:         profileLookup,
		ProfileLookupPort:     profileLookupPort,
		UserFiles:             userFiles,
		UserFileStorePort:     userFileStorePort,
		LearningEvidence:      newJobsLearningEvidenceAdapter(studyEvents, learningRepo, credentialRepo),
		Entitlements:          newJobsEntitlementAdapter(entEngine),
		Mail:                  mailSvc,
		AI:                    aiClient,
		HostedDraftSpendGuard: hostedDraftSpendGuard,
		TechSkills:            newJobsTechSkillsAdapter(techskillsHandler),
		AdminAudit: func(ctx context.Context, actor *jobcontract.Profile, r *http.Request, action, recordID, summary string) {
			if db.Pool() == nil {
				return
			}
			audit.Record(ctx, db.Pool(), profileFromContract(actor), r, action, "jobs", recordID, summary)
		},
	}
	rt, err := jobcontract.Open(deps, jobcontract.Config{
		HostManagedMCP: true,
	})
	if err != nil {
		if dedicatedPool != nil {
			dedicatedPool.Close()
		}
		if requested || !errors.Is(err, jobcontract.ErrNotCompiled) {
			return nil, err
		}
		slog.Info("jobs subsystem not compiled in this build; serving Pad without Jobs")
		return newJobsBridge(nil, flags), nil
	}
	slog.Info("jobs subsystem mounted in-process", "required", requested, "separate_db", separateDB)
	b := newJobsBridge(rt, flags, opts...)
	b.jobsPool = dedicatedPool
	return b, nil
}

// --- Host adapters ---

type jobsFeatureGateAdapter struct {
	gate featureflags.Gate
}

func (a jobsFeatureGateAdapter) Enabled(ctx context.Context, key jobcontract.FeatureFlagKey) bool {
	return featureflags.Enabled(ctx, a.gate, featureflags.Key(key))
}

type jobsFileStoreAdapter struct {
	store storage.Storage
}

func (a jobsFileStoreAdapter) Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error) {
	return a.store.Upload(ctx, key, reader, contentType)
}

func (a jobsFileStoreAdapter) Download(ctx context.Context, key string) (io.ReadCloser, error) {
	rc, err := a.store.Download(ctx, key)
	if errors.Is(err, storage.ErrNotFound) {
		return nil, jobcontract.ErrFileNotFound
	}
	return rc, err
}

func (a jobsFileStoreAdapter) Delete(ctx context.Context, key string) error {
	err := a.store.Delete(ctx, key)
	if errors.Is(err, storage.ErrNotFound) {
		return jobcontract.ErrFileNotFound
	}
	return err
}

// CanReleaseDatabaseCopy forwards durable object-storage capability to linear-job
// so RESUME_OBJECT_STORAGE_PRIMARY compaction activates on S3 / Railway Buckets.
func (a jobsFileStoreAdapter) CanReleaseDatabaseCopy() bool {
	return storage.IsDurable(a.store)
}

type jobsProfileStoreAdapter struct {
	repo *profile.Repository
}

func newJobsProfileStoreAdapter(repo *profile.Repository) jobcontract.ProfileStore {
	if repo == nil {
		return nil
	}
	return jobsProfileStoreAdapter{repo: repo}
}

func (a jobsProfileStoreAdapter) ProfileByID(ctx context.Context, id string) (*jobcontract.Profile, error) {
	// A bearer grant has no browser session. Resolve current email verification
	// on each lookup so a changed address cannot retain Jobs access.
	p, fields, err := a.repo.ProfileWithAuthFields(ctx, id)
	if p != nil {
		p.EmailVerifiedAt = fields.EmailVerifiedAt
	}
	return profileToContract(p), err
}

func (a jobsProfileStoreAdapter) GetPlatformAISettings(ctx context.Context) (jobcontract.PlatformAISettings, error) {
	s, err := a.repo.GetPlatformAISettings(ctx)
	return jobcontract.PlatformAISettings{
		PlatformFallbackEnabled: s.PlatformFallbackEnabled,
		DisabledProviders:       s.DisabledProviders,
		UpdatedAt:               s.UpdatedAt,
	}, err
}

func (a jobsProfileStoreAdapter) RecordAIUsageEvent(ctx context.Context, event jobcontract.AIUsageEvent) error {
	return a.repo.RecordAIUsageEvent(ctx, aikit.AIUsageEvent{
		ProfileID:        event.ProfileID,
		Feature:          event.Feature,
		Provider:         event.Provider,
		Model:            event.Model,
		Status:           event.Status,
		PromptTokens:     event.PromptTokens,
		CompletionTokens: event.CompletionTokens,
		LatencyMs:        event.LatencyMs,
		ErrorMessage:     event.ErrorMessage,
	})
}

func (a jobsProfileStoreAdapter) GetAIProviderForProfile(ctx context.Context, profileID, provider string) (jobcontract.AIProviderCredential, bool, error) {
	c, ok, err := a.repo.GetAIProviderForProfile(ctx, profileID, provider)
	return jobcontract.AIProviderCredential{
		Provider:  c.Provider,
		APIKey:    c.APIKey,
		Model:     c.Model,
		BaseURL:   c.BaseURL,
		Label:     c.Label,
		HasAPIKey: c.HasAPIKey,
	}, ok, err
}

func (a jobsProfileStoreAdapter) GetActiveAIProviderForProfile(ctx context.Context, profileID string) (jobcontract.AIProviderCredential, bool, error) {
	c, ok, err := a.repo.GetActiveAIProviderForProfile(ctx, profileID)
	return jobcontract.AIProviderCredential{
		Provider:  c.Provider,
		APIKey:    c.APIKey,
		Model:     c.Model,
		BaseURL:   c.BaseURL,
		Label:     c.Label,
		HasAPIKey: c.HasAPIKey,
	}, ok, err
}

func (a jobsProfileStoreAdapter) ListAIProviderIntegrations(ctx context.Context, profileID string) ([]jobcontract.AIProviderIntegrationStatus, error) {
	rows, err := a.repo.ListAIProviderIntegrations(ctx, profileID)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.AIProviderIntegrationStatus, 0, len(rows))
	for _, r := range rows {
		out = append(out, jobcontract.AIProviderIntegrationStatus{
			Provider:   r.Provider,
			Configured: r.Configured,
			HasKey:     r.HasKey,
			Active:     r.Active,
			Model:      r.Model,
			BaseURL:    r.BaseURL,
			Label:      r.Label,
		})
	}
	return out, nil
}

func (a jobsProfileStoreAdapter) GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]jobcontract.AIFeatureRoute, error) {
	rows, err := a.repo.GetAIFeatureRoutesForProfile(ctx, profileID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]jobcontract.AIFeatureRoute, len(rows))
	for k, v := range rows {
		out[k] = jobcontract.AIFeatureRoute{Provider: v.Provider, Model: v.Model}
	}
	return out, nil
}

func (a jobsProfileStoreAdapter) GetOpenAIKeyForProfile(ctx context.Context, profileID string) (string, bool, error) {
	return a.repo.GetOpenAIKeyForProfile(ctx, profileID)
}

func (a jobsProfileStoreAdapter) IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error) {
	return a.repo.IsAIPlatformEligible(ctx, profileID)
}

func (a jobsProfileStoreAdapter) UploadToActiveStorage(ctx context.Context, profileID, filename, contentType string, data []byte) (jobcontract.StorageUploadResult, error) {
	res, err := a.repo.UploadToActiveStorage(ctx, profileID, filename, contentType, data)
	if err != nil {
		switch {
		case errors.Is(err, profile.ErrStorageNotConfigured):
			err = jobcontract.ErrStorageNotConfigured
		case errors.Is(err, profile.ErrStorageAuthorizationRequired):
			err = jobcontract.ErrStorageAuthorizationRequired
		case errors.Is(err, profile.ErrStorageProviderUnavailable):
			err = jobcontract.ErrStorageProviderUnavailable
		case errors.Is(err, profile.ErrStorageUploadInvalid):
			err = jobcontract.ErrStorageUploadInvalid
		case errors.Is(err, profile.ErrStorageUploadConflict):
			err = jobcontract.ErrStorageUploadConflict
		case errors.Is(err, profile.ErrStorageUploadFailed):
			err = jobcontract.ErrStorageUploadFailed
		}
		return jobcontract.StorageUploadResult{}, err
	}
	return jobcontract.StorageUploadResult{
		Provider:    res.Provider,
		Filename:    res.Filename,
		ContentType: res.ContentType,
		Size:        res.Size,
		RemoteID:    res.RemoteID,
		Path:        res.Path,
		URL:         res.URL,
		UploadedAt:  res.UploadedAt,
	}, nil
}
