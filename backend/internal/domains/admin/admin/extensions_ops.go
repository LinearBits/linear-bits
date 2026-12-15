package admin

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ExtensionModuleStatus mirrors app.ModuleStatus without creating an import cycle.
type ExtensionModuleStatus struct {
	Name          string   `json:"name"`
	Category      string   `json:"category"`
	RoutePrefix   string   `json:"routePrefix"`
	Flag          string   `json:"flag,omitempty"`
	Mounted       bool     `json:"mounted"`
	Enabled       *bool    `json:"enabled,omitempty"`
	SkipReason    string   `json:"skipReason,omitempty"`
	HasWorkers    bool     `json:"hasWorkers"`
	HasHealth     bool     `json:"hasHealth"`
	Healthy       *bool    `json:"healthy,omitempty"`
	HealthError   string   `json:"healthError,omitempty"`
	PrivacyTables []string `json:"privacyTables"`
	Requires      []string `json:"requires"`
}

// CoreModuleStatus mirrors app.CoreModuleStatus: one built-in subsystem in the
// module catalog.
type CoreModuleStatus struct {
	Name         string   `json:"name"`
	Category     string   `json:"category"`
	Flag         string   `json:"flag,omitempty"`
	Mounted      bool     `json:"mounted"`
	Optional     bool     `json:"optional"`
	FeatureGated bool     `json:"featureGated"`
	RequiredBy   []string `json:"requiredBy"`
}

// CoreModulesInspector returns the core module catalog in mount order.
type CoreModulesInspector func() []CoreModuleStatus

// ERPModuleStatus describes one registered embedded ERP domain module for the
// unified Admin → Platform → Modules workbench.
type ERPModuleStatus struct {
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

// ERPModulesSnapshot holds the embedded ERP runtime mount state and module catalog.
type ERPModulesSnapshot struct {
	Mounted bool              `json:"mounted"`
	Healthy bool              `json:"healthy"`
	Modules []ERPModuleStatus `json:"modules"`
}

// ERPModulesInspector returns the embedded ERP runtime's registered domain modules.
type ERPModulesInspector func(ctx context.Context) ERPModulesSnapshot

// ExtensionModulesInspector returns live health and capability status for mounted backend modules.
type ExtensionModulesInspector func(ctx context.Context) []ExtensionModuleStatus

// SetExtensionModulesInspector wires live app.Service module diagnostics into Admin → Platform → Modules.
func (h *Handler) SetExtensionModulesInspector(fn ExtensionModulesInspector) {
	if h != nil {
		h.extInspector = fn
	}
}

// SetCoreModulesInspector wires the app.Service core module catalog into
// Admin → Platform → Modules.
func (h *Handler) SetCoreModulesInspector(fn CoreModulesInspector) {
	if h != nil {
		h.coreInspector = fn
	}
}

// SetERPModulesInspector wires the embedded ERP domain module catalog into
// Admin → Platform → Modules.
func (h *Handler) SetERPModulesInspector(fn ERPModulesInspector) {
	if h != nil {
		h.erpInspector = fn
	}
}

func (h *Handler) registerExtensionOpsRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/modules", h.handleAdminExtensions)
	mux.HandleFunc("PATCH /api/admin/modules/flags", h.handlePatchExtensionFlags)
	mux.HandleFunc("GET /api/admin/extensions", h.handleAdminExtensions)
	mux.HandleFunc("PATCH /api/admin/extensions/flags", h.handlePatchExtensionFlags)
}

func (h *Handler) writeExtensionsPayload(w http.ResponseWriter, r *http.Request, status int) {
	modules := []ExtensionModuleStatus{}
	if h.extInspector != nil {
		if list := h.extInspector(r.Context()); list != nil {
			modules = list
		}
	}
	coreModules := []CoreModuleStatus{}
	if h.coreInspector != nil {
		if list := h.coreInspector(); list != nil {
			coreModules = list
		}
	}
	erpSnap := ERPModulesSnapshot{Modules: []ERPModuleStatus{}}
	if h.erpInspector != nil {
		snap := h.erpInspector(r.Context())
		if snap.Modules == nil {
			snap.Modules = []ERPModuleStatus{}
		}
		erpSnap = snap
	}
	var (
		flags          = []featureflags.State{}
		storeAvailable = false
		storeDegraded  = false
	)
	if h.flags != nil {
		snap := h.flags.Snapshot(r.Context())
		flags = snap.ExtensionFlags()
		storeAvailable = snap.StoreAvailable
		storeDegraded = snap.StoreDegraded
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, status, map[string]any{
		"modules":        modules,
		"coreModules":    coreModules,
		"erpMounted":     erpSnap.Mounted,
		"erpHealthy":     erpSnap.Healthy,
		"erpModules":     erpSnap.Modules,
		"flags":          flags,
		"storeAvailable": storeAvailable,
		"storeDegraded":  storeDegraded,
	})
}

func (h *Handler) handleAdminExtensions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	h.writeExtensionsPayload(w, r, http.StatusOK)
}

func (h *Handler) handlePatchExtensionFlags(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.flags == nil || h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feature flag store unavailable")
		return
	}
	var input featureFlagBatchInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid extension flag update")
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid extension flag update")
		return
	}
	input.Reason = strings.TrimSpace(input.Reason)
	if len(input.Changes) == 0 || len(input.Changes) > maxFeatureFlagBatch {
		httputil.WriteErr(w, http.StatusBadRequest, "changes must contain 1 to 50 flags")
		return
	}
	changes := make([]featureflags.Change, 0, len(input.Changes))
	keys := make([]string, 0, len(input.Changes))
	for _, change := range input.Changes {
		if _, ok := featureflags.ExtensionDefinitionFor(change.Key); !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown extension feature flag: "+string(change.Key))
			return
		}
		changes = append(changes, featureflags.Change{
			Key:             change.Key,
			Enabled:         change.Enabled,
			Reset:           change.Reset,
			ExpectedVersion: change.ExpectedVersion,
		})
		keys = append(keys, string(change.Key))
	}
	sort.Strings(keys)

	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "extension flag update failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck

	before, err := h.flags.SnapshotTx(r.Context(), tx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "extension flag query failed")
		return
	}
	if err := h.flags.ApplyChanges(r.Context(), tx, changes, input.Reason, actor.ID); err != nil {
		switch {
		case errors.Is(err, featureflags.ErrConflict):
			httputil.WriteErr(w, http.StatusConflict, err.Error())
		case errors.Is(err, featureflags.ErrUnknownKey), strings.Contains(err.Error(), "reason"),
			strings.Contains(err.Error(), "duplicate"), strings.Contains(err.Error(), "must provide"),
			strings.Contains(err.Error(), "expectedVersion"):
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		default:
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "extension flag update failed")
		}
		return
	}
	after, err := h.flags.SnapshotTx(r.Context(), tx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "extension flag query failed")
		return
	}
	beforeRaw, _ := json.Marshal(featureFlagStatesFor(before, keys))
	afterRaw, _ := json.Marshal(featureFlagStatesFor(after, keys))
	entry := auditEntry{
		Action:   auditConfig,
		Resource: "extension_flags",
		RecordID: strings.Join(keys, ","),
		Summary:  "Changed extension flags: " + strings.Join(keys, ", ") + " — " + input.Reason,
		Before:   beforeRaw,
		After:    afterRaw,
	}
	if err := insertAudit(r.Context(), tx, actor, r, entry); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "extension flag audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "extension flag update failed")
		return
	}
	h.flags.Invalidate()
	h.writeExtensionsPayload(w, r, http.StatusOK)
}
