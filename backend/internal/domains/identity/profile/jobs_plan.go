package profile

import (
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// The Jobs block of the account-data plan.
//
// linear-job owns the knowledge of its tables and registers it with
// shared/jobcontract from init() (github.com/LinearBits/linear-job/privacy).
// JobsPrivacyPlan confines that plan to the jobs schema. A binary built
// without Jobs (-tags no_jobs) has no plan but still has the schema, because
// core migrations create it, so the block is then read from the foreign keys
// the schema declares (privacy.SchemaFallback).

// JobsPrivacyOwner is the Owner the Jobs block registers under.
const JobsPrivacyOwner = "jobs"

// accountsTable is the table every erased profile id points at.
const accountsTable = "identity.users"

// registeredJobsPlan is the plan this binary was built with, or nil.
func registeredJobsPlan() *jobcontract.PrivacyPlan {
	plan, ok := jobcontract.RegisteredPrivacyPlan()
	if !ok {
		return nil
	}
	return &plan
}

// JobsPrivacyPlan is the Jobs block: the registered plan, or the schema
// fallback when there is none. It fails when the registered plan's legacy
// archive reaches outside its schema; the Registry checks the rest when the
// plan is registered at boot, so a bad plan fails the deploy rather than the
// first erasure.
func JobsPrivacyPlan() (privacy.Plan, error) {
	plan := registeredJobsPlan()
	if plan == nil {
		return privacy.SchemaFallback(JobsPrivacyOwner, jobcontract.JobsSchema, accountsTable), nil
	}
	out := privacy.Plan{
		Owner:        JobsPrivacyOwner,
		Scope:        privacy.SchemaScope(jobcontract.JobsSchema),
		ExportExempt: plan.ExportExempt,
	}
	for _, r := range plan.ErasureRules {
		out.ErasureRules = append(out.ErasureRules, privacy.ErasureRule{
			Table: r.Table, Column: r.Column, Action: privacy.ErasureAction(r.Action),
			SQL: r.SQL, Reason: r.Reason, Optional: r.Optional,
		})
	}
	for _, q := range plan.ExportQueries {
		out.ExportQueries = append(out.ExportQueries, privacy.ExportQuery(q))
	}
	if err := validateLegacyArchivePlan(plan.Legacy); err != nil {
		return privacy.Plan{}, err
	}
	return out, nil
}

// legacyJobsArchiveSchema is the frozen schema of archived standalone Linear
// Jobs databases (external to the modular v2 host schema).
const legacyJobsArchiveSchema = "linear_job"

func validateLegacyArchivePlan(legacy jobcontract.LegacyArchivePlan) error {
	scope := privacy.SchemaScope(legacyJobsArchiveSchema)
	if legacy.SchemaProbe != "" && !scope.Table(legacy.SchemaProbe) {
		return fmt.Errorf("profile: legacy Jobs archive probe %q is outside the %s schema", legacy.SchemaProbe, legacyJobsArchiveSchema)
	}
	archive := privacy.Plan{Owner: "legacy Jobs archive", Scope: scope}
	for _, q := range legacy.ExportQueries {
		archive.ExportQueries = append(archive.ExportQueries, privacy.ExportQuery{Key: q.Key, Table: q.Table, SQL: q.SQL})
	}
	if err := archive.Validate(); err != nil {
		return err
	}
	for _, stmt := range legacy.ErasureStatements {
		if !strings.Contains(stmt, "$1") || !strings.Contains(stmt, legacyJobsArchiveSchema+".") || strings.Contains(stmt, "public.") {
			return fmt.Errorf("profile: legacy Jobs archive statement must be scoped to $1 in the %s schema: %s", legacyJobsArchiveSchema, stmt)
		}
	}
	return nil
}
