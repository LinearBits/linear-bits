package app

import (
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// RouteBudgets returns the path-family deadlines the mounted subsystems
// declared (today the embedded Jobs runtime), in the order the transport
// checks them. A lean build without Jobs declares none.
func (s *Service) RouteBudgets() httproute.Budgets {
	if s == nil || s.jobs == nil || s.jobs.rt == nil || !s.jobs.rt.Mounted() {
		return nil
	}
	if budgeter, ok := s.jobs.rt.(jobcontract.RouteBudgeter); ok {
		return budgeter.RouteBudgets()
	}
	return nil
}

// RouteInventoryBudgets is RouteBudgets for the inventory service (every
// optional module this binary was built with), for tests and tools that check
// what a deployment's transport applies.
func RouteInventoryBudgets() httproute.Budgets {
	return inventoryService().RouteBudgets()
}
