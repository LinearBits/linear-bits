package problemcanvas

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxVersionBytes      = 512 << 10
	maxHistoryBytes      = 4 << 20
	maxOwnerVersions     = 20
	maxItemVersions      = 8
	VersionRetentionDays = 90
)

var errVersionTooLarge = errors.New("saved canvas is too large to checkpoint")

type versionSummary struct {
	CanvasUpdatedAt time.Time `json:"canvasUpdatedAt"`
	CapturedAt      time.Time `json:"capturedAt"`
}

type canvasVersion struct {
	versionSummary
	Doc []byte
}

type versionStore interface {
	listVersions(context.Context, string, string) ([]versionSummary, error)
	getVersion(context.Context, string, string, time.Time) (*canvasVersion, error)
	captureVersion(context.Context, string, string) (*versionSummary, error)
	deleteVersion(context.Context, string, string, time.Time) (bool, error)
}

// ConfigureVersionHistory enables explicit capture for Pro on this deployment.
// Reads and deletes for existing owner checkpoints remain available if paused.
func (h *Handler) ConfigureVersionHistory(engine entitlementkit.Resolver, enabled bool) {
	h.versionEngine = engine
	h.versionHistoryEnabled = enabled
}

func (h *Handler) versionCaptureAvailable(ctx context.Context) bool {
	return h.versionHistoryEnabled && featureflags.Enabled(ctx, h.flags, featureflags.StudyCanvas)
}

func (h *Handler) canCaptureVersion(ctx context.Context, p *identitykit.Profile) (bool, error) {
	if !h.versionCaptureAvailable(ctx) {
		return false, nil
	}
	if h.versionEngine == nil {
		return false, errors.New("plan service unavailable")
	}
	plan, err := h.versionEngine.Resolve(ctx, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	})
	if err != nil {
		return false, err
	}
	return plan != nil && plan.EffectivePlan == "pro", nil
}

func (h *Handler) registerVersions(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	saved.HandleFunc("GET /api/problem-canvases/{itemId}/versions", h.handleListVersions)
	saved.HandleFunc("POST /api/problem-canvases/{itemId}/versions", h.handleCaptureVersion)
	saved.HandleFunc("GET /api/problem-canvases/{itemId}/versions/{canvasVersion}", h.handleGetVersion)
	free.HandleFunc("DELETE /api/problem-canvases/{itemId}/versions/{canvasVersion}", h.handleDeleteVersion)
}

func (h *Handler) versionOwner(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, string, versionStore, bool) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return nil, "", nil, false
	}
	itemID, ok := itemIDFrom(w, r)
	if !ok {
		return nil, "", nil, false
	}
	store, ok := h.repo.(versionStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "version history unavailable")
		return nil, "", nil, false
	}
	return p, itemID, store, true
}

func versionTimeFrom(w http.ResponseWriter, r *http.Request) (time.Time, bool) {
	updatedAt, err := time.Parse(time.RFC3339Nano, r.PathValue("canvasVersion"))
	if err != nil {
		httputil.WriteErr(w, http.StatusNotFound, "version not found")
		return time.Time{}, false
	}
	return updatedAt, true
}

func (h *Handler) handleListVersions(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	versions, err := store.listVersions(r.Context(), p.ID, item)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "version history unavailable")
		return
	}
	canCapture, err := h.canCaptureVersion(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "plan service unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, canvasVersionsResponse{
		Available:  h.versionCaptureAvailable(r.Context()),
		CanCapture: canCapture,
		Versions:   versions,
	})
}

type canvasVersionsResponse struct {
	Available  bool             `json:"available"`
	CanCapture bool             `json:"canCapture"`
	Versions   []versionSummary `json:"versions"`
}

func (h *Handler) handleCaptureVersion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	if !h.versionCaptureAvailable(r.Context()) {
		httputil.WriteErr(w, http.StatusNotFound, "version capture is unavailable")
		return
	}
	allowed, err := h.canCaptureVersion(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "plan service unavailable")
		return
	}
	if !allowed {
		httputil.WriteErr(w, http.StatusPaymentRequired, "Pro is required to save a canvas version")
		return
	}
	// Read the account copy directly. The request cannot supply a document or
	// select the device-local private Canvas layer for retention.
	version, err := store.captureVersion(r.Context(), p.ID, item)
	if errors.Is(err, errVersionTooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "canvas versions support up to 512 KB")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "version could not be saved")
		return
	}
	if version == nil {
		httputil.WriteErr(w, http.StatusNotFound, "save your canvas to your account first")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, version)
}

func (h *Handler) handleGetVersion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	t, ok := versionTimeFrom(w, r)
	if !ok {
		return
	}
	version, err := store.getVersion(r.Context(), p.ID, item, t)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "version could not be loaded")
		return
	}
	if version == nil {
		httputil.WriteErr(w, http.StatusNotFound, "version not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		versionSummary
		Update string `json:"update"`
	}{version.versionSummary, base64.StdEncoding.EncodeToString(version.Doc)})
}

func (h *Handler) handleDeleteVersion(w http.ResponseWriter, r *http.Request) {
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	t, ok := versionTimeFrom(w, r)
	if !ok {
		return
	}
	deleted, err := store.deleteVersion(r.Context(), p.ID, item, t)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "version could not be deleted")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "version not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
