// Package erpcontract defines the open-source Go contract between Linear Pad
// (the open-source host backend) and an optional in-process ERP runtime plugin
// (such as Linear ERP).
//
// Host packages under backend/internal/ import only erpcontract so the open-
// source Pad server compiles, tests, and boots cleanly with or without an ERP
// implementation linked into the binary. An ERP implementation injects itself
// by calling RegisterProvider (for example from a build-tagged init file).
package erpcontract

import (
	"context"
	"errors"
	"io/fs"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/hiringcontract"
)

// ErrNotCompiled reports that no ERP runtime provider was linked into this binary.
var ErrNotCompiled = errors.New("erp runtime not compiled into this binary")

// MigrationsLedger is the shared migration ledger table name recorded in
// RuntimeStatus.MigrationsTable.
const MigrationsLedger = "schema_migrations"

// ClientError carries a safe HTTP 4xx status and sanitized client message
// translated from an ERP implementation's internal error without leaking
// wrapped SQL or infrastructure errors across the package boundary.
type ClientError struct {
	Status  int
	Message string
}

func (e *ClientError) Error() string { return e.Message }

// ErrWorkspaceAccessDenied indicates the Pad user has no active membership in
// the requested ERP tenant or is not permitted to launch it.
var ErrWorkspaceAccessDenied = errors.New("erp workspace access denied")

// ErrWorkspaceNotFound indicates the requested ERP tenant does not exist or is inactive.
var ErrWorkspaceNotFound = errors.New("erp workspace not found")

// Options configures an embedded ERP runtime inside Linear Pad.
type Options struct {
	AppEnv           string
	HTTPPort         string
	DatabaseURL      string
	OwnerDatabaseURL string
	// Migrations is the host's embedded migration tree (Linear Pad's
	// backend/db/migrations). /startupz and Status report the files of it that
	// public.schema_migrations does not record.
	Migrations fs.FS
	// ReconcileSuites brings the suite layout in line before the runtime
	// starts, as OwnerDatabaseURL (or DatabaseURL). The host sets it when it
	// has just migrated the database.
	ReconcileSuites    bool
	AllowedOrigins     []string
	APIDocsEnabled     bool
	SharedDBPool       *pgxpool.Pool
	PadSessionResolver PadSessionResolver
	// SignInMethods lists the ways LinearBits lets somebody sign in right now
	// (the SignIn names), which a workspace can choose between. Nil offers all.
	SignInMethods      func() []string
	ExternalMailSender func(ctx context.Context, to, subject, htmlBody string) error
	// ExternalMailMessageSender sends a full message (sender name, reply-to,
	// text body, attachments, idempotency key) and returns the provider's id.
	// Nil when the host's mail transport cannot carry those fields.
	ExternalMailMessageSender func(ctx context.Context, message MailMessage) (string, error)
	DomainEventHook           func(ctx context.Context, eventType, tenantID, companyID, entityID string)
	// ReportError and ReportPanic send the runtime's internal errors and
	// recovered panics to the host's error reporter. The text and tags they get
	// are already redacted. Nil leaves them in the log only.
	ReportError func(err error, tags map[string]string)
	ReportPanic func(value any, tags map[string]string)
	// AppURL is LinearBits' public app address (APP_URL). ERP is served under
	// <AppURL>/erp on that one origin, and the links ERP mails out open there
	// instead of on per-workspace subdomains the unified host does not serve.
	AppURL string
}

// MailMessage is a full message the ERP runtime hands to the host's mail
// service. The host decides the sending address; FromName is shown before it.
type MailMessage struct {
	To       string
	FromName string
	ReplyTo  string
	Subject  string
	HTML     string
	Text     string
	// IdempotencyKey names the delivery: the provider folds a repeated call
	// with the same key into the first.
	IdempotencyKey string
	Attachments    []MailAttachment
}

// MailAttachment is a file sent with a MailMessage.
type MailAttachment struct {
	Filename    string
	ContentType string
	Content     []byte
}

// DomainModuleInfo describes one registered ERP domain module for Linear Pad's
// unified Admin → Platform → Extensions & ERP Control Plane views.
type DomainModuleInfo struct {
	ID               string   `json:"id"`
	Suite            string   `json:"suite,omitempty"`
	Title            string   `json:"title"`
	Description      string   `json:"description,omitempty"`
	Version          string   `json:"version,omitempty"`
	Core             bool     `json:"core"`
	EnabledByDefault bool     `json:"enabledByDefault"`
	CatalogStatus    string   `json:"catalogStatus,omitempty"`
	DependsOn        []string `json:"dependsOn,omitempty"`
	Routes           []string `json:"routes,omitempty"`
	PublicRoutes     []string `json:"publicRoutes,omitempty"`
	EntityCount      int      `json:"entityCount"`
	FunctionCount    int      `json:"functionCount"`
}

// RuntimeStatus summarizes live ERP subsystem diagnostics for /readyz?detail=1
// and Linear Pad's Admin control plane.
type RuntimeStatus struct {
	Mounted           bool               `json:"mounted"`
	DatabaseMode      string             `json:"databaseMode"`
	MigrationsTable   string             `json:"migrationsTable"`
	PendingMigrations []string           `json:"pendingMigrations"`
	RedisConnected    bool               `json:"redisConnected"`
	Healthy           bool               `json:"healthy"`
	HealthError       string             `json:"healthError,omitempty"`
	TenantCount       int64              `json:"tenantCount"`
	ModuleCount       int                `json:"moduleCount"`
	CoreModuleCount   int                `json:"coreModuleCount"`
	JobStatuses       map[string]string  `json:"jobStatuses"`
	Modules           []DomainModuleInfo `json:"modules"`
}

// PadIdentity describes the signed-in LinearBits member on a request.
type PadIdentity struct {
	ProfileID            string `json:"profile_id"`
	Email                string `json:"email"`
	DisplayName          string `json:"display_name"`
	IsPlatformOwner      bool   `json:"is_platform_owner"`
	CanViewERPPlatform   bool   `json:"can_view_erp_platform"`
	CanManageERPPlatform bool   `json:"can_manage_erp_platform"`
	EmailVerified        bool   `json:"email_verified"`
	IsAnonymous          bool   `json:"is_anonymous"`
	IsSuspended          bool   `json:"is_suspended"`
	IsImpersonating      bool   `json:"is_impersonating"`
	// SignedInAt is when the LinearBits session was issued by a sign-in;
	// zero when unknown. It bounds a platform operator's time inside a
	// tenant: signing in again starts a new window.
	SignedInAt time.Time `json:"signed_in_at"`
	// SignInMethod is how they signed in to LinearBits (one of the SignIn
	// names); empty when unknown.
	SignInMethod string `json:"sign_in_method"`
}

// HasPlatformAccess reports whether this signed-in identity can access ERP
// platform-operator screens (either as the Platform Owner or via a delegated
// erp-platform Admin Access grant).
func (id *PadIdentity) HasPlatformAccess() bool {
	return id != nil && !id.IsAnonymous && !id.IsSuspended && !id.IsImpersonating &&
		(id.IsPlatformOwner || id.CanManageERPPlatform || id.CanViewERPPlatform)
}

// HasPlatformManageAccess reports whether this identity may perform mutating
// platform-operator actions (Platform Owner or erp-platform manage grant).
func (id *PadIdentity) HasPlatformManageAccess() bool {
	return id != nil && !id.IsAnonymous && !id.IsSuspended && !id.IsImpersonating &&
		(id.IsPlatformOwner || id.CanManageERPPlatform)
}

// PadSessionResolver reads the LinearBits session on a request. A nil
// identity or http.StatusUnauthorized means no session; http.StatusForbidden
// with a message means the session exists but is refused.
type PadSessionResolver func(ctx context.Context, r *http.Request) (*PadIdentity, int, string)

// AccessError says why this member may not open ERP workspaces, or is nil
// when they may. It is the one rule for every way into ERP: the ERP API
// and LinearBits' workspace routes.
func (id *PadIdentity) AccessError() *ClientError {
	switch {
	case id == nil || id.IsAnonymous:
		return &ClientError{Status: http.StatusUnauthorized, Message: "sign in to LinearBits to open ERP workspaces"}
	case id.IsSuspended:
		return &ClientError{Status: http.StatusForbidden, Message: "account suspended"}
	case id.IsImpersonating:
		return &ClientError{Status: http.StatusForbidden, Message: "ERP workspaces are unavailable while impersonating"}
	case strings.ToLower(strings.TrimSpace(id.Email)) == "":
		return &ClientError{Status: http.StatusForbidden, Message: "an email address is required to open ERP workspaces"}
	case !id.EmailVerified && !id.HasPlatformAccess():
		return &ClientError{Status: http.StatusForbidden, Message: "verify your email address before opening ERP workspaces"}
	}
	return nil
}

// CompanySummary describes one ERP company inside a tenant workspace.
type CompanySummary struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Code     string `json:"code,omitempty"`
	Host     string `json:"host,omitempty"`
	Currency string `json:"currency,omitempty"`
	Role     string `json:"role,omitempty"`
}

// WorkspaceHostInfo describes the workspace (and optional company) resolved
// from a request hostname (wildcard subdomain <slug>.<baseDomain> or
// <slug>.localhost). Safe for unauthenticated callers so POS terminals and
// login pages know their tenant and company.
type WorkspaceHostInfo struct {
	Matched     bool   `json:"matched"`
	TenantID    string `json:"tenantId,omitempty"`
	Host        string `json:"host,omitempty"`
	TenantName  string `json:"tenantName,omitempty"`
	CompanyID   string `json:"companyId,omitempty"`
	CompanyName string `json:"companyName,omitempty"`
	BaseDomain  string `json:"baseDomain,omitempty"`
}

// WorkspaceCreationQuota reports how many workspaces a LinearBits member owns
// against their account cap. Limit == 0 with Unlimited == true means no cap
// (Platform Owner).
type WorkspaceCreationQuota struct {
	Owned      int    `json:"owned"`
	Limit      int    `json:"limit"`
	CanCreate  bool   `json:"canCreate"`
	Unlimited  bool   `json:"unlimited,omitempty"`
	BaseDomain string `json:"baseDomain,omitempty"`
}

// WorkspaceSummary describes an ERP tenant workspace accessible to a Linear Pad user.
type WorkspaceSummary struct {
	TenantID         string           `json:"tenantId"`
	TenantName       string           `json:"tenantName"`
	TenantCode       string           `json:"tenantCode,omitempty"`
	TenantType       string           `json:"tenantType,omitempty"`
	Host             string           `json:"host,omitempty"`
	Industry         string           `json:"industry,omitempty"`
	SubscriptionPlan string           `json:"subscriptionPlan,omitempty"`
	ERPUserID        string           `json:"erpUserId"`
	Email            string           `json:"email"`
	Role             string           `json:"role"`
	DefaultCompanyID string           `json:"defaultCompanyId,omitempty"`
	Companies        []CompanySummary `json:"companies"`
	EnabledModules   []string         `json:"enabledModules"`
	ProfileLinked    bool             `json:"profileLinked,omitempty"`
	LaunchPath       string           `json:"launchPath"`
}

// TenantOverview summarizes a tenant for Linear Pad's Platform Owner ERP control plane.
type TenantOverview struct {
	TenantID         string    `json:"tenantId"`
	Name             string    `json:"name"`
	Code             string    `json:"code,omitempty"`
	TenantType       string    `json:"tenantType,omitempty"`
	OwnerProfileID   string    `json:"ownerProfileId,omitempty"`
	Host             string    `json:"host,omitempty"`
	Industry         string    `json:"industry,omitempty"`
	SubscriptionPlan string    `json:"subscriptionPlan,omitempty"`
	IsActive         bool      `json:"isActive"`
	CompanyCount     int       `json:"companyCount"`
	UserCount        int       `json:"userCount"`
	EnabledModules   int       `json:"enabledModules"`
	CreatedAt        time.Time `json:"createdAt"`
}

// ProvisionWorkspaceRequest creates a brand-new ERP tenant + company for a
// verified Linear Pad user via ERP's native ProvisionTenant workflow.
type ProvisionWorkspaceRequest struct {
	ProfileID        string   `json:"-"`
	Email            string   `json:"-"`
	DisplayName      string   `json:"-"`
	IsPlatformOwner  bool     `json:"-"`
	StoreName        string   `json:"storeName"`
	Host             string   `json:"host"`
	Currency         string   `json:"currency"`
	Timezone         string   `json:"timezone"`
	Industry         string   `json:"industry"`
	Country          string   `json:"country"`
	Phone            string   `json:"phone"`
	SalesTaxRate     *float64 `json:"salesTaxRate"`
	PricesIncludeTax *bool    `json:"pricesIncludeTax"`
	OwnerPOSPIN      string   `json:"ownerPosPin"`
	EnabledModules   []string `json:"enabledModules,omitempty"`
}

// ProvisionWorkspaceResult describes the newly provisioned ERP workspace.
type ProvisionWorkspaceResult struct {
	ERPUserID string `json:"erpUserId"`
	TenantID  string `json:"tenantId"`
	CompanyID string `json:"companyId"`
	Host      string `json:"host"`
	StoreName string `json:"storeName"`
	Status    string `json:"status"`
}

// ErrInvitationNotFound covers an invitation that does not exist, is not
// pending, has expired, or was sent to another address: the caller learns
// nothing about which.
var ErrInvitationNotFound = errors.New("erp invitation not found")

// States an emailed invitation link can be in for the member who opened it.
const (
	InvitationStatusPending  = "pending"
	InvitationStatusAccepted = "accepted"
	InvitationStatusExpired  = "expired"
)

var (
	// ErrInvitationExpired is a pending invitation whose link ran out.
	ErrInvitationExpired = errors.New("erp invitation expired")
	// ErrInvitationAccepted is an invitation that was already accepted.
	ErrInvitationAccepted = errors.New("erp invitation already accepted")
	// ErrInvitationEmailMismatch is an invitation sent to an address other
	// than the member's verified LinearBits email.
	ErrInvitationEmailMismatch = errors.New("erp invitation sent to another email")
)

// WorkspaceInvitation is a pending company invitation addressed to a verified
// Linear Pad email: a workspace the member can join from Pad.
type WorkspaceInvitation struct {
	InvitationID string    `json:"invitationId"`
	TenantID     string    `json:"tenantId"`
	TenantName   string    `json:"tenantName"`
	Host         string    `json:"host,omitempty"`
	CompanyID    string    `json:"companyId"`
	CompanyName  string    `json:"companyName"`
	Role         string    `json:"role"`
	InvitedBy    string    `json:"invitedBy,omitempty"`
	ExpiresAt    time.Time `json:"expiresAt"`
}

// AcceptInvitationRequest accepts one invitation for a Pad member whose email
// Pad has verified. That verification stands in for the ERP password the
// public accept page asks for: bridge accounts never have one.
type AcceptInvitationRequest struct {
	ProfileID    string
	Email        string
	DisplayName  string
	InvitationID string
}

// AcceptInvitationResult names the workspace the member can now open.
type AcceptInvitationResult struct {
	ERPUserID string `json:"erpUserId"`
	TenantID  string `json:"tenantId"`
	CompanyID string `json:"companyId"`
}

// TokenInvitation is the invitation an emailed link carries, as the
// LinearBits member who opened the link sees it.
type TokenInvitation struct {
	InvitationID string    `json:"-"`
	TenantID     string    `json:"tenantId"`
	TenantName   string    `json:"tenantName"`
	CompanyID    string    `json:"companyId"`
	CompanyName  string    `json:"companyName"`
	InvitedEmail string    `json:"invitedEmail"`
	Role         string    `json:"role"`
	Status       string    `json:"status"`
	EmailMatches bool      `json:"emailMatches"`
	ExpiresAt    time.Time `json:"expiresAt"`
}

// AcceptError reports why this token invitation cannot be accepted, or nil if
// it is pending and matches the signed-in member's verified email.
func (inv *TokenInvitation) AcceptError() error {
	switch {
	case inv.Status == InvitationStatusAccepted:
		return ErrInvitationAccepted
	case inv.Status == InvitationStatusExpired:
		return ErrInvitationExpired
	case !inv.EmailMatches:
		return ErrInvitationEmailMismatch
	}
	return nil
}

// AcceptInvitationByTokenRequest accepts the invitation an emailed link
// carries for the LinearBits member whose verified email it was sent to.
type AcceptInvitationByTokenRequest struct {
	ProfileID   string
	Email       string
	DisplayName string
	Token       string
}

// LearnCourseCodePrefix marks a training course imported from Linear Learn:
// its course_code is LEARN:<Learn course id>.
const LearnCourseCodePrefix = "LEARN:"

// LearnCourseCode is the training course code of a Linear Learn course.
func LearnCourseCode(learnCourseID string) string {
	return LearnCourseCodePrefix + strings.TrimSpace(learnCourseID)
}

// LearnCourseProgress is a member's progress in one Linear Learn course:
// when they started it (their enrolment) and when they completed it.
type LearnCourseProgress struct {
	ProfileID   string
	CourseID    string
	StartedAt   *time.Time
	CompletedAt *time.Time
}

// LearnSyncResult counts the training enrolments one sync looked at and moved.
type LearnSyncResult struct {
	Matched   int `json:"matched"`
	Started   int `json:"started"`
	Completed int `json:"completed"`
}

// LearnAssignment is an open training enrolment of a Linear Learn course,
// named by the member it is assigned to and the Learn course.
type LearnAssignment struct {
	ProfileID string `json:"profileId"`
	CourseID  string `json:"courseId"`
}

// LearnCatalogCourse is a Linear Learn course as Pad's catalog describes it,
// to import as a training course.
type LearnCatalogCourse struct {
	ID             string
	Title          string
	Summary        string
	TopicCount     int
	ItemCount      int
	EstimatedHours float64
}

// ImportLearnCoursesRequest imports Learn courses into a company's training
// catalog for the LinearBits member with the verified Email.
type ImportLearnCoursesRequest struct {
	ProfileID string
	Email     string
	TenantID  string
	CompanyID string
	Courses   []LearnCatalogCourse
}

// ImportedLearnCourse is one course of an import: the training course it is,
// and whether this import created it.
type ImportedLearnCourse struct {
	LearnCourseID    string `json:"learnCourseId"`
	TrainingCourseID string `json:"trainingCourseId"`
	CourseCode       string `json:"courseCode"`
	Name             string `json:"name"`
	Created          bool   `json:"created"`
}

// ImportLearnCoursesResult lists the courses of an import in request order.
type ImportLearnCoursesResult struct {
	Courses []ImportedLearnCourse `json:"courses"`
}

// EmployeeCertificationSync carries a LinearBits Learn credential to sync into
// ERP HR compliance records (people.employee_certifications) for every active
// employee linked to ProfileID.
type EmployeeCertificationSync struct {
	ProfileID         string
	CredentialID      string
	CertificationSlug string
	Title             string
	Issuer            string
	VerificationCode  string
	IssuedAt          time.Time
	ExpiresAt         *time.Time
	Status            string // "active", "expired", "revoked"
	Metadata          map[string]any
}

// EmployeeCertificationRecord is one synced certification row in ERP HR.
type EmployeeCertificationRecord struct {
	ID                string         `json:"id"`
	TenantID          string         `json:"tenantId"`
	TenantName        string         `json:"tenantName,omitempty"`
	CompanyID         string         `json:"companyId"`
	CompanyName       string         `json:"companyName,omitempty"`
	EmployeeID        string         `json:"employeeId"`
	EmployeeName      string         `json:"employeeName,omitempty"`
	ProfileID         string         `json:"profileId,omitempty"`
	CredentialID      string         `json:"credentialId,omitempty"`
	CertificationSlug string         `json:"certificationSlug"`
	Title             string         `json:"title"`
	Issuer            string         `json:"issuer"`
	VerificationCode  string         `json:"verificationCode,omitempty"`
	IssuedAt          time.Time      `json:"issuedAt"`
	ExpiresAt         *time.Time     `json:"expiresAt,omitempty"`
	Status            string         `json:"status"`
	Metadata          map[string]any `json:"metadata,omitempty"`
	UpdatedAt         time.Time      `json:"updatedAt"`
}

// JobsExternalSource marks the job postings and applications LinearBits Jobs
// mirrors into a linked workspace (external_source).
const JobsExternalSource = "linear_jobs"

// ErrJobsPostingNotMirrored is returned for an application whose posting has
// not been mirrored into the workspace yet.
var ErrJobsPostingNotMirrored = errors.New("erp: the Jobs posting is not mirrored into this workspace")

// JobsPostingMirror is a Jobs posting as the linked company's JobPosting.
type JobsPostingMirror = hiringcontract.PostingMirror

// JobsApplicationMirror is a Jobs applicant as the linked company's
// JobApplication.
type JobsApplicationMirror = hiringcontract.ApplicationMirror

// JobsApplicationMirrorResult is the mirrored application as stored.
type JobsApplicationMirrorResult = hiringcontract.ApplicationState

// MemberRecord is an employee or customer record an ERP account is linked to.
type MemberRecord struct {
	ID          string `json:"id"`
	CompanyID   string `json:"companyId"`
	CompanyName string `json:"companyName,omitempty"`
	Name        string `json:"name"`
	Status      string `json:"status,omitempty"`
}

// PersonWorkspace is a workspace a LinearBits member can open with the
// employee and customer records their account there is linked to.
type PersonWorkspace struct {
	WorkspaceSummary
	Employees []MemberRecord `json:"employees"`
	Customers []MemberRecord `json:"customers"`
}

// PersonRef names a LinearBits account for AccountsForPeople: its profile and,
// only when verified, its email.
type PersonRef struct {
	ProfileID     string
	VerifiedEmail string
}

// PersonAccount is an ERP account that belongs to a LinearBits account.
type PersonAccount struct {
	ERPUserID  string `json:"erpUserId"`
	TenantID   string `json:"tenantId"`
	TenantName string `json:"tenantName"`
	Status     string `json:"status"`
	// LinkSource is "profile" for an account linked by users.pad_profile_id,
	// "email" for one matched by the verified email alone.
	LinkSource string `json:"linkSource"`
	EmployeeID string `json:"employeeId,omitempty"`
	CustomerID string `json:"customerId,omitempty"`
}

// AdministeredCompany is a company a LinearBits member administers in ERP.
type AdministeredCompany struct {
	TenantID    string `json:"tenantId"`
	TenantName  string `json:"tenantName"`
	CompanyID   string `json:"companyId"`
	CompanyName string `json:"companyName"`
	Role        string `json:"role"`
	// RecruitmentEnabled reports whether the workspace runs Applicant
	// Tracking, which mirrored Jobs applicants land in.
	RecruitmentEnabled bool `json:"recruitmentEnabled"`
}
