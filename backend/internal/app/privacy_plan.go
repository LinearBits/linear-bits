package app

import (
	"fmt"

	"github.com/LinearBits/linear-bits/internal/app/privacyplan"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// newPrivacyRegistry builds the account-data plan that account erasure, the
// abandoned-guest purge and the portability export run. A loaded extension
// module adds its own plan when buildModules mounts it.
func newPrivacyRegistry() (*privacy.Registry, error) {
	jobs, err := profile.JobsPrivacyPlan()
	if err != nil {
		return nil, err
	}
	return privacyplan.Registry(profile.PrivacyPlan(), jobs, profile.ExtensionPrivacyPlans()...)
}

// modulePrivacyPlan confines a module's plan to its own ext_<module> tables
// and keys, under the module's name.
func modulePrivacyPlan(name string, pm PrivacyModule) (privacy.Plan, error) {
	plan := pm.PrivacyPlan()
	owner := privacy.ExtensionOwner(name)
	if plan.Owner == "" {
		plan.Owner = owner
	}
	if plan.Owner != owner {
		return privacy.Plan{}, fmt.Errorf("PrivacyPlan().Owner %q must be %q", plan.Owner, owner)
	}
	scope, err := privacy.ExtensionScope(name)
	if err != nil {
		return privacy.Plan{}, err
	}
	plan.Scope = scope
	return plan, plan.Validate()
}
