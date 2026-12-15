package jobcontract

import "github.com/LinearBits/linear-bits/shared/httproute"

// RouteBudgeter is implemented by a Jobs runtime whose routes need deadlines
// the host's defaults do not give them: LLM tailoring, résumé parsing and PDF
// export answer slower than ordinary CRUD, and notification streams stay open.
// It is optional; the host applies its default API budget to a runtime
// without it.
type RouteBudgeter interface {
	RouteBudgets() httproute.Budgets
}
