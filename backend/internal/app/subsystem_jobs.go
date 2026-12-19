package app

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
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
	"github.com/jackc/pgx/v5/pgxpool"
)

// jobsBridge adapts an embedded jobcontract.Runtime (from
// github.com/LinearBits/linear-job) onto Pad's service composition, feature
// gate verification, background worker loop, and cross-module hooks.
// When Jobs is not compiled or disabled, rt is nil and every method degrades
// cleanly without panicking.
type jobsBridge struct {
	rt    jobcontract.Runtime
	flags featureflags.Gate
}

func newJobsBridge(rt jobcontract.Runtime) *jobsBridge {
	return &jobsBridge{rt: rt}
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
	b.rt.Register(wrapJobsAdminRouter(mux))
}

func (b *jobsBridge) SetFeatureGate(gate featureflags.Gate) {
	if b == nil {
		return
	}
	b.flags = gate
	if b.rt != nil {
		b.rt.SetFeatureGate(jobsFeatureGateAdapter{gate: gate})
	}
}

func (b *jobsBridge) StartWorkers(ctx context.Context, run func(name string, fn func(context.Context))) {
	if b == nil || b.rt == nil {
		return
	}
	for _, w := range b.rt.Workers() {
		run(w.Name, w.Run)
	}
}

func (b *jobsBridge) SetFileStore(store storage.Storage) {
	if b == nil || b.rt == nil || store == nil {
		return
	}
	b.rt.SetFileStore(jobsFileStoreAdapter{store: store})
}

func (b *jobsBridge) SetERPHiring(port jobcontract.ERPHiring) {
	if b == nil || b.rt == nil {
		return
	}
	b.rt.SetERPHiring(port)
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
	entEngine *entitlement.Engine,
	mailSvc *mail.Service,
	aiClient *llm.Client,
	hostedDraftSpendGuard *aispend.AccountGuard,
	techskillsHandler *techskills.Handler,
) (*jobsBridge, error) {
	mode := strings.ToLower(strings.TrimSpace(cfg.JobsEnabledMode))
	if mode == "false" {
		slog.Info("jobs subsystem disabled via JOBS_ENABLED=false")
		return &jobsBridge{}, nil
	}
	requested := mode == "true"
	if !jobcontract.HasProvider() {
		if requested {
			return nil, jobcontract.ErrNotCompiled
		}
		slog.Info("jobs subsystem not compiled into this binary (no Jobs provider registered); serving Pad without Jobs")
		return &jobsBridge{}, nil
	}

	var pool *pgxpool.Pool
	if db != nil {
		pool = db.Pool()
	}
	aiClient = jobsAIWithEmbeddingMode(aiClient, cfg.JobsHostedEmbeddingsMode, padml.ConfigFromEnv().BaseURL != "")
	deps := jobcontract.Deps{
		PrivateWorkspace:      openJobsPrivateWorkspace(cfg.JobsPrivateWorkspace),
		Pool:                  pool,
		Auth:                  newJobsAuthAdapter(authSvc),
		Profiles:              newJobsProfileStoreAdapter(profileRepo),
		Entitlements:          newJobsEntitlementAdapter(entEngine),
		Mail:                  mailSvc,
		AI:                    aiClient,
		HostedDraftSpendGuard: hostedDraftSpendGuard,
		TechSkills:            newJobsTechSkillsAdapter(techskillsHandler),
		AdminAudit: func(ctx context.Context, actor *jobcontract.Profile, r *http.Request, action, recordID, summary string) {
			if pool == nil {
				return
			}
			audit.Record(ctx, pool, profileFromContract(actor), r, action, "jobs", recordID, summary)
		},
	}
	rt, err := jobcontract.Open(deps, jobcontract.Config{
		IngestEnabled:        cfg.JobsIngestEnabled,
		ITOnly:               cfg.JobsITOnly,
		PriorityAlertSources: cfg.JobsPriorityAlertSources,
		HostManagedMCP:       true,
	})
	if err != nil {
		if requested {
			return nil, err
		}
		slog.Warn("jobs subsystem failed to open; serving Pad without Jobs", "error", err)
		return &jobsBridge{}, nil
	}
	slog.Info("jobs subsystem mounted in-process", "required", requested)
	return newJobsBridge(rt), nil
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
	// on each lookup so a changed address cannot retain ERP access.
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

type jobsEntitlementAdapter struct {
	engine *entitlement.Engine
}

func newJobsEntitlementAdapter(engine *entitlement.Engine) jobcontract.EntitlementEngine {
	if engine == nil {
		return nil
	}
	return jobsEntitlementAdapter{engine: engine}
}

func entOptsFromContract(opts jobcontract.ResolveOptions) entitlementkit.ResolveOptions {
	return entitlementkit.ResolveOptions{
		ProfileID:          opts.ProfileID,
		PlanID:             opts.PlanID,
		SubscriptionStatus: opts.SubscriptionStatus,
		CurrentPeriodEnd:   opts.CurrentPeriodEnd,
		IsAdmin:            opts.IsAdmin,
	}
}

func allowanceToContract(a entitlementkit.Allowance) jobcontract.Allowance {
	return jobcontract.Allowance{
		Key:       a.Key,
		Unlimited: a.Unlimited,
		Limit:     a.Limit,
		Remaining: a.Remaining,
		Period:    a.Period,
		ResetsAt:  a.ResetsAt,
		ChargedAt: a.ChargedAt,
		Replayed:  a.Replayed,
	}
}

func allowanceFromContract(a jobcontract.Allowance) entitlementkit.Allowance {
	return entitlementkit.Allowance{
		Key:       a.Key,
		Unlimited: a.Unlimited,
		Limit:     a.Limit,
		Remaining: a.Remaining,
		Period:    a.Period,
		ResetsAt:  a.ResetsAt,
		ChargedAt: a.ChargedAt,
		Replayed:  a.Replayed,
	}
}

func allowanceFromContractPtr(a *jobcontract.Allowance) *entitlementkit.Allowance {
	if a == nil {
		return nil
	}
	out := allowanceFromContract(*a)
	return &out
}

func (a jobsEntitlementAdapter) Require(ctx context.Context, opts jobcontract.ResolveOptions, flag string) (int, string) {
	return entitlement.Require(ctx, a.engine, entOptsFromContract(opts), flag)
}

func (a jobsEntitlementAdapter) MeterLimit(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string) int {
	return a.engine.MeterLimit(ctx, entOptsFromContract(opts), meterKey)
}

func (a jobsEntitlementAdapter) MonthlyApplyCredits(ctx context.Context, opts jobcontract.ResolveOptions) int {
	return entitlement.MonthlyApplyCredits(ctx, a.engine, entOptsFromContract(opts))
}

func (a jobsEntitlementAdapter) GrantedByAnyPlan(ctx context.Context, flag string) bool {
	if a.engine == nil || a.engine.Registry == nil {
		return true
	}
	for _, planID := range []string{"free", "starter", "pro"} {
		for _, rule := range a.engine.Registry.RulesFor(ctx, entitlement.RuleSourcePlan, planID) {
			if rule.EntitlementKey == flag && rule.ContentRefType == "" && rule.ContentRefID == "" {
				return true
			}
		}
	}
	return false
}

func (a jobsEntitlementAdapter) AllowanceFor(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string, now time.Time) (jobcontract.Allowance, bool, error) {
	al, known, err := a.engine.AllowanceFor(ctx, entOptsFromContract(opts), meterKey, now)
	if errors.Is(err, entitlement.ErrAllowanceUnavailable) {
		err = jobcontract.ErrAllowanceUnavailable
	}
	return allowanceToContract(al), known, err
}

func (a jobsEntitlementAdapter) SpendAllowance(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (jobcontract.Allowance, bool, bool, error) {
	al, allowed, known, err := a.engine.SpendAllowance(ctx, entOptsFromContract(opts), meterKey, amount, reason, spendRef, now)
	if errors.Is(err, entitlement.ErrAllowanceUnavailable) {
		err = jobcontract.ErrAllowanceUnavailable
	}
	return allowanceToContract(al), allowed, known, err
}

func (a jobsEntitlementAdapter) Refund(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error) {
	return a.engine.Refund(ctx, profileID, meterKey, amount, reason, refID)
}

func (a jobsEntitlementAdapter) LimitReachedBody(al jobcontract.Allowance, feature string) map[string]any {
	return entitlementkit.LimitReachedBody(a.engine, allowanceFromContract(al), feature)
}

type jobsTechSkillsAdapter struct {
	handler *techskills.Handler
}

func newJobsTechSkillsAdapter(h *techskills.Handler) jobcontract.SkillPrepProvider {
	if h == nil {
		return nil
	}
	return jobsTechSkillsAdapter{handler: h}
}

func (a jobsTechSkillsAdapter) BuildSkillPrep(ctx context.Context, req jobcontract.SkillPrepRequest) (*jobcontract.SkillPrepPlan, error) {
	plan, err := a.handler.BuildSkillPrep(ctx, techskills.SkillPrepRequest{
		Resume:         req.Resume,
		Skills:         req.Skills,
		TargetRole:     req.TargetRole,
		TargetCompany:  req.TargetCompany,
		JobDescription: req.JobDescription,
	})
	if err != nil {
		if errors.Is(err, techskills.ErrTooManyPrepSkills) {
			return nil, jobcontract.ErrTooManyPrepSkills
		}
		return nil, err
	}
	if plan == nil {
		return nil, nil
	}
	items := make([]jobcontract.ResumeSkillPrepItem, 0, len(plan.Items))
	for _, it := range plan.Items {
		pitfalls := make([]jobcontract.SkillPitfall, 0, len(it.Skill.Pitfalls))
		for _, pf := range it.Skill.Pitfalls {
			pitfalls = append(pitfalls, jobcontract.SkillPitfall{Title: pf.Title, Detail: pf.Detail})
		}
		angles := make([]jobcontract.SkillInterviewAngle, 0, len(it.Skill.InterviewAngles))
		for _, ag := range it.Skill.InterviewAngles {
			angles = append(angles, jobcontract.SkillInterviewAngle{Prompt: ag.Prompt, Notes: ag.Notes})
		}
		cheat := make([]jobcontract.SkillCheatSheetEntry, 0, len(it.Skill.CheatSheet))
		for _, cs := range it.Skill.CheatSheet {
			cheat = append(cheat, jobcontract.SkillCheatSheetEntry{Term: cs.Term, Meaning: cs.Meaning})
		}
		examples := make([]jobcontract.SkillUsageExample, 0, len(it.Skill.UsageExamples))
		for _, ex := range it.Skill.UsageExamples {
			examples = append(examples, jobcontract.SkillUsageExample{Title: ex.Title, Lang: ex.Lang, Code: ex.Code, Note: ex.Note})
		}
		reviews := make([]jobcontract.SkillReviewPoint, 0, len(it.Skill.ReviewPoints))
		for _, rp := range it.Skill.ReviewPoints {
			reviews = append(reviews, jobcontract.SkillReviewPoint{Point: rp.Point, Detail: rp.Detail})
		}
		related := make([]jobcontract.SkillRelation, 0, len(it.Skill.Related))
		for _, rel := range it.Skill.Related {
			related = append(related, jobcontract.SkillRelation{ToID: rel.ToID, Kind: rel.Kind})
		}
		evidence := make([]jobcontract.ResumeSkillEvidence, 0, len(it.Evidence))
		for _, ev := range it.Evidence {
			evidence = append(evidence, jobcontract.ResumeSkillEvidence{
				Source: ev.Source, Role: ev.Role, Company: ev.Company, ProjectName: ev.ProjectName, Snippet: ev.Snippet,
			})
		}
		questions := make([]jobcontract.SkillInterviewQuestion, 0, len(it.Questions))
		for _, q := range it.Questions {
			questions = append(questions, jobcontract.SkillInterviewQuestion{
				ID: q.ID, SkillID: q.SkillID, SkillName: q.SkillName, Kind: q.Kind, Difficulty: q.Difficulty,
				Question: q.Question, WhyAsked: q.WhyAsked, ResumeHook: q.ResumeHook,
				KeyPoints: q.KeyPoints, ModelAnswer: q.ModelAnswer,
				ConciseAnswer: q.ConciseAnswer, DeepAnswer: q.DeepAnswer,
				RedFlags: q.RedFlags, FollowUps: q.FollowUps, Roles: q.Roles, Source: q.Source,
			})
		}
		var curatedQs []jobcontract.SkillCuratedQuestion
		if len(it.Skill.InterviewQuestions) > 0 {
			curatedQs = make([]jobcontract.SkillCuratedQuestion, 0, len(it.Skill.InterviewQuestions))
			for _, q := range it.Skill.InterviewQuestions {
				curatedQs = append(curatedQs, jobcontract.SkillCuratedQuestion{
					ID: q.ID, Kind: q.Kind, Difficulty: q.Difficulty, Question: q.Question,
					WhyAsked: q.WhyAsked, KeyPoints: q.KeyPoints, ConciseAnswer: q.ConciseAnswer,
					DeepAnswer: q.DeepAnswer, RedFlags: q.RedFlags, FollowUps: q.FollowUps,
					Roles: q.Roles, Source: q.Source,
				})
			}
		}
		var resumeSignals *jobcontract.SkillResumeSignals
		if it.Skill.ResumeSignals != nil {
			levels := make([]jobcontract.SkillExpertiseLevel, 0, len(it.Skill.ResumeSignals.ExpertiseLevels))
			for _, lvl := range it.Skill.ResumeSignals.ExpertiseLevels {
				levels = append(levels, jobcontract.SkillExpertiseLevel{Level: lvl.Level, Signals: lvl.Signals})
			}
			resumeSignals = &jobcontract.SkillResumeSignals{
				CanonicalCategory:    it.Skill.ResumeSignals.CanonicalCategory,
				TypicalRoles:         it.Skill.ResumeSignals.TypicalRoles,
				ExpertiseLevels:      levels,
				StrongBulletPatterns: it.Skill.ResumeSignals.StrongBulletPatterns,
				WeakBulletFlags:      it.Skill.ResumeSignals.WeakBulletFlags,
				VerificationHints:    it.Skill.ResumeSignals.VerificationHints,
				ATSAliases:           it.Skill.ResumeSignals.ATSAliases,
			}
		}
		var scaleProfile *jobcontract.SkillScaleProfile
		if it.Skill.ScaleProfile != nil {
			scaleProfile = &jobcontract.SkillScaleProfile{
				LatencyTier:     it.Skill.ScaleProfile.LatencyTier,
				OpsComplexity:   it.Skill.ScaleProfile.OpsComplexity,
				LearningCurve:   it.Skill.ScaleProfile.LearningCurve,
				Maturity:        it.Skill.ScaleProfile.Maturity,
				BestForWorkload: it.Skill.ScaleProfile.BestForWorkload,
			}
		}
		var incidents []jobcontract.SkillIncidentPlaybook
		if len(it.Skill.IncidentPlaybooks) > 0 {
			incidents = make([]jobcontract.SkillIncidentPlaybook, 0, len(it.Skill.IncidentPlaybooks))
			for _, pb := range it.Skill.IncidentPlaybooks {
				incidents = append(incidents, jobcontract.SkillIncidentPlaybook{
					Symptom: pb.Symptom, RootCause: pb.RootCause, Mitigation: pb.Mitigation,
				})
			}
		}
		var courseLinks []jobcontract.SkillCourseBridge
		if len(it.Skill.CourseLinks) > 0 {
			courseLinks = make([]jobcontract.SkillCourseBridge, 0, len(it.Skill.CourseLinks))
			for _, cl := range it.Skill.CourseLinks {
				courseLinks = append(courseLinks, jobcontract.SkillCourseBridge{
					CourseSlug: cl.CourseSlug, Title: cl.Title, Path: cl.Path, Focus: cl.Focus,
				})
			}
		}
		items = append(items, jobcontract.ResumeSkillPrepItem{
			Skill: jobcontract.Skill{
				ID: it.Skill.ID, Name: it.Skill.Name, LexiconName: it.Skill.LexiconName, Kind: it.Skill.Kind,
				CategoryIDs: it.Skill.CategoryIDs, Aliases: it.Skill.Aliases, Summary: it.Skill.Summary,
				Description: it.Skill.Description, WhenToUse: it.Skill.WhenToUse, WhenNot: it.Skill.WhenNot,
				Pitfalls: pitfalls, InterviewAngles: angles, InterviewQuestions: curatedQs,
				ResumeSignals: resumeSignals, CheatSheet: cheat, DocsURL: it.Skill.DocsURL,
				UsageExamples: examples, ReviewPoints: reviews, ProductionChecklist: it.Skill.ProductionChecklist,
				ScaleProfile: scaleProfile, IncidentPlaybooks: incidents, CourseLinks: courseLinks,
				Related: related, Icon: it.Skill.Icon, SortOrder: it.Skill.SortOrder,
				Metadata: it.Skill.Metadata, Archived: it.Skill.Archived,
			},
			MatchedFrom:      it.MatchedFrom,
			DeclaredInSkills: it.DeclaredInSkills,
			InJobDescription: it.InJobDescription,
			ResumeCategory:   it.ResumeCategory,
			Evidence:         evidence,
			Questions:        questions,
		})
	}
	return &jobcontract.SkillPrepPlan{
		TargetRole:        plan.TargetRole,
		TargetCompany:     plan.TargetCompany,
		TotalResumeSkills: plan.TotalResumeSkills,
		MatchedCount:      plan.MatchedCount,
		UnmatchedSkills:   plan.UnmatchedSkills,
		MissingJobSkills:  plan.MissingJobSkills,
		Items:             items,
		Source:            plan.Source,
	}, nil
}
