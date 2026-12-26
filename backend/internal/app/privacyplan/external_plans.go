package privacyplan

import (
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/extkit"
)

func aispendPrivacyPlan() privacy.Plan {
	decl := aispend.PrivacyPlan()
	out := privacy.Plan{
		Owner:        decl.Owner,
		ExportExempt: decl.ExportExempt,
	}
	for _, r := range decl.ErasureRules {
		out.ErasureRules = append(out.ErasureRules, privacy.ErasureRule{
			Table: r.Table, Column: r.Column, Action: privacy.ErasureAction(r.Action),
		})
	}
	return out
}

func extkitPrivacyPlan() privacy.Plan {
	decl := extkit.PrivacyPlan()
	out := privacy.Plan{Owner: decl.Owner}
	for _, r := range decl.ErasureRules {
		out.ErasureRules = append(out.ErasureRules, privacy.ErasureRule{
			Table: r.Table, Column: r.Column, Action: privacy.ErasureAction(r.Action),
		})
	}
	for _, q := range decl.ExportQueries {
		out.ExportQueries = append(out.ExportQueries, privacy.ExportQuery{
			Key: q.Key, Table: q.Table, SQL: q.SQL,
		})
	}
	return out
}

func erpPrivacyPlan() privacy.Plan {
	decl, ok := erpcontract.RegisteredPrivacyPlan()
	if !ok {
		return privacy.UnmountedERPAccountFallback("erp", "erp")
	}
	out := privacy.Plan{
		Owner:        "erp",
		ExportExempt: decl.ExportExempt,
	}
	for _, r := range decl.ErasureRules {
		out.ErasureRules = append(out.ErasureRules, privacy.ErasureRule{
			Table: r.Table, Column: r.Column, Action: privacy.ErasureAction(r.Action),
			SQL: r.SQL, Reason: r.Reason, Optional: r.Optional,
		})
	}
	for _, q := range decl.ExportQueries {
		out.ExportQueries = append(out.ExportQueries, privacy.ExportQuery(q))
	}
	return out
}
