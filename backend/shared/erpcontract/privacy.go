package erpcontract

import (
	"maps"
	"slices"
	"sync"
)

// ErasureAction is what erasure does to the rows a profile id appears in.
type ErasureAction string

const (
	// ErasureDelete removes the rows outright.
	ErasureDelete ErasureAction = "delete"
	// ErasureScrub keeps the row and removes the person from it.
	ErasureScrub ErasureAction = "scrub"
	// ErasureRetain keeps the row and the link, and must say why.
	ErasureRetain ErasureAction = "retain"
)

// ErasureRule classifies one (table, column) pair holding a profile id in an
// ERP-owned table.
type ErasureRule struct {
	Table    string
	Column   string
	Action   ErasureAction
	SQL      string
	Reason   string
	Optional bool
}

// ExportQuery is one portability read of the member's rows in an ERP-owned
// table.
type ExportQuery struct {
	Key      string
	Table    string
	SQL      string
	Optional bool
}

// PrivacyPlan is the embedded ERP suite's declaration of member data stored in
// ERP-owned tables. linear-erp registers it from init() when compiled with
// `-tags erp_embedded`; `-tags no_erp` builds have no registered plan.
type PrivacyPlan struct {
	ErasureRules  []ErasureRule
	ExportQueries []ExportQuery
	ExportExempt  map[string]string
}

func (p PrivacyPlan) clone() PrivacyPlan {
	p.ErasureRules = slices.Clone(p.ErasureRules)
	p.ExportQueries = slices.Clone(p.ExportQueries)
	p.ExportExempt = maps.Clone(p.ExportExempt)
	return p
}

var (
	privacyMu   sync.RWMutex
	privacyPlan *PrivacyPlan
)

// RegisterPrivacyPlan installs the ERP privacy plan for this binary.
// github.com/LinearBits/linear-erp/erp registers it from init().
func RegisterPrivacyPlan(plan PrivacyPlan) {
	registered := plan.clone()
	privacyMu.Lock()
	privacyPlan = &registered
	privacyMu.Unlock()
}

// RegisteredPrivacyPlan returns a copy of the registered ERP privacy plan, and
// false when this binary was built without ERP.
func RegisteredPrivacyPlan() (PrivacyPlan, bool) {
	privacyMu.RLock()
	defer privacyMu.RUnlock()
	if privacyPlan == nil {
		return PrivacyPlan{}, false
	}
	return privacyPlan.clone(), true
}

// SwapPrivacyPlanForTest replaces the registered ERP privacy plan (nil removes
// it) and returns a restore function for t.Cleanup.
func SwapPrivacyPlanForTest(plan *PrivacyPlan) func() {
	privacyMu.Lock()
	prev := privacyPlan
	if plan == nil {
		privacyPlan = nil
	} else {
		swapped := plan.clone()
		privacyPlan = &swapped
	}
	privacyMu.Unlock()
	return func() {
		privacyMu.Lock()
		privacyPlan = prev
		privacyMu.Unlock()
	}
}
