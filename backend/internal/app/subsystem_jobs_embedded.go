//go:build jobs_embedded && !no_jobs

package app

// Importing github.com/LinearBits/linear-job registers the Linear Jobs
// embedded runtime provider with shared/jobcontract via init().
// Default builds omit `jobs_embedded` so open-source Pad builds require no
// linear-job checkout; build with `-tags jobs_embedded` to embed Jobs.
import (
	_ "github.com/LinearBits/linear-job"
	"github.com/LinearBits/linear-job/access"
	"github.com/LinearBits/linear-job/siteconfig"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func init() {
	admin.RegisterSiteConfigBlock("jobs", siteconfig.Public, siteconfig.ValidatePatch)
	for _, feature := range access.FeatureSurfaces() {
		entitlementkit.RegisterFeatureSurface(feature.Key, entitlementkit.FeatureSurface{
			Module: "career", Order: feature.Order, Enforcement: "api+app", OffMeans: "closed",
			Meters: feature.Meters, Surface: feature.Description,
		})
	}
	for _, meter := range access.UsageSurfaces() {
		entitlementkit.RegisterUsageLimitSurface(meter.Key, entitlementkit.UsageLimitSurface{
			Surface: meter.Description, Enforced: meter.Enforced, Countable: meter.Countable,
		})
	}
	for _, plan := range []string{"free", "starter", "pro"} {
		entitlementkit.RegisterMeterDefaults(plan, access.PlanLimits(plan))
		entitlementkit.RegisterPlanFeatures(plan, access.PlanFeatures(plan))
	}
	for feature, plan := range access.FeatureMinimums() {
		entitlementkit.RegisterFeatureMinimum(feature, plan)
	}
}
