package admin

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type okResponse struct {
	OK bool `json:"ok"`
}

type okIDResponse struct {
	OK bool   `json:"ok"`
	ID string `json:"id"`
}

type okInt64IDResponse struct {
	OK bool  `json:"ok"`
	ID int64 `json:"id"`
}

type okKeyResponse struct {
	OK  bool   `json:"ok"`
	Key string `json:"key"`
}

type accessPolicyResponse struct {
	AllowedDomains []string         `json:"allowed_domains"`
	Modules        []string         `json:"modules"`
	Admins         []adminAccessRow `json:"admins"`
}

type adminAIProvidersResponse struct {
	PlatformFallbackEnabled bool                         `json:"platformFallbackEnabled"`
	DisabledProviders       []string                     `json:"disabledProviders"`
	UpdatedAt               *time.Time                   `json:"updatedAt"`
	Catalog                 []aikit.AIProviderDefinition `json:"catalog"`
	Stats                   aikit.AIProviderStats        `json:"stats"`
}

type adminExtensionsResponse struct {
	Modules        []ExtensionModuleStatus `json:"modules"`
	CoreModules    []CoreModuleStatus      `json:"coreModules"`
	ERPMounted     bool                    `json:"erpMounted"`
	ERPHealthy     bool                    `json:"erpHealthy"`
	ERPModules     []ERPModuleStatus       `json:"erpModules"`
	Flags          []featureflags.State    `json:"flags"`
	StoreAvailable bool                    `json:"storeAvailable"`
	StoreDegraded  bool                    `json:"storeDegraded"`
}

type featureFlagsSnapshotResponse struct {
	Flags          []featureflags.State `json:"flags"`
	ETag           string               `json:"etag"`
	StoreAvailable bool                 `json:"storeAvailable"`
	StoreDegraded  bool                 `json:"storeDegraded"`
}

type pagesListResponse struct {
	Rows []PageRecord `json:"rows"`
}

type siteConfigConflictResponse struct {
	Error   string         `json:"error"`
	Current map[string]any `json:"current"`
}

type lessonMediaUploadResponse struct {
	Media lessonMediaPayload `json:"media"`
}

type lessonMediaPayload struct {
	Src   string `json:"src"`
	Mime  string `json:"mime"`
	Bytes int64  `json:"bytes"`
}

type searchResultsResponse struct {
	Results []searchHit `json:"results"`
}

type templatesListResponse struct {
	Templates []mail.TemplateSpec `json:"templates"`
	Messages  []mail.MessageSpec  `json:"messages"`
	Delivery  deliveryStatus      `json:"delivery"`
}

type templatePreviewResponse struct {
	ID   string `json:"id"`
	HTML string `json:"html"`
}

type templateTestSendResponse struct {
	ID      string `json:"id"`
	Kind    string `json:"kind"`
	To      string `json:"to"`
	Subject string `json:"subject"`
}

type clientErrorTriageResponse struct {
	Triage clientErrorTriageRow `json:"triage"`
}
