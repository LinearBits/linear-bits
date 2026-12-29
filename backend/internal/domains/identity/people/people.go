// Package people answers "who is this person across LinearBits": one account's
// presence in Learn, Jobs and the embedded ERP, for the member themselves
// (GET /api/people/me) and for staff (the admin People directory).
//
// It owns no tables. Each product reports through a port the app wires
// (LearnSource, JobsSource, ERPSource), so this package imports no other
// domain; the directory reads identity.users and asks the ports about a
// whole page of people at once.
package people

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

// CourseProgress is one course a member enrolled in.
type CourseProgress struct {
	CourseID    string     `json:"courseId"`
	Progress    float64    `json:"progress"`
	EnrolledAt  time.Time  `json:"enrolledAt"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
}

// LearnPresence is a member's footprint in Learn.
type LearnPresence struct {
	Enrolled    int              `json:"enrolled"`
	Completed   int              `json:"completed"`
	Courses     []CourseProgress `json:"courses"`
	Credentials int              `json:"credentials"`
}

// CandidateApplication is one first-party application a member sent.
type CandidateApplication struct {
	ID               string    `json:"id"`
	OrganizationName string    `json:"organizationName"`
	JobTitle         string    `json:"jobTitle"`
	Stage            string    `json:"stage"`
	SubmittedAt      time.Time `json:"submittedAt"`
}

// EmployerMembership is a member's place on an employer's hiring team.
type EmployerMembership struct {
	OrganizationID   string `json:"organizationId"`
	OrganizationName string `json:"organizationName"`
	Role             string `json:"role"`
	Status           string `json:"status"`
	ERPLinked        bool   `json:"erpLinked"`
}

// JobsPresence is a member's footprint in Jobs.
type JobsPresence struct {
	Resumes          int                    `json:"resumes"`
	ApplicationCount int                    `json:"applicationCount"`
	Applications     []CandidateApplication `json:"applications"`
	Employers        []EmployerMembership   `json:"employers"`
}

// ERPCompany is a company of a workspace the member can open.
type ERPCompany struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Role string `json:"role,omitempty"`
}

// ERPRecord is an employee or customer record a member's account is linked to.
type ERPRecord struct {
	ID          string `json:"id"`
	CompanyID   string `json:"companyId"`
	CompanyName string `json:"companyName,omitempty"`
	Name        string `json:"name"`
	Status      string `json:"status,omitempty"`
}

// ERPWorkspace is a workspace the member can open, with their role, the
// companies they can open and their linked employee and customer records.
type ERPWorkspace struct {
	TenantID   string       `json:"tenantId"`
	TenantName string       `json:"tenantName"`
	TenantType string       `json:"tenantType,omitempty"`
	Role       string       `json:"role"`
	LaunchPath string       `json:"launchPath,omitempty"`
	Companies  []ERPCompany `json:"companies"`
	Employees  []ERPRecord  `json:"employees"`
	Customers  []ERPRecord  `json:"customers"`
}

// ERPPresence is a member's footprint in the ERP. Available is false where
// the ERP is not served (or is off), and then nothing else is said.
type ERPPresence struct {
	Available            bool           `json:"available"`
	EmailVerified        bool           `json:"emailVerified"`
	SyncedCertifications int            `json:"syncedCertifications,omitempty"`
	Workspaces           []ERPWorkspace `json:"workspaces"`
}

// Presence is one account across Learn, Jobs and the ERP. Learn or Jobs is
// null where that product is off.
type Presence struct {
	ProfileID        string         `json:"profileId"`
	PersonalTenantID string         `json:"personalTenantId,omitempty"`
	Learn            *LearnPresence `json:"learn"`
	Jobs             *JobsPresence  `json:"jobs"`
	ERP              ERPPresence    `json:"erp"`
}

// PersonRef names an account to the ERP: its profile, and its email only when
// verified.
type PersonRef struct {
	ProfileID     string
	VerifiedEmail string
}

// ERPAccount is an ERP account that belongs to a LinearBits account.
type ERPAccount struct {
	ERPUserID  string `json:"erpUserId"`
	TenantID   string `json:"tenantId"`
	TenantName string `json:"tenantName"`
	Status     string `json:"status"`
	LinkSource string `json:"linkSource"`
	EmployeeID string `json:"employeeId,omitempty"`
	CustomerID string `json:"customerId,omitempty"`
}

// LearnSource reports a member's Learn footprint; ok is false while Learn is
// off.
type LearnSource interface {
	LearnPresence(ctx context.Context, profileID string) (presence LearnPresence, ok bool, err error)
}

// JobsSource reports Jobs footprints; ok is false while Jobs is off.
type JobsSource interface {
	JobsPresence(ctx context.Context, profileID string) (presence JobsPresence, ok bool, err error)
	EmployerMemberships(ctx context.Context, profileIDs []string) (memberships map[string][]EmployerMembership, ok bool, err error)
}

// ERPSource reports ERP footprints; Available is false where the ERP is not
// served or is off.
type ERPSource interface {
	Available(ctx context.Context) bool
	Workspaces(ctx context.Context, verifiedEmail string) ([]ERPWorkspace, error)
	AccountsForPeople(ctx context.Context, refs []PersonRef) (map[string][]ERPAccount, error)
}

// impersonation is the slice of the session authenticator that tells an
// impersonated ("view as") session apart.
type impersonation interface {
	IsImpersonating(ctx context.Context) bool
}

// Handler serves the People routes.
type Handler struct {
	store Store
	auth  identitykit.Authenticator
	learn LearnSource
	jobs  JobsSource
	erp   ERPSource
}

// HandlerOption configures optional Handler dependencies at construction time.
type HandlerOption func(*Handler)

// WithSources wires the products People reports on.
func WithSources(learn LearnSource, jobs JobsSource, erp ERPSource) HandlerOption {
	return func(h *Handler) {
		h.learn, h.jobs, h.erp = learn, jobs, erp
	}
}

// WithStore overrides the backing directory store (for unit tests).
func WithStore(store Store) HandlerOption {
	return func(h *Handler) {
		h.store = store
	}
}

// WithProfileDirectory wires the identity.users directory port owned by
// domains/identity/profile.
func WithProfileDirectory(port ProfileDirectoryPort) HandlerOption {
	return func(h *Handler) {
		if ps, ok := h.store.(*pgStore); ok {
			ps.profiles = port
		}
	}
}

// NewHandler builds the People handler. Missing sources report their product as off.
func NewHandler(db *database.DB, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{store: newPgStore(db, nil), auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// Register mounts the member route and the staff directory.
func (h *Handler) Register(mux httproute.Router) {
	if h == nil || mux == nil {
		return
	}
	httproute.With(mux, httproute.Access(httproute.User)).HandleFunc("GET /api/people/me", h.handleMe)
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	admin.HandleFunc("GET /api/admin/people", h.handleList)
	admin.HandleFunc("GET /api/admin/people/{profileId}", h.handleDetail)
}

func (h *Handler) impersonating(ctx context.Context) bool {
	if imp, ok := h.auth.(impersonation); ok {
		return imp.IsImpersonating(ctx)
	}
	return false
}

func verifiedEmailOf(p *identitykit.Profile) string {
	if p == nil || p.EmailVerifiedAt == nil {
		return ""
	}
	return p.Email
}
