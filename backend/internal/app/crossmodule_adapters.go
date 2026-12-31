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
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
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

// peopleJobsSource reports Jobs footprints from the Jobs hub.
type peopleJobsSource struct {
	flags featureflags.Gate
	hub   *jobsBridge
}

func (s peopleJobsSource) on(ctx context.Context) bool {
	return s.hub != nil && s.hub.Mounted() && featureflags.Enabled(ctx, s.flags, featureflags.Jobs)
}

func (s peopleJobsSource) JobsPresence(ctx context.Context, profileID string) (people.JobsPresence, bool, error) {
	if !s.on(ctx) {
		return people.JobsPresence{}, false, nil
	}
	career, err := s.hub.CareerPresence(ctx, profileID)
	if err != nil {
		return people.JobsPresence{}, false, err
	}
	out := people.JobsPresence{
		Resumes:          career.Resumes,
		ApplicationCount: career.ApplicationCount,
		Applications:     make([]people.CandidateApplication, 0, len(career.Applications)),
		Employers:        employerMemberships(career.Memberships),
	}
	for _, a := range career.Applications {
		out.Applications = append(out.Applications, people.CandidateApplication{
			ID:               a.ID,
			OrganizationName: a.OrganizationName,
			JobTitle:         a.JobTitle,
			Stage:            a.Stage,
			SubmittedAt:      a.SubmittedAt,
		})
	}
	return out, true, nil
}

func (s peopleJobsSource) EmployerMemberships(ctx context.Context, profileIDs []string) (map[string][]people.EmployerMembership, bool, error) {
	if !s.on(ctx) {
		return nil, false, nil
	}
	byProfile, err := s.hub.MembershipsForProfiles(ctx, profileIDs)
	if err != nil {
		return nil, false, err
	}
	out := make(map[string][]people.EmployerMembership, len(byProfile))
	for id, memberships := range byProfile {
		out[id] = employerMemberships(memberships)
	}
	return out, true, nil
}

func employerMemberships(in []jobcontract.MembershipSummary) []people.EmployerMembership {
	out := make([]people.EmployerMembership, 0, len(in))
	for _, m := range in {
		out = append(out, people.EmployerMembership{
			OrganizationID:   m.OrganizationID,
			OrganizationName: m.OrganizationName,
			Role:             m.Role,
			Status:           m.Status,
			ERPLinked:        m.ERPLinked,
		})
	}
	return out
}

// peopleERPSource reports ERP footprints from the ERP bridge.
type peopleERPSource struct{ bridge *erpbridge.Handler }

func (s peopleERPSource) Available(ctx context.Context) bool {
	return s.bridge != nil && s.bridge.Available(ctx)
}

func (s peopleERPSource) Workspaces(ctx context.Context, verifiedEmail string) ([]people.ERPWorkspace, error) {
	workspaces, err := s.bridge.WorkspacePresence(ctx, verifiedEmail)
	if err != nil {
		return nil, err
	}
	out := make([]people.ERPWorkspace, 0, len(workspaces))
	for _, ws := range workspaces {
		item := people.ERPWorkspace{
			TenantID:   ws.TenantID,
			TenantName: ws.TenantName,
			TenantType: ws.TenantType,
			Role:       ws.Role,
			LaunchPath: ws.LaunchPath,
			Companies:  make([]people.ERPCompany, 0, len(ws.Companies)),
			Employees:  erpRecords(ws.Employees),
			Customers:  erpRecords(ws.Customers),
		}
		for _, c := range ws.Companies {
			item.Companies = append(item.Companies, people.ERPCompany{ID: c.ID, Name: c.Name, Role: c.Role})
		}
		out = append(out, item)
	}
	return out, nil
}

func (s peopleERPSource) SyncedCertificationCount(ctx context.Context, profileID string) (int, error) {
	if s.bridge == nil || !s.bridge.Available(ctx) {
		return 0, nil
	}
	rows, err := s.bridge.ListEmployeeCertificationsForProfile(ctx, profileID)
	if err != nil {
		return 0, err
	}
	count := 0
	for _, r := range rows {
		if r.Status == "active" {
			count++
		}
	}
	return count, nil
}

func erpRecords(in []erp.MemberRecord) []people.ERPRecord {
	out := make([]people.ERPRecord, 0, len(in))
	for _, r := range in {
		out = append(out, people.ERPRecord{
			ID: r.ID, CompanyID: r.CompanyID, CompanyName: r.CompanyName, Name: r.Name, Status: r.Status,
		})
	}
	return out
}

func (s peopleERPSource) AccountsForPeople(ctx context.Context, refs []people.PersonRef) (map[string][]people.ERPAccount, error) {
	in := make([]erp.PersonRef, len(refs))
	for i, ref := range refs {
		in[i] = erp.PersonRef{ProfileID: ref.ProfileID, VerifiedEmail: ref.VerifiedEmail}
	}
	byProfile, err := s.bridge.AccountsForPeople(ctx, in)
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

// jobsERPHiring is the ERP bridge as Jobs hiring uses it
// (employer.ERPHiring).
type jobsERPHiring struct{ bridge *erpbridge.Handler }

func (j jobsERPHiring) Available(ctx context.Context) bool {
	return j.bridge != nil && j.bridge.Available(ctx)
}

func (j jobsERPHiring) AdministeredCompanies(ctx context.Context, verifiedEmail string) ([]jobcontract.ERPCompanyChoice, error) {
	companies, err := j.bridge.AdministeredCompanies(ctx, verifiedEmail)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.ERPCompanyChoice, 0, len(companies))
	for _, c := range companies {
		out = append(out, jobcontract.ERPCompanyChoice{
			TenantID: c.TenantID, TenantName: c.TenantName, CompanyID: c.CompanyID, CompanyName: c.CompanyName,
			Role: c.Role, RecruitmentEnabled: c.RecruitmentEnabled,
		})
	}
	return out, nil
}

func (j jobsERPHiring) UpsertPosting(ctx context.Context, p jobcontract.ERPPostingMirror) error {
	_, err := j.bridge.UpsertJobsPosting(ctx, p)
	return err
}

func (j jobsERPHiring) UpsertApplication(ctx context.Context, a jobcontract.ERPApplicationMirror) (jobcontract.ERPApplicationState, error) {
	res, err := j.bridge.UpsertJobsApplication(ctx, a)
	if err != nil || res == nil {
		return jobcontract.ERPApplicationState{}, err
	}
	return *res, nil
}

func (j jobsERPHiring) HiredApplications(ctx context.Context, tenantID string, submissionIDs []string) ([]string, error) {
	return j.bridge.HiredJobsApplications(ctx, tenantID, submissionIDs)
}

func (j jobsERPHiring) ApplicationForEvent(ctx context.Context, tenantID, entityID string) (string, bool, error) {
	return j.bridge.JobsApplicationForEvent(ctx, tenantID, entityID)
}

func (j jobsERPHiring) HiredApplicationsForCompany(ctx context.Context, tenantID, companyID string, submissionIDs []string) ([]string, error) {
	return j.bridge.HiredJobsApplicationsForCompany(ctx, tenantID, companyID, submissionIDs)
}

func (j jobsERPHiring) CompanyApplicationForEvent(ctx context.Context, tenantID, entityID string) (string, string, bool, error) {
	return j.bridge.JobsApplicationCompanyForEvent(ctx, tenantID, entityID)
}

type searchJobsSource struct {
	flags featureflags.Gate
	hub   *jobsBridge
}

func (s searchJobsSource) SearchJobs(ctx context.Context, profileID, query string, limit int) ([]search.Hit, error) {
	if s.hub == nil || !s.hub.Mounted() || !featureflags.Enabled(ctx, s.flags, featureflags.Jobs) {
		return nil, nil
	}
	rows, err := s.hub.SearchCareerEntities(ctx, profileID, query, limit)
	if err != nil {
		return nil, err
	}
	out := make([]search.Hit, 0, len(rows))
	for _, r := range rows {
		out = append(out, search.Hit{
			Kind:     r.Kind,
			Category: "jobs",
			ID:       r.ID,
			Title:    r.Title,
			Subtitle: r.Subtitle,
			URL:      r.URL,
			Score:    r.Score,
		})
	}
	return out, nil
}

type searchERPSource struct {
	bridge *erpbridge.Handler
}

func (s searchERPSource) SearchERP(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]search.Hit, error) {
	if s.bridge == nil || !s.bridge.Available(ctx) {
		return nil, nil
	}
	rows, err := s.bridge.SearchWorkspaceEntities(ctx, profileID, verifiedEmail, tenantID, query, limit)
	if err != nil {
		return nil, err
	}
	out := make([]search.Hit, 0, len(rows))
	for _, r := range rows {
		out = append(out, search.Hit{
			Kind:       r.Kind,
			ID:         r.ID,
			Title:      r.Title,
			Subtitle:   r.Subtitle,
			URL:        r.URL,
			TenantID:   r.TenantID,
			TenantName: r.TenantName,
			Score:      r.Score,
		})
	}
	return out, nil
}

type searchPeopleSource struct {
	people *people.Handler
}

func (s searchPeopleSource) SearchPeople(ctx context.Context, query string, limit int) ([]search.Hit, error) {
	if s.people == nil {
		return nil, nil
	}
	rows, err := s.people.SearchProfiles(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	out := make([]search.Hit, 0, len(rows))
	for _, r := range rows {
		title := r.DisplayName
		if title == "" {
			title = r.Email
		}
		out = append(out, search.Hit{
			Kind:     "person",
			Category: "people",
			ID:       r.ProfileID,
			Title:    title,
			Subtitle: r.Email,
			URL:      "/admin/people/" + r.ProfileID,
			Score:    0.65,
		})
	}
	return out, nil
}

// wireCrossModule connects People, Global Search, and Jobs hiring to the
// products they span: the People sources, unified search ports across
// Jobs/ERP/People, the ERP mirror behind Jobs employer links, and the ERP
// hire events that bring a hire back to Jobs.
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
	var erpSource people.ERPSource
	if erpHandler != nil && erpHandler.Mounted() {
		erpSource = peopleERPSource{bridge: erpHandler}
	} else if fed != nil && fed.ERP != nil {
		erpSource = internalapi.PeopleERPSource{Flags: flags, Client: fed.ERP}
	} else if erpHandler != nil {
		erpSource = peopleERPSource{bridge: erpHandler}
	}
	var jobsSource people.JobsSource
	if jobsHub != nil && jobsHub.Mounted() {
		jobsSource = peopleJobsSource{flags: flags, hub: jobsHub}
	} else if fed != nil && fed.Jobs != nil {
		jobsSource = internalapi.PeopleJobsSource{Flags: flags, Client: fed.Jobs}
	} else if jobsHub != nil {
		jobsSource = peopleJobsSource{flags: flags, hub: jobsHub}
	}
	peopleHandler := people.NewHandler(
		db,
		peopleAuth,
		people.WithProfileDirectory(NewPeopleDirectory(db)),
		people.WithSources(
			learnSource,
			jobsSource,
			erpSource,
		),
	)
	var sJobs search.JobsSearcher
	if jobsHub != nil && jobsHub.Mounted() {
		sJobs = searchJobsSource{flags: flags, hub: jobsHub}
	} else if fed != nil && fed.Jobs != nil {
		sJobs = internalapi.SearchJobsSource{Flags: flags, Client: fed.Jobs}
	} else if jobsHub != nil {
		sJobs = searchJobsSource{flags: flags, hub: jobsHub}
	}
	var sERP search.ERPSearcher
	if erpHandler != nil && erpHandler.Mounted() {
		sERP = searchERPSource{bridge: erpHandler}
	} else if fed != nil && fed.ERP != nil {
		sERP = internalapi.SearchERPSource{Flags: flags, Client: fed.ERP}
	} else if erpHandler != nil {
		sERP = searchERPSource{bridge: erpHandler}
	}
	var sPeople search.PeopleSearcher
	if peopleHandler != nil {
		sPeople = searchPeopleSource{people: peopleHandler}
	}
	var searchHandler *search.Handler
	if searchRepo != nil {
		searchHandler = search.NewHandler(searchRepo, searchAuth, search.WithCrossModuleSources(sJobs, sERP, sPeople))
	}
	if jobsHub == nil || erpHandler == nil {
		return peopleHandler, searchHandler
	}
	if events != nil {
		domainevents.Subscribe(events, domainevents.ERPDomainEvent, "jobs_erp_hiring",
			func(ctx context.Context, e domainevents.Event[domainevents.ERPDomainEventPayload]) {
				jobsHub.HandleERPEvent(ctx, e.Payload.EventType, e.Payload.TenantID, e.Payload.EntityID)
			})
	}
	return peopleHandler, searchHandler
}
