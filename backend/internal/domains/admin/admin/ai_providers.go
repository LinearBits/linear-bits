package admin

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type platformAISettingsAdminStore interface {
	GetPlatformAISettings(ctx context.Context) (aikit.PlatformAISettings, error)
	UpdatePlatformAISettings(ctx context.Context, settings aikit.PlatformAISettings) error
	GetAIUsageStats(ctx context.Context) (aikit.AIProviderStats, error)
}

func (h *Handler) registerAIProviderRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/ai-providers", h.handleGetAdminAIProviders)
	mux.HandleFunc("PUT /api/admin/ai-providers", h.handlePutAdminAIProviders)
}

func (h *Handler) handleGetAdminAIProviders(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, canViewSiteConfig); !ok {
		return
	}
	var store platformAISettingsAdminStore
	if h.profiles != nil {
		store = h.profiles
	}
	if store == nil {
		httputil.WriteErr(w, http.StatusNotImplemented, "AI provider management unavailable")
		return
	}
	settings, err := store.GetPlatformAISettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "get platform AI settings failed")
		return
	}
	stats, err := store.GetAIUsageStats(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "get AI usage stats failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, adminAIProvidersResponse{
		PlatformFallbackEnabled: settings.PlatformFallbackEnabled,
		DisabledProviders:       settings.DisabledProviders,
		UpdatedAt:               settings.UpdatedAt,
		Catalog:                 aikit.AIProviderCatalog(),
		Stats:                   stats,
	})
}

func (h *Handler) handlePutAdminAIProviders(w http.ResponseWriter, r *http.Request) {
	adminProfile, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig)
	if !ok {
		return
	}
	var store platformAISettingsAdminStore
	if h.profiles != nil {
		store = h.profiles
	}
	if store == nil {
		httputil.WriteErr(w, http.StatusNotImplemented, "AI provider management unavailable")
		return
	}
	var body struct {
		PlatformFallbackEnabled bool     `json:"platformFallbackEnabled"`
		DisabledProviders       []string `json:"disabledProviders"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	before, err := store.GetPlatformAISettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "get platform AI settings failed")
		return
	}
	var validated []string
	for _, p := range body.DisabledProviders {
		p = strings.ToLower(strings.TrimSpace(p))
		if _, ok := aikit.AIProviderByID(p); ok && !slices.Contains(validated, p) {
			validated = append(validated, p)
		}
	}
	if validated == nil {
		validated = []string{}
	}
	newSettings := aikit.PlatformAISettings{
		PlatformFallbackEnabled: body.PlatformFallbackEnabled,
		DisabledProviders:       validated,
	}
	if err := store.UpdatePlatformAISettings(r.Context(), newSettings); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update platform AI settings failed")
		return
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(newSettings)
	h.recordAudit(r.Context(), adminProfile, r, auditEntry{
		Action:   auditConfig,
		Resource: "ai_providers",
		RecordID: "platform_ai_settings",
		Summary:  "Updated platform AI providers and fallback",
		Before:   beforeJSON,
		After:    afterJSON,
	})
	now := time.Now().UTC()
	respSettings := newSettings
	respSettings.UpdatedAt = &now
	if persisted, err := store.GetPlatformAISettings(r.Context()); err == nil {
		respSettings = persisted
	} else {
		slog.WarnContext(r.Context(), "admin: re-read platform AI settings after update failed", "error", err)
	}
	stats, err := store.GetAIUsageStats(r.Context())
	if err != nil {
		slog.WarnContext(r.Context(), "admin: AI usage stats fetch failed after settings update", "error", err)
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, adminAIProvidersResponse{
		PlatformFallbackEnabled: respSettings.PlatformFallbackEnabled,
		DisabledProviders:       respSettings.DisabledProviders,
		UpdatedAt:               respSettings.UpdatedAt,
		Catalog:                 aikit.AIProviderCatalog(),
		Stats:                   stats,
	})
}
