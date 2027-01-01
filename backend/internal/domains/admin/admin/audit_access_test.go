package admin

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// auditMux wires the audit routes over a pool that is already closed, so a
// request that CLEARS authorization fails at the query instead of at the gate.
// That is the discriminator this test needs: 403 means refused, anything else
// means the operator was let through.
func auditMux(t *testing.T, grants map[string]string) *http.ServeMux {
	t.Helper()
	mux := http.NewServeMux()
	auth := roleAuth{role: identitykit.RoleAdmin, email: "ops@linearbits.com", grants: grants}
	NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil, auth).Register(mux)
	return mux
}

func auditOwnerMux(t *testing.T) *http.ServeMux {
	t.Helper()
	mux := http.NewServeMux()
	NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil,
		roleAuth{role: identitykit.RoleOwner, email: "admin@linearbits.com"}).Register(mux)
	return mux
}

func auditStatus(t *testing.T, mux *http.ServeMux, query string) int {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/audit"+query, nil))
	return rec.Code
}

// The Feature Flags console reads "why was this flag set" out of the audit log.
// Authorizing that read with the DATABASE module made a flags-only operator see
// "no changes in the 0 most recent flag updates" — a false zero printed directly
// above the copy telling them a reset destroys the stored reason.
func TestAuditReadIsAuthorizedPerResource(t *testing.T) {
	t.Parallel()
	flagsOnly := auditMux(t, map[string]string{identitykit.ModuleFlags: identitykit.GrantManage})

	if code := auditStatus(t, flagsOnly, "?resource=feature_flags"); code == http.StatusForbidden {
		t.Errorf("flags operator reading the flag history = 403, want past the gate")
	}
	// Per-resource, not a blanket widening: the flags grant must not become a
	// key to the whole activity feed, which records every admin action there is.
	if code := auditStatus(t, flagsOnly, "?resource=users"); code != http.StatusForbidden {
		t.Errorf("flags operator reading the users audit = %d, want 403", code)
	}
	if code := auditStatus(t, flagsOnly, ""); code != http.StatusForbidden {
		t.Errorf("flags operator reading the unfiltered feed = %d, want 403", code)
	}
}

func TestAuditFeedRequiresOwnerOrAuditGrant(t *testing.T) {
	t.Parallel()
	dba := auditMux(t, map[string]string{identitykit.ModuleDatabase: identitykit.GrantView})
	auditor := auditMux(t, map[string]string{identitykit.ModuleAudit: identitykit.GrantView})
	for _, query := range []string{"", "?resource=users", "?resource=feature_flags"} {
		if code := auditStatus(t, dba, query); code != http.StatusForbidden {
			t.Errorf("database-granted admin reading %q = %d, want 403", query, code)
		}
		if code := auditStatus(t, auditor, query); code == http.StatusForbidden {
			t.Errorf("audit-granted admin reading %q = %d, want past the gate", query, code)
		}
		if code := auditStatus(t, auditOwnerMux(t), query); code == http.StatusForbidden {
			t.Errorf("owner reading %q = 403, want past the gate", query)
		}
	}
}
