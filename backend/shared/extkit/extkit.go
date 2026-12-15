// Package extkit provides ready-made building blocks for Go extension and
// platform modules: feature-flag & viewer guards plus generic REST resource
// storage and HTTP handlers matching @linearbits/sdk's createRestEntityApi.
package extkit

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// HandlerKit bundles the standard per-module flag gate and session resolver
// needed by almost every extension handler.
type HandlerKit struct {
	Module         string
	FlagKey        string
	Auth           extcontract.SessionAuth
	Gate           extcontract.FeatureGateFn
	AllowAnonymous bool
}

// IsEnabled reports whether this module's feature switch is currently active.
func (k HandlerKit) IsEnabled(ctx context.Context) bool {
	if k.Gate == nil || k.FlagKey == "" {
		return true
	}
	return k.Gate(ctx, k.FlagKey)
}

// Route wraps fn with the module's feature-flag check (404 when disabled).
func (k HandlerKit) Route(fn http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !k.IsEnabled(r.Context()) {
			msg := "module is disabled"
			if k.Module != "" {
				msg = k.Module + " extension is disabled"
			}
			httputil.WriteErr(w, http.StatusNotFound, msg)
			return
		}
		fn(w, r)
	}
}

// ViewerRoute checks the feature flag, authenticates the viewer via SessionAuth,
// and forwards the resolved viewer to fn.
func (k HandlerKit) ViewerRoute(
	fn func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer),
) http.HandlerFunc {
	return k.Route(func(w http.ResponseWriter, r *http.Request) {
		if k.Auth == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "authentication unavailable")
			return
		}
		viewer, code, msg := k.Auth.ViewerFromRequest(r.Context(), r)
		if code != 0 {
			httputil.WriteErr(w, code, msg)
			return
		}
		if viewer.ID == "" || (!k.AllowAnonymous && viewer.IsAnonymous) {
			httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
			return
		}
		fn(w, r, viewer)
	})
}

// RequireFlag wraps a bare handler with a feature-flag check.
func RequireFlag(module, flagKey string, gate extcontract.FeatureGateFn, fn http.HandlerFunc) http.HandlerFunc {
	return (HandlerKit{Module: module, FlagKey: flagKey, Gate: gate}).Route(fn)
}

// RequireViewer wraps fn with both a feature-flag check and signed-in viewer extraction.
func RequireViewer(
	auth extcontract.SessionAuth,
	module, flagKey string,
	gate extcontract.FeatureGateFn,
	fn func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer),
) http.HandlerFunc {
	return (HandlerKit{Module: module, FlagKey: flagKey, Auth: auth, Gate: gate}).ViewerRoute(fn)
}
