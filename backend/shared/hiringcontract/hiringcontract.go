// Package hiringcontract holds the shapes LinearBits Jobs mirrors into a
// linked ERP company. erpcontract and jobcontract alias these types, so the
// two suites share one definition and the host passes values straight through.
package hiringcontract

import "time"

// PostingMirror is a Jobs posting as the linked company's JobPosting.
type PostingMirror struct {
	TenantID  string
	CompanyID string
	// ExternalID is the Jobs posting ID.
	ExternalID     string
	Title          string
	Description    string
	Department     string
	Location       string
	EmploymentType string
	// Status is a JobPosting status: draft, active or inactive.
	Status    string
	Currency  string
	SalaryMin *int
	SalaryMax *int
	Posted    *time.Time
}

// ApplicationMirror is a Jobs applicant as the linked company's JobApplication.
type ApplicationMirror struct {
	TenantID  string
	CompanyID string
	// ExternalID is the Jobs submission ID.
	ExternalID string
	// PostingExternalID is the Jobs posting the applicant applied to.
	PostingExternalID string
	CandidateName     string
	CandidateEmail    string
	// ApplicantURL links back to the applicant in Jobs (resume_url).
	ApplicantURL string
	// Status is a JobApplication status other than hired, which only the
	// ERP's hireApplicant sets.
	Status    string
	AppliedOn time.Time
}

// ApplicationState is the mirrored application as stored in the ERP.
type ApplicationState struct {
	ApplicationID string `json:"applicationId"`
	Status        string `json:"status"`
	Created       bool   `json:"created"`
}
