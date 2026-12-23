package admin

import (
	"encoding/json"
	"time"
)

type auditListResponse struct {
	Rows  []auditRow `json:"rows"`
	Total int        `json:"total"`
}

type auditFacetsResponse struct {
	Actions   []auditFacet `json:"actions"`
	Resources []auditFacet `json:"resources"`
	Sources   []auditFacet `json:"sources"`
}

type clientErrorGroupsResponse struct {
	Rows  []clientErrorGroup `json:"rows"`
	Total int                `json:"total"`
}

type clientErrorReportsResponse struct {
	Rows   []clientErrorReport  `json:"rows"`
	Triage clientErrorTriageRow `json:"triage"`
}

type communityUnavailableResponse struct {
	Available bool `json:"available"`
}

type communityUnavailableListResponse struct {
	Available bool  `json:"available"`
	Items     []any `json:"items"`
	Total     int   `json:"total"`
}

type communityCommentsListResponse struct {
	Available bool               `json:"available"`
	Items     []communityComment `json:"items"`
	Total     int                `json:"total"`
	Page      int                `json:"page"`
	PageSize  int                `json:"pageSize"`
}

type communityCommentDetailResponse struct {
	Available bool               `json:"available"`
	Item      communityComment   `json:"item"`
	Thread    []communityComment `json:"thread"`
}

type communityCommentMutationResponse struct {
	OK   bool             `json:"ok"`
	Item communityComment `json:"item"`
}

type communityOverviewResponse struct {
	Available   bool                   `json:"available"`
	Comments    communityCommentStats  `json:"comments"`
	Reactions   communityReactionStats `json:"reactions"`
	TopEntities []communityTopEntity   `json:"topEntities"`
}

type communityReactionsListResponse struct {
	Available bool                   `json:"available"`
	Items     []communityReactionRow `json:"items"`
	Total     int                    `json:"total"`
	Page      int                    `json:"page"`
	PageSize  int                    `json:"pageSize"`
}

type resourceCatalogResponse struct {
	Resources []resourceMeta `json:"resources"`
}

type resourceRowsResponse struct {
	Rows  []json.RawMessage `json:"rows"`
	Total int               `json:"total"`
}

type resourceRevealResponse struct {
	Value json.RawMessage `json:"value"`
}

type resourceCreatedIDResponse struct {
	ID string `json:"id"`
}

type resourceDeletedResponse struct {
	Deleted int `json:"deleted"`
}

type resourceBulkCreatedResponse struct {
	Created int `json:"created"`
}

type systemMailListResponse struct {
	Rows      []systemMailRow `json:"rows"`
	Total     int             `json:"total"`
	Available bool            `json:"available"`
	Summary   map[string]any  `json:"summary"`
}

type systemMigrationsState struct {
	Available      bool   `json:"available"`
	AppliedVersion string `json:"appliedVersion"`
	LatestVersion  string `json:"latestVersion"`
	AppliedCount   int    `json:"appliedCount"`
	TotalCount     int    `json:"totalCount"`
	PendingCount   int    `json:"pendingCount"`
	DriftedCount   int    `json:"driftedCount"`
	UpToDate       bool   `json:"upToDate"`
}

type systemProblemStatsState struct {
	Available   bool       `json:"available"`
	Watermark   *time.Time `json:"watermark,omitempty"`
	RefreshedAt *time.Time `json:"refreshed_at,omitempty"`
}

type systemPlatformReportsState struct {
	Available  bool              `json:"available"`
	Runs       []systemReportRun `json:"runs"`
	Deliveries map[string]int64  `json:"deliveries"`
}

type systemJobsResponse struct {
	GeneratedAt     time.Time                  `json:"generatedAt"`
	Migrations      systemMigrationsState      `json:"migrations"`
	Seeds           []systemSeedRow            `json:"seeds"`
	ProblemStats    systemProblemStatsState    `json:"problemStats"`
	PlatformReports systemPlatformReportsState `json:"platformReports"`
	MailOutbox      systemOutboxBacklog        `json:"mailOutbox"`
	CalendlyOutbox  systemOutboxBacklog        `json:"calendlyOutbox"`
}

type systemAlertRowResponse struct {
	Row systemAlertRow `json:"row"`
}

type systemSpendListResponse struct {
	Rows      []systemSpendRow   `json:"rows"`
	Total     int                `json:"total"`
	Available bool               `json:"available"`
	Days      int                `json:"days"`
	Summary   systemSpendSummary `json:"summary"`
}

type systemWebhooksListResponse struct {
	Rows      []systemWebhookRow `json:"rows"`
	Total     int                `json:"total"`
	Available bool               `json:"available"`
	Provider  string             `json:"provider"`
	Summary   map[string]int64   `json:"summary"`
}

type systemWebhookRowResponse struct {
	Row systemWebhookRow `json:"row"`
}
