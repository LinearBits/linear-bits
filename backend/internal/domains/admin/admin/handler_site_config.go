package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handlePublicSiteConfig(w http.ResponseWriter, r *http.Request) {
	cfg, err := h.getSiteConfig(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "config failed")
		return
	}
	public := h.publicSiteConfigView(cfg)
	var flags map[string]bool
	if h.flags != nil {
		flags = h.flags.PublicFlagsWithExtensions(r.Context())
	} else {
		flags = featureflags.NewService(nil).PublicFlagsWithExtensions(r.Context())
		// Without the flag service the capability alone decides the derived
		// flag. applyRunAttestationFlag wants the admin view's untyped map, and
		// handed this typed one it replaced every flag with run_attestation.
		flags[string(featureflags.RunAttestation)] = h.runAttestationConfigured
	}
	// Only the flags a learner build reads; the admin routes keep the rest.
	public["featureFlags"] = publicFlagsForRuntime(flags)
	// The curated free set rides the same boot fetch for the same reason: the
	// learner app must know on first paint which problems it may offer to
	// practice, instead of painting drills and retracting them.
	//
	// `enabled` is Active(), not the raw switch — with an empty or unreadable
	// list the client must fall back to today's positional rule rather than
	// treat nothing as practiceable. The ids are public catalog slugs; nothing
	// here reveals who is entitled to what.
	if block := freeAccessPublicBlock(r.Context(), h.freeAccess, h.freeLibrary); block != nil {
		public["freeAccess"] = block
	}
	w.Header().Set("Cache-Control", "no-cache, must-revalidate")
	raw, err := json.Marshal(public)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "config failed")
		return
	}
	digest := sha256.Sum256(raw)
	etag := `"site-` + hex.EncodeToString(digest[:12]) + `"`
	w.Header().Set("ETag", etag)
	if ifNoneMatch(r.Header.Get("If-None-Match"), etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	// The bytes the ETag hashed, framed exactly as httputil.WriteJSON would
	// (Encoder appends a newline), without encoding the map a second time.
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(append(raw, '\n'))
}

// PublicAppURLs configures optional origin/prefix URLs returned by GET /api/config/apps.
type PublicAppURLs struct {
	Core  string `json:"core"`
	Learn string `json:"learn"`
	ERP   string `json:"erp"`
	Jobs  string `json:"jobs"`
}

// PublicAppEntry describes one destination in the cross-app launcher menu.
type PublicAppEntry struct {
	ID          string `json:"id"`
	Mode        string `json:"mode"`
	Name        string `json:"name"`
	Label       string `json:"label"`
	Description string `json:"description"`
	Href        string `json:"href"`
	Category    string `json:"category"`
	FeatureFlag string `json:"featureFlag,omitempty"`
	Enabled     bool   `json:"enabled"`
}

type publicAppsConfigResponse struct {
	Apps      []PublicAppEntry `json:"apps"`
	BasePaths PublicAppURLs    `json:"basePaths"`
}

func handlePublicAppsConfig(h *Handler, w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var viewer *identitykit.Profile
	if h.auth != nil {
		if p, _, _ := h.auth.ProfileFromRequest(ctx, r); p != nil {
			viewer = p
		}
	}
	flagEnabled := func(key featureflags.Key) bool {
		if h.flags == nil {
			return true
		}
		return featureflags.Enabled(ctx, h.flags, key)
	}

	learnHref := defaultAppHref(h.publicAppURLs.Learn, "/learn")
	jobsHref := defaultAppHref(h.publicAppURLs.Jobs, "/jobs")
	erpHref := defaultAppHref(h.publicAppURLs.ERP, "/erp")

	learnEnabled := flagEnabled(featureflags.Learn)
	erpEnabled := flagEnabled(featureflags.Erp) && viewer != nil && !viewer.IsAnonymous && !viewer.IsSuspended()
	jobsEnabled := flagEnabled(featureflags.Jobs) && (flagEnabled(featureflags.JobsCustomers) || (viewer != nil && viewer.HasAdminPanelAccess() && !viewer.IsSuspended()))

	apps := []PublicAppEntry{
		{ID: "learn", Mode: "learn", Name: "Learn", Label: "Learn", Description: "Problems, courses, Memory Rooms, and study plans", Href: learnHref, Category: "Learning", FeatureFlag: "learn", Enabled: learnEnabled},
		{ID: "jobs", Mode: "jobs", Name: "Jobs", Label: "Jobs", Description: "Job search, applications, and resume studio", Href: jobsHref, Category: "Career", FeatureFlag: "jobs", Enabled: jobsEnabled},
		{ID: "erp", Mode: "erp", Name: "Linear ERP", Label: "Linear ERP", Description: "Finance, inventory, POS, HR, and operations workspaces", Href: erpHref, Category: "Operations", FeatureFlag: "erp", Enabled: erpEnabled},
		{ID: "ext", Mode: "core", Name: "Extensions Hub", Label: "Extensions Hub", Description: "Platform modules and community packs", Href: "/ext", Category: "Platform", Enabled: true},
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, publicAppsConfigResponse{
		Apps: apps,
		BasePaths: PublicAppURLs{
			Core:  defaultAppHref(h.publicAppURLs.Core, "/"),
			Learn: learnHref,
			ERP:   erpHref,
			Jobs:  jobsHref,
		},
	})
}

func defaultAppHref(configured, fallback string) string {
	trimmed := strings.TrimSpace(configured)
	if trimmed == "" {
		return fallback
	}
	return strings.TrimRight(trimmed, "/")
}

// ifNoneMatch applies the weak comparison If-None-Match calls for (RFC 9110
// 13.1.2): a compressing edge or proxy re-labels the strong tag W/"…", and the
// browser echoes that form — or a list of tags — back on revalidation.
func ifNoneMatch(header, etag string) bool {
	for _, part := range strings.Split(header, ",") {
		candidate := strings.TrimSpace(part)
		if candidate == "*" || strings.TrimPrefix(candidate, "W/") == etag {
			return true
		}
	}
	return false
}

func (h *Handler) publicSiteConfigView(cfg map[string]any) map[string]any {
	public := sanitizePublicSiteConfig(cfg)
	public["learningReminders"] = map[string]bool{
		"available": h.mail != nil && h.mail.Available(),
	}
	return public
}

// adminSiteConfigView copies the stored document and overlays the same
// run_attestation value the public config serves, so the admin editor shows
// what production actually runs and one untick + Save persists the kill switch.
// The copy keeps the overlay off the stored document.
func adminSiteConfigView(cfg map[string]any, runAttestationConfigured bool) map[string]any {
	out := make(map[string]any, len(cfg)+1)
	for k, v := range cfg {
		out[k] = v
	}
	flags, _ := cfg["featureFlags"].(map[string]any)
	copied := make(map[string]any, len(flags)+1)
	for k, v := range flags {
		copied[k] = v
	}
	out["featureFlags"] = copied
	applyRunAttestationFlag(out, runAttestationConfigured)
	return out
}

// canViewSiteConfig gates the admin config read at Site Config `view`, like
// every other module read; the PUT stays CanManageSiteConfig. The view never
// carried the adminAccess row (adminSiteConfigView), so a view grant learns
// nothing a manage grant would hide from it.
func canViewSiteConfig(p *identitykit.Profile) bool { return p.CanViewModule(identitykit.ModuleConfig) }

func (h *Handler) handleAdminSiteConfig(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, canViewSiteConfig); !ok {
		return
	}
	cfg, err := h.getSiteConfig(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "config failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, h.adminSiteConfigResponse(r.Context(), cfg))
}

// adminSiteConfigResponse is the editor's view of a stored document plus the
// configVersion a save must echo back as expectedVersion.
func (h *Handler) adminSiteConfigResponse(ctx context.Context, cfg map[string]any) map[string]any {
	view := adminSiteConfigView(cfg, h.runAttestationConfigured)
	if h.flags != nil {
		view["featureFlags"] = h.flags.PublicFlagsWithExtensions(ctx)
	}
	view["configVersion"] = siteConfigVersion(cfg)
	view[runtimeconfig.LimitsKey] = runtimeconfig.EffectiveLimits(cfg)
	view["limitDefs"] = runtimeconfig.LimitDefs()
	return view
}

// splitSiteConfigSave pulls the concurrency token out of a save body, leaving
// the patch validateSiteConfigPatch checks. configVersion is dropped too: an
// editor that echoes the document it loaded must not trip the unknown-key rule.
func splitSiteConfigSave(body json.RawMessage) (json.RawMessage, string, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(body, &fields); err != nil || fields == nil {
		// Not an object: let mergeSiteConfig reject it with its own message.
		//nolint:nilerr // non-object body is rejected by mergeSiteConfig
		return body, "", nil
	}
	var expected string
	if raw, ok := fields["expectedVersion"]; ok {
		if err := json.Unmarshal(raw, &expected); err != nil {
			return nil, "", siteConfigInputError{errors.New("expectedVersion must be a string")}
		}
		delete(fields, "expectedVersion")
	}
	delete(fields, "configVersion")
	delete(fields, "limitDefs")
	patch, err := json.Marshal(fields)
	if err != nil {
		return nil, "", err
	}
	return patch, strings.TrimSpace(expected), nil
}

func (h *Handler) handlePutSiteConfig(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig)
	if !ok {
		return
	}
	var body json.RawMessage
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "the site settings are over the 2 MB save limit")
		return
	}
	patch, expectedVersion, err := splitSiteConfigSave(body)
	// Every console writer echoes the GET's configVersion; a save without one
	// would silently overwrite whatever another operator saved in between.
	if err == nil && expectedVersion == "" {
		err = siteConfigInputError{errors.New("expectedVersion is required: reload the site config and save again")}
	}
	if err == nil {
		var cfg map[string]any
		cfg, err = h.mergeSiteConfig(r.Context(), actor, audit.RequestMetaFromRequest(r), patch, expectedVersion)
		if err == nil {
			w.Header().Set("Cache-Control", "no-store")
			httputil.WriteJSON(w, http.StatusOK, h.adminSiteConfigResponse(r.Context(), cfg))
			return
		}
	}
	var inputErr siteConfigInputError
	var conflict siteConfigConflictError
	switch {
	case errors.As(err, &inputErr):
		httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
	case errors.As(err, &conflict):
		// The live document rides the 409 so the editor can show what changed
		// without a second round trip; the operator's draft stays on their side.
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusConflict, siteConfigConflictResponse{
			Error:   conflict.Error(),
			Current: h.adminSiteConfigResponse(r.Context(), conflict.current),
		})
	default:
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "site config update failed")
	}
}
