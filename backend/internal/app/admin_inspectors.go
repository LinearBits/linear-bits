package app

import (
	"context"
	"sync/atomic"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
)

type lateAdminInspectors struct {
	ext  atomic.Pointer[admin.ExtensionModulesInspector]
	core atomic.Pointer[admin.CoreModulesInspector]
	erp  atomic.Pointer[admin.ERPModulesInspector]
}

func (l *lateAdminInspectors) inspectExtensions(ctx context.Context) []admin.ExtensionModuleStatus {
	if fn := l.ext.Load(); fn != nil && *fn != nil {
		return (*fn)(ctx)
	}
	return nil
}

func (l *lateAdminInspectors) inspectCore() []admin.CoreModuleStatus {
	if fn := l.core.Load(); fn != nil && *fn != nil {
		return (*fn)()
	}
	return nil
}

func (l *lateAdminInspectors) inspectERP(ctx context.Context) admin.ERPModulesSnapshot {
	if fn := l.erp.Load(); fn != nil && *fn != nil {
		return (*fn)(ctx)
	}
	return admin.ERPModulesSnapshot{Modules: []admin.ERPModuleStatus{}}
}

func (svc *Service) wireAdminInspectors() {
	if svc.adminInspectors == nil {
		return
	}
	var extFn admin.ExtensionModulesInspector = func(inspectCtx context.Context) []admin.ExtensionModuleStatus {
		statuses := svc.InspectModules(inspectCtx)
		out := make([]admin.ExtensionModuleStatus, len(statuses))
		for i, st := range statuses {
			out[i] = admin.ExtensionModuleStatus{
				Name:          st.Name,
				Category:      st.Category,
				RoutePrefix:   st.RoutePrefix,
				Flag:          st.Flag,
				Mounted:       st.Mounted,
				Enabled:       st.Enabled,
				SkipReason:    st.SkipReason,
				HasWorkers:    st.HasWorkers,
				HasHealth:     st.HasHealth,
				Healthy:       st.Healthy,
				HealthError:   st.HealthError,
				PrivacyTables: st.PrivacyTables,
				Requires:      st.Requires,
			}
		}
		return out
	}
	var coreFn admin.CoreModulesInspector = func() []admin.CoreModuleStatus {
		statuses := svc.InspectCoreModules()
		out := make([]admin.CoreModuleStatus, len(statuses))
		for i, st := range statuses {
			out[i] = admin.CoreModuleStatus(st)
		}
		return out
	}
	var erpFn admin.ERPModulesInspector = func(inspectCtx context.Context) admin.ERPModulesSnapshot {
		if svc.erp == nil {
			return admin.ERPModulesSnapshot{Modules: []admin.ERPModuleStatus{}}
		}
		st := svc.erp.Status(inspectCtx)
		mods := make([]admin.ERPModuleStatus, len(st.Modules))
		for i, m := range st.Modules {
			mods[i] = admin.ERPModuleStatus{
				ID:               m.ID,
				Suite:            m.Suite,
				Title:            m.Title,
				Description:      m.Description,
				Version:          m.Version,
				Core:             m.Core,
				EnabledByDefault: m.EnabledByDefault,
				CatalogStatus:    m.CatalogStatus,
				DependsOn:        m.DependsOn,
				Routes:           m.Routes,
				PublicRoutes:     m.PublicRoutes,
				EntityCount:      m.EntityCount,
				FunctionCount:    m.FunctionCount,
			}
		}
		return admin.ERPModulesSnapshot{
			Mounted: st.Mounted,
			Healthy: st.Healthy,
			Modules: mods,
		}
	}
	svc.adminInspectors.ext.Store(&extFn)
	svc.adminInspectors.core.Store(&coreFn)
	svc.adminInspectors.erp.Store(&erpFn)
}
