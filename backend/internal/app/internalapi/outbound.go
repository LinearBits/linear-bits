package internalapi

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents/outboxpg"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	erphttp "github.com/LinearBits/linear-bits/shared/erpcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	jobhttp "github.com/LinearBits/linear-bits/shared/jobcontract/httpport"
	learnhttp "github.com/LinearBits/linear-bits/shared/learncontract/httpport"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

// Federation holds signed HTTP bridge clients from Core Platform to isolated services.
type Federation struct {
	Signer *serviceauth.Signer
	ERP    *erphttp.BridgeClient
	Jobs   *jobhttp.BridgeClient
	Learn  *learnhttp.BridgeClient
}

// OpenFederation builds signed HTTP bridge clients when internal URLs and secret are set.
func OpenFederation(cfg config.CoreConfig) (*Federation, error) {
	secret := strings.TrimSpace(cfg.InternalServiceJWTSecret)
	if secret == "" || !cfg.Federation.AnyRemoteConfigured() {
		return nil, nil
	}
	signer, err := serviceauth.NewSigner(secret, "linear-core", time.Minute)
	if err != nil {
		return nil, fmt.Errorf("federation signer: %w", err)
	}
	out := &Federation{Signer: signer}
	if cfg.Federation.ERPInternalURL != "" {
		c, err := erphttp.NewBridgeClient(erphttp.BridgeConfig{BaseURL: cfg.Federation.ERPInternalURL, Signer: signer})
		if err != nil {
			return nil, fmt.Errorf("erp bridge client: %w", err)
		}
		out.ERP = c
	}
	if cfg.Federation.JobsInternalURL != "" {
		c, err := jobhttp.NewBridgeClient(jobhttp.BridgeConfig{BaseURL: cfg.Federation.JobsInternalURL, Signer: signer})
		if err != nil {
			return nil, fmt.Errorf("jobs bridge client: %w", err)
		}
		out.Jobs = c
	}
	if cfg.Federation.LearnInternalURL != "" {
		c, err := learnhttp.NewBridgeClient(learnhttp.BridgeConfig{BaseURL: cfg.Federation.LearnInternalURL, Signer: signer})
		if err != nil {
			return nil, fmt.Errorf("learn bridge client: %w", err)
		}
		out.Learn = c
	}
	return out, nil
}

// OpenOutboxWebhooks configures durable webhook dispatch when federation targets exist.
func OpenOutboxWebhooks(db *database.DB, cfg config.CoreConfig, fed *Federation) *outboxpg.WebhookDispatcher {
	if fed == nil || fed.Signer == nil {
		return nil
	}
	targets := cfg.Federation.EffectiveWebhookTargets()
	if len(targets) == 0 {
		return nil
	}
	wbTargets := make([]outboxpg.WebhookTarget, 0, len(targets))
	for _, t := range targets {
		wbTargets = append(wbTargets, outboxpg.WebhookTarget{Name: t.Name, BaseURL: t.BaseURL, Audience: t.Audience})
	}
	return outboxpg.NewWebhookDispatcher(outboxpg.NewPostgresWebhookStore(db.Pool()), fed.Signer, wbTargets, outboxpg.WebhookOptions{})
}

// LogFederationSummary logs active remote federation bridges at startup.
func LogFederationSummary(ctx context.Context, cfg config.Federation) {
	if !cfg.AnyRemoteConfigured() {
		return
	}
	slog.InfoContext(ctx, "app: HTTP service federation configured",
		"learn_remote", cfg.LearnInternalURL != "",
		"erp_remote", cfg.ERPInternalURL != "",
		"jobs_remote", cfg.JobsInternalURL != "",
		"webhook_targets", len(cfg.EffectiveWebhookTargets()),
	)
}

// RemotePrivacyParticipants returns Jobs/Learn remote GDPR participants for active bridges.
func RemotePrivacyParticipants(fed *Federation, jobsMounted bool) []privacy.RemoteParticipant {
	if fed == nil {
		return nil
	}
	var out []privacy.RemoteParticipant
	if !jobsMounted && fed.Jobs != nil {
		out = append(out, httpJobsPrivacyParticipant{client: fed.Jobs})
	}
	if fed.Learn != nil {
		out = append(out, httpLearnPrivacyParticipant{client: fed.Learn})
	}
	return out
}

// ERPExportMaps fetches portable workspace summaries from remote ERP for account export.
func ERPExportMaps(ctx context.Context, client *erphttp.BridgeClient, profileID, verifiedEmail string) ([]map[string]any, error) {
	res, err := client.PrivacyExport(ctx, profileID, verifiedEmail)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, 0, len(res.Workspaces))
	for _, ws := range res.Workspaces {
		out = append(out, map[string]any{
			"tenant_id":   ws.TenantID,
			"tenant_name": ws.TenantName,
			"tenant_type": ws.TenantType,
			"role":        ws.Role,
			"launch_path": ws.LaunchPath,
		})
	}
	return out, nil
}

type httpJobsPrivacyParticipant struct{ client *jobhttp.BridgeClient }

func (p httpJobsPrivacyParticipant) Name() string { return "jobs" }
func (p httpJobsPrivacyParticipant) CheckErasure(context.Context, string, string) error {
	return nil
}
func (p httpJobsPrivacyParticipant) Erase(ctx context.Context, profileID, _ string) error {
	return p.client.PrivacyErase(ctx, profileID)
}
func (p httpJobsPrivacyParticipant) Export(ctx context.Context, profileID, _ string) (map[string]any, error) {
	return p.client.PrivacyExport(ctx, profileID)
}

type httpLearnPrivacyParticipant struct{ client *learnhttp.BridgeClient }

func (p httpLearnPrivacyParticipant) Name() string { return "learn" }
func (p httpLearnPrivacyParticipant) CheckErasure(context.Context, string, string) error {
	return nil
}
func (p httpLearnPrivacyParticipant) Erase(ctx context.Context, profileID, _ string) error {
	_, err := p.client.PrivacyErase(ctx, profileID)
	return err
}
func (p httpLearnPrivacyParticipant) Export(ctx context.Context, profileID, _ string) (map[string]any, error) {
	bundle, err := p.client.PrivacyExport(ctx, profileID)
	if err != nil {
		return nil, err
	}
	return bundle.Tables, nil
}

// PeopleERPSource implements people.ERPSource over remote HTTP.
type PeopleERPSource struct {
	Flags  featureflags.Gate
	Client *erphttp.BridgeClient
}

func (s PeopleERPSource) Available(ctx context.Context) bool {
	return s.Client != nil && (s.Flags == nil || featureflags.Enabled(ctx, s.Flags, featureflags.Erp))
}
func (s PeopleERPSource) Workspaces(ctx context.Context, verifiedEmail string) ([]people.ERPWorkspace, error) {
	rows, err := s.Client.WorkspacePresenceForEmail(ctx, verifiedEmail)
	if err != nil {
		return nil, err
	}
	out := make([]people.ERPWorkspace, 0, len(rows))
	for _, ws := range rows {
		item := people.ERPWorkspace{
			TenantID: ws.TenantID, TenantName: ws.TenantName, TenantType: ws.TenantType,
			Role: ws.Role, LaunchPath: ws.LaunchPath, Companies: make([]people.ERPCompany, 0, len(ws.Companies)),
		}
		for _, c := range ws.Companies {
			item.Companies = append(item.Companies, people.ERPCompany{ID: c.ID, Name: c.Name, Role: c.Role})
		}
		for _, r := range ws.Employees {
			item.Employees = append(item.Employees, people.ERPRecord{ID: r.ID, CompanyID: r.CompanyID, CompanyName: r.CompanyName, Name: r.Name, Status: r.Status})
		}
		for _, r := range ws.Customers {
			item.Customers = append(item.Customers, people.ERPRecord{ID: r.ID, CompanyID: r.CompanyID, CompanyName: r.CompanyName, Name: r.Name, Status: r.Status})
		}
		out = append(out, item)
	}
	return out, nil
}
func (s PeopleERPSource) AccountsForPeople(ctx context.Context, refs []people.PersonRef) (map[string][]people.ERPAccount, error) {
	in := make([]erpcontract.PersonRef, len(refs))
	for i, r := range refs {
		in[i] = erpcontract.PersonRef{ProfileID: r.ProfileID, VerifiedEmail: r.VerifiedEmail}
	}
	byProfile, err := s.Client.AccountsForPeople(ctx, in)
	if err != nil {
		return nil, err
	}
	out := make(map[string][]people.ERPAccount, len(byProfile))
	for id, accounts := range byProfile {
		list := make([]people.ERPAccount, 0, len(accounts))
		for _, a := range accounts {
			list = append(list, people.ERPAccount{
				ERPUserID: a.ERPUserID, TenantID: a.TenantID, TenantName: a.TenantName, Status: a.Status,
				LinkSource: a.LinkSource, EmployeeID: a.EmployeeID, CustomerID: a.CustomerID,
			})
		}
		out[id] = list
	}
	return out, nil
}

// PeopleJobsSource implements people.JobsSource over remote HTTP.
type PeopleJobsSource struct {
	Flags  featureflags.Gate
	Client *jobhttp.BridgeClient
}

func (s PeopleJobsSource) on(ctx context.Context) bool {
	return s.Client != nil && (s.Flags == nil || featureflags.Enabled(ctx, s.Flags, featureflags.Jobs))
}
func (s PeopleJobsSource) JobsPresence(ctx context.Context, profileID string) (people.JobsPresence, bool, error) {
	if !s.on(ctx) {
		return people.JobsPresence{}, false, nil
	}
	career, err := s.Client.CareerPresence(ctx, profileID)
	if err != nil {
		return people.JobsPresence{}, false, err
	}
	out := people.JobsPresence{
		Resumes: career.Resumes, ApplicationCount: career.ApplicationCount,
		Applications: make([]people.CandidateApplication, 0, len(career.Applications)),
		Employers:    mapMemberships(career.Memberships),
	}
	for _, a := range career.Applications {
		out.Applications = append(out.Applications, people.CandidateApplication{
			ID: a.ID, OrganizationName: a.OrganizationName, JobTitle: a.JobTitle, Stage: a.Stage, SubmittedAt: a.SubmittedAt,
		})
	}
	return out, true, nil
}
func (s PeopleJobsSource) EmployerMemberships(ctx context.Context, profileIDs []string) (map[string][]people.EmployerMembership, bool, error) {
	if !s.on(ctx) {
		return nil, false, nil
	}
	byProfile, err := s.Client.MembershipsForProfiles(ctx, profileIDs)
	if err != nil {
		return nil, false, err
	}
	out := make(map[string][]people.EmployerMembership, len(byProfile))
	for id, rows := range byProfile {
		out[id] = mapMemberships(rows)
	}
	return out, true, nil
}
func mapMemberships(in []jobcontract.MembershipSummary) []people.EmployerMembership {
	out := make([]people.EmployerMembership, 0, len(in))
	for _, m := range in {
		out = append(out, people.EmployerMembership{
			OrganizationID: m.OrganizationID, OrganizationName: m.OrganizationName, Role: m.Role, Status: m.Status, ERPLinked: m.ERPLinked,
		})
	}
	return out
}

// PeopleLearnSource implements people.LearnSource over remote HTTP.
type PeopleLearnSource struct {
	Flags  featureflags.Gate
	Client *learnhttp.BridgeClient
}

func (s PeopleLearnSource) LearnPresence(ctx context.Context, profileID string) (people.LearnPresence, bool, error) {
	if s.Client == nil || (s.Flags != nil && !featureflags.Enabled(ctx, s.Flags, featureflags.Learn)) {
		return people.LearnPresence{Courses: []people.CourseProgress{}}, false, nil
	}
	p, err := s.Client.Presence(ctx, profileID)
	if err != nil {
		return people.LearnPresence{Courses: []people.CourseProgress{}}, false, err
	}
	return people.LearnPresence{
		Enrolled: p.EnrolledCourses, Completed: p.CompletedCourses, Credentials: p.IssuedCredentials, Courses: []people.CourseProgress{},
	}, true, nil
}

// SearchJobsSource implements search.JobsSearcher over remote HTTP.
type SearchJobsSource struct {
	Flags  featureflags.Gate
	Client *jobhttp.BridgeClient
}

func (s SearchJobsSource) SearchJobs(ctx context.Context, profileID, query string, limit int) ([]search.Hit, error) {
	if s.Client == nil || (s.Flags != nil && !featureflags.Enabled(ctx, s.Flags, featureflags.Jobs)) {
		return nil, nil
	}
	rows, err := s.Client.SearchCareerEntities(ctx, profileID, query, limit)
	if err != nil {
		return nil, err
	}
	out := make([]search.Hit, 0, len(rows))
	for _, r := range rows {
		out = append(out, search.Hit{Kind: r.Kind, Category: "jobs", ID: r.ID, Title: r.Title, Subtitle: r.Subtitle, URL: r.URL, Score: r.Score})
	}
	return out, nil
}

// SearchERPSource implements search.ERPSearcher over remote HTTP.
type SearchERPSource struct {
	Flags  featureflags.Gate
	Client *erphttp.BridgeClient
}

func (s SearchERPSource) SearchERP(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]search.Hit, error) {
	if s.Client == nil || (s.Flags != nil && !featureflags.Enabled(ctx, s.Flags, featureflags.Erp)) {
		return nil, nil
	}
	rows, err := s.Client.SearchWorkspaceEntities(ctx, profileID, verifiedEmail, tenantID, query, limit)
	if err != nil {
		return nil, err
	}
	out := make([]search.Hit, 0, len(rows))
	for _, r := range rows {
		out = append(out, search.Hit{Kind: r.Kind, ID: r.ID, Title: r.Title, Subtitle: r.Subtitle, URL: r.URL, TenantID: r.TenantID, TenantName: r.TenantName, Score: r.Score})
	}
	return out, nil
}

// BillingJobsSource implements billing.JobsProgressSource over remote HTTP.
type BillingJobsSource struct {
	Client *jobhttp.BridgeClient
}

func (s BillingJobsSource) JobsProgress(ctx context.Context, profileID string) (billing.JobsProgress, error) {
	if s.Client == nil {
		return billing.JobsProgress{}, nil
	}
	val, err := s.Client.CareerValue(ctx, profileID)
	if err != nil {
		return billing.JobsProgress{}, err
	}
	return billing.JobsProgress{
		TrackedApplications: val.TrackedApplications, Interviewing: val.Interviewing, Offers: val.Offers, Resumes: val.Resumes,
	}, nil
}

// JobsMetricsAdapter adapts remote Jobs dashboard metrics into Core Admin.
type JobsMetricsAdapter struct {
	Client *jobhttp.BridgeClient
}

func (a JobsMetricsAdapter) DashboardMetrics(ctx context.Context) (jobcontract.DashboardMetrics, error) {
	return a.Client.DashboardMetrics(ctx)
}

// WrapAdminMetricsFallback wires remote Jobs metrics into Admin when Jobs is unmounted.
func WrapAdminMetricsFallback(opts []admin.HandlerOption, jobsMounted bool, fed *Federation) []admin.HandlerOption {
	if !jobsMounted && fed != nil && fed.Jobs != nil {
		opts = append(opts, admin.WithJobsMetrics(JobsMetricsAdapter{Client: fed.Jobs}))
	}
	return opts
}
