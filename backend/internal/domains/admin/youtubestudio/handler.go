// Package youtubestudio serves the YouTube & Articles Studio console routes
// (/api/admin/youtube/*), the public published articles feed
// (/api/articles/published), and member video creative routes
// (/api/studio/youtube/*).
package youtubestudio

import (
	"context"
	"net/http"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

const (
	auditCreate        = audit.ActionCreate
	auditUpdate        = audit.ActionUpdate
	auditDelete        = audit.ActionDelete
	auditPagePublish   = audit.ActionPublish
	auditPageUnpublish = audit.ActionUnpublish
)

type auditEntry = audit.Entry

// Handler serves YouTube Studio and member creatives HTTP routes.
type Handler struct {
	db                   *database.DB
	studioAIProfiles     StudioAIProfileStore
	auth                 identitykit.Authenticator
	engine               entitlementkit.Resolver
	useMemStore          bool
	youtubeDBSeedMu      sync.Mutex
	scriptsSeedPassMu    sync.Mutex
	articlesSeedPassMu   sync.Mutex
	studioMemWriteMu     sync.Mutex
	youtubeDBSeededRoot  string
	articlesDBSeededRoot string
	dbHooks              *studioDBHooks
	studioAIGuard        resumeopenai.SpendGuard
	studioAIMeter        resumeopenai.UsageMeter
	studioAIDaily        studioAIDailyCeiling
	aiConfigOnce         sync.Once
	aiConfig             *youtubeStudioRuntimeAIConfig
	memberYouTubeStore   memberYouTubeStorage
	memberCreativeStore  memberCreativeDocumentStore
}

// HandlerOption configures optional constructor dependencies on a Handler.
type HandlerOption func(*Handler)

// WithEntitlementEngine wires Pro/creative entitlement checks for member studio routes.
func WithEntitlementEngine(e entitlementkit.Resolver) HandlerOption {
	return func(h *Handler) { h.engine = e }
}

// WithStudioAISpend wires the platform AI spend guard and meter into the
// studio's server-keyed AI calls. Nil leaves them unmetered and uncapped.
func WithStudioAISpend(guard resumeopenai.SpendGuard, meter resumeopenai.UsageMeter) HandlerOption {
	return func(h *Handler) {
		h.studioAIGuard = guard
		h.studioAIMeter = meter
	}
}

// WithInMemoryStore routes studio reads and writes to the in-memory fallback
// store for database-free unit tests.
func WithInMemoryStore() HandlerOption {
	return func(h *Handler) { h.useMemStore = true }
}

// NewHandler creates a YouTube Studio HTTP handler. profiles holds the
// member AI-provider keys the studio assistant spends; nil disables it.
func NewHandler(db *database.DB, profiles StudioAIProfileStore, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{db: db, studioAIProfiles: profiles, auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// Register mounts admin studio, public articles, and member creative routes.
func (h *Handler) Register(mux httproute.Router) {
	h.registerYouTubeStudioRoutes(mux)
	h.registerMemberYouTubeStudioRoutes(mux)
	h.registerMemberCreativeDocumentRoutes(mux)
}

func (h *Handler) adminProfileWith(
	w http.ResponseWriter,
	r *http.Request,
	allowed func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	return identitykit.AuthenticateAdminWith(w, r, h.auth, allowed)
}

func (h *Handler) recordAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, e auditEntry) {
	if h == nil || h.useMemStore {
		return
	}
	audit.RecordEntry(ctx, h.db.Pool(), actor, r, e)
}
