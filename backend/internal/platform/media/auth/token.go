package auth

import (
	"context"
	"crypto/subtle"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const HeaderName = "X-Linear-Asset-Token"
const TenantHeaderName = "X-Linear-Asset-Tenant"

type tenantContextKey struct{}

// Middleware validates the service token on protected routes.
func Middleware(expectedToken string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if expectedToken == "" {
				httputil.WriteErrForRequest(w, r, http.StatusInternalServerError, "service_token_unconfigured", "service token not configured")
				return
			}
			got := strings.TrimSpace(r.Header.Get(HeaderName))
			if got == "" || subtle.ConstantTimeCompare([]byte(got), []byte(expectedToken)) != 1 {
				httputil.WriteErrForRequest(w, r, http.StatusUnauthorized, "unauthorized", "unauthorized")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// TenantScope requires a valid tenant header and stores it on the request context.
func TenantScope(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tenant := strings.TrimSpace(r.Header.Get(TenantHeaderName))
		if tenant == "" {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "tenant_header_required", "tenant header required")
			return
		}
		// "public" and "private" are the service's own scope prefixes. A tenant
		// by either name could write into the unauthenticated public scope or
		// read private objects without a signed URL.
		reserved := strings.EqualFold(tenant, "public") || strings.EqualFold(tenant, "private")
		if reserved || strings.Contains(tenant, "/") || strings.Contains(tenant, "..") || tenant == "." {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_tenant", "invalid tenant")
			return
		}
		ctx := context.WithValue(r.Context(), tenantContextKey{}, tenant)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// TenantFromContext returns the tenant id bound by TenantScope.
func TenantFromContext(ctx context.Context) (string, bool) {
	tenant, ok := ctx.Value(tenantContextKey{}).(string)
	return tenant, ok && tenant != ""
}
