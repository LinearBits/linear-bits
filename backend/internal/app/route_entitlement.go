package app

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// entitlementWaivers are the checks a route can name with httproute.Waiver to
// admit some of its requests without the entitlement it declares.
var entitlementWaivers = map[string]func(*http.Request) bool{
	profile.FreeSettingsWaiver: freeSettingsWrite,
}

// freeSettingsKeys are settings every signed-in account may save without the
// saved learning entitlement: appearance preferences, onboarding intent and
// starting-module preferences, and the Jobs namespace (search preferences and
// saved searches), which belong to the platform shell and Jobs product rather
// than Learn's saved learning.
var freeSettingsKeys = map[string]bool{
	"theme": true, "themePreset": true, "palette": true, "density": true,
	"layoutPreset": true, "sound": true, "narrate": true, "animate": true,
	"autoplay": true, "programmingLanguage": true, "jobs": true,
	"onboarding": true, "modulePrefs": true,
}

// maxPeekSettingsBytes matches the settings handler's own body cap.
const maxPeekSettingsBytes = 64 * 1024

// freeSettingsWrite reports whether r is a settings write that touches only
// freeSettingsKeys. It reads the body and puts it back for the handler; a body
// it cannot read whole or parse is not free, so the entitlement still applies.
func freeSettingsWrite(r *http.Request) bool {
	if r.Body == nil {
		return false
	}
	head, err := io.ReadAll(io.LimitReader(r.Body, maxPeekSettingsBytes+1))
	r.Body = struct {
		io.Reader
		io.Closer
	}{io.MultiReader(bytes.NewReader(head), r.Body), r.Body}
	if err != nil || len(head) > maxPeekSettingsBytes {
		return false
	}
	var patch map[string]json.RawMessage
	if json.Unmarshal(head, &patch) != nil || len(patch) == 0 {
		return false
	}
	for key, raw := range patch {
		if key == "expectedRevisions" {
			// The optimistic-concurrency envelope a namespace write carries;
			// free only when every revision it names is a free key.
			var revisions map[string]json.RawMessage
			if json.Unmarshal(raw, &revisions) != nil {
				return false
			}
			for named := range revisions {
				if !freeSettingsKeys[named] {
					return false
				}
			}
			continue
		}
		if !freeSettingsKeys[key] {
			return false
		}
	}
	return true
}

// entitlementGuard enforces the entitlement a route declares (Options.Entitlement)
// before its handler runs. Personalization is the only entitlement a route can
// declare today; it is the saved-learning switch, so while its catalog row is
// inactive (a database before the free-learning migration) every caller passes,
// and while the catalog cannot be read every caller gets 503. Any other flag,
// or a waiver this package does not know, fails the registration: a route must
// never declare a requirement nothing enforces.
func entitlementGuard(
	auth identitykit.Authenticator, engine func() *entitlement.Engine, opts httproute.Options,
) func(http.Handler) http.Handler {
	if opts.Entitlement != entitlementkit.FlagPersonalization {
		panic(fmt.Sprintf("app: no guard enforces entitlement %q", opts.Entitlement))
	}
	var waived func(*http.Request) bool
	if opts.Waiver != "" {
		if waived = entitlementWaivers[opts.Waiver]; waived == nil {
			panic(fmt.Sprintf("app: no entitlement waiver is named %q", opts.Waiver))
		}
	}
	if engine == nil {
		engine = func() *entitlement.Engine { return nil }
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if waived != nil && waived(r) {
				next.ServeHTTP(w, r)
				return
			}
			ents := engine()
			active, known, err := entitlement.FreeLearningPolicyStateErr(r.Context(), ents)
			if err != nil {
				code, message := entitlementkit.UnavailableFor(r.Context(), err)
				httputil.WriteErr(w, code, message)
				return
			}
			if !known {
				code, message := entitlementkit.UnavailableFor(r.Context(), r.Context().Err())
				httputil.WriteErr(w, code, message)
				return
			}
			if !active {
				next.ServeHTTP(w, r)
				return
			}
			if auth == nil {
				httputil.WriteErr(w, http.StatusUnauthorized, "missing session")
				return
			}
			p, code, message := auth.ProfileFromRequest(r.Context(), r)
			if code != 0 {
				httputil.WriteErr(w, code, message)
				return
			}
			if p == nil || p.IsAnonymous {
				httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
				return
			}
			resolve := entitlementkit.ResolveOptions{
				ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
				CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
			}
			code, message = entitlement.Require(r.Context(), ents, resolve, opts.Entitlement)
			if code != 0 && code != http.StatusPaymentRequired {
				httputil.WriteErr(w, code, message)
				return
			}
			if opts.PaidOperation != "" {
				switch paid, paidMsg := entitlement.RequirePaidPlan(r.Context(), ents, resolve); paid {
				case 0:
				case http.StatusPaymentRequired:
					code, message = http.StatusPaymentRequired, opts.PaidOperation
				default:
					httputil.WriteErr(w, paid, paidMsg)
					return
				}
			}
			if code == http.StatusPaymentRequired && opts.Allowance != "" {
				// A Free allowance an operator set in Usage limits opens the
				// route that meters it; the handler enforces the amount.
				offered, err := ents.AllowanceOffered(r.Context(), resolve, opts.Allowance)
				if err != nil {
					code, message := entitlementkit.UnavailableFor(r.Context(), err)
					if code != http.StatusServiceUnavailable {
						httputil.WriteErr(w, code, message)
						return
					}
					httputil.LogAndWriteErrForRequest(w, r, err, code, message)
					return
				}
				if offered {
					code = 0
				}
			}
			if code != 0 {
				httputil.WriteErr(w, code, message)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
